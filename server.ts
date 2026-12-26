import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  countAdminCredentials,
  deleteLocalCredential,
  deletePortalSetting,
  deleteSubdomain,
  ensureDefaultSubdomains,
  findCredentialByEmail,
  findSubdomainBySlug,
  getEngagementMetricsPg,
  getPortalSetting,
  getPortalSettingRevisionById,
  listPortalSettingRevisions,
  listRecentAuditLogs,
  listSafeCredentials,
  listSubdomains,
  markCredentialLogin,
  recordAuditLog,
  recordEngagementEventPg,
  savePortalSettingWithRevision,
  toggleSubdomainActive,
  upsertLocalCredential,
  upsertPortalSetting,
  upsertSubdomain,
  verifyPassword,
} from './src/db/repository.ts';
import { COMPONENT_ALIAS_REGISTRY } from './src/lib/siteMapRegistry.ts';
import {
  issueLocalSessionToken,
  requireAdmin,
  requireAuth,
  requireStaff,
  type AuthRequest,
} from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.basename(__dirname) === 'dist-server' ? path.resolve(__dirname, '..') : __dirname;
const uploadsDir = path.resolve(appRoot, 'public/assets/uploads');

const PORT = Number(process.env['PORT'] || 3000);
const VALID_PORTAL_PAGES = new Set(['inicio', 'jornal', 'palestras', 'obras', 'sobre', 'participar']);
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,38}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry<unknown>>();
let federalCache: CacheEntry<unknown> | null = null;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function getConfiguredBaseDomain(req: express.Request): string {
  const envDomain = process.env['BASE_DOMAIN']?.trim();
  if (envDomain) {
    return envDomain.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
  }
  const appUrl = process.env['APP_URL']?.trim();
  if (appUrl) {
    try {
      return new URL(appUrl).hostname.toLowerCase();
    } catch {
      // ignore invalid APP_URL
    }
  }
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return hostHeader.split(':')[0].toLowerCase();
}

function extractSubdomainSlug(hostHeader: string, baseDomain: string): string | null {
  const host = hostHeader.split(',')[0].trim().split(':')[0].toLowerCase();
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return null;
  }
  if (baseDomain && host.endsWith(`.${baseDomain}`)) {
    const candidate = host.slice(0, -(baseDomain.length + 1));
    if (candidate && candidate !== 'www' && SLUG_REGEX.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function safeCompareStrings(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf-8');
  const bBuf = Buffer.from(b, 'utf-8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function validateTargetValue(targetType: string, targetValue: string): string | null {
  const trimmed = targetValue.trim();
  if (targetType === 'portal_page') {
    if (!VALID_PORTAL_PAGES.has(trimmed)) {
      return 'Página de destino inválida. Use: inicio, jornal, palestras, obras, sobre ou participar.';
    }
    return null;
  }
  if (targetType === 'redirect') {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return 'URL de redirecionamento deve começar com https:// ou http://.';
      }
      return null;
    } catch {
      return 'URL de redirecionamento inválida.';
    }
  }
  if (targetType === 'proxy_service') {
    if (!/^https?:\/\/[a-zA-Z0-9._-]+(:\d{2,5})?$/.test(trimmed)) {
      return 'Destino de serviço interno inválido (ex.: http://127.0.0.1:4001 ou http://meu-app:3001).';
    }
    return null;
  }
  return 'Tipo de destino inválido.';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Lightweight modern security headers (keeping iframe preview compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Serve user-uploaded visual editor images in both dev and production
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/assets/uploads', express.static(uploadsDir));

  // Health checks (supports both /api/health and /api/v1/health for deploy.sh)
  const healthHandler = (_req: express.Request, res: express.Response) => {
    res.json({ ok: true, service: 'portal-walter-heck', timestamp: new Date().toISOString() });
  };
  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  // ============================================================================
  // MULTI-SUBDOMAIN & SITE CONTEXT RESOLUTION (PostgreSQL-backed)
  // ============================================================================
  app.get('/api/site-context', async (req, res) => {
    const baseDomain = getConfiguredBaseDomain(req);
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const previewSlug = typeof req.query.sub === 'string' ? req.query.sub.trim().toLowerCase() : '';
    const detectedSlug =
      (previewSlug && SLUG_REGEX.test(previewSlug) ? previewSlug : null) ||
      extractSubdomainSlug(hostHeader, baseDomain);

    try {
      await ensureDefaultSubdomains(baseDomain);
      const activeSubdomains = await listSubdomains(true);
      let activeSubdomain = detectedSlug ? await findSubdomainBySlug(detectedSlug) : null;
      if (activeSubdomain && !activeSubdomain.active) {
        activeSubdomain = null;
      }

      res.json({
        baseDomain,
        host: hostHeader.split(',')[0].trim(),
        activeSubdomain,
        subdomains: activeSubdomains,
      });
    } catch (error) {
      console.error('Failed to resolve site context:', error);
      res.json({
        baseDomain,
        host: hostHeader.split(',')[0].trim(),
        activeSubdomain: null,
        subdomains: [],
      });
    }
  });

  // ============================================================================
  // POSTGRESQL PASSWORD AUTH (scrypt + timingSafeEqual + One-Time First-Run Setup)
  // ============================================================================
  app.get('/api/auth/local/status', async (_req, res) => {
    try {
      const envPasscodeConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const adminCount = await countAdminCredentials();
      res.json({
        initialized: adminCount > 0 || envPasscodeConfigured,
        hasDatabaseAdmin: adminCount > 0,
        envPasscodeConfigured,
      });
    } catch (error) {
      console.error('Failed to check local auth status:', error);
      res.status(500).json({ error: 'Não foi possível verificar o status de acesso local.' });
    }
  });

  app.post('/api/auth/local/setup', async (req, res) => {
    try {
      const envPasscodeConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const existingAdmins = await countAdminCredentials();
      if (existingAdmins > 0 || envPasscodeConfigured) {
        res.status(409).json({
          error: 'O acesso administrativo local já foi configurado. Faça login normalmente.',
        });
        return;
      }

      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const displayName =
        typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2
          ? req.body.displayName.trim()
          : 'Administrador Principal';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!EMAIL_REGEX.test(email)) {
        res.status(400).json({ error: 'Informe um e-mail válido.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'A senha deve ter entre 8 e 128 caracteres.' });
        return;
      }

      const created = await upsertLocalCredential({
        email,
        displayName,
        password,
        role: 'admin',
        municipality: 'Crissiumal',
      });

      const token = issueLocalSessionToken({
        credentialId: created.id,
        email: created.email,
        displayName: created.displayName,
        role: 'admin',
        municipality: created.municipality,
      });

      await recordAuditLog({
        actorEmail: created.email,
        actorRole: 'admin',
        action: 'local_admin_setup',
        target: created.email,
        details: 'Credencial administrativa inicial criada com hash scrypt no PostgreSQL.',
      });

      res.status(201).json({
        token,
        user: {
          uid: `local:${created.id}`,
          email: created.email,
          displayName: created.displayName,
          role: 'admin',
          municipality: created.municipality,
        },
      });
    } catch (error) {
      console.error('Failed to setup local admin:', error);
      res.status(500).json({ error: 'Não foi possível criar a senha inicial no PostgreSQL.' });
    }
  });

  app.post('/api/auth/local/login', async (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Informe e-mail e senha.' });
        return;
      }

      // Check ADMIN_PASSCODE env override first when configured
      const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
      if (
        envPasscode &&
        email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
        safeCompareStrings(password, envPasscode)
      ) {
        const token = issueLocalSessionToken({
          credentialId: 0,
          email,
          displayName: 'Administrador (Ambiente)',
          role: 'admin',
          municipality: 'Crissiumal',
        });
        await recordAuditLog({
          actorEmail: email,
          actorRole: 'admin',
          action: 'local_login_env',
          target: email,
          details: 'Login via ADMIN_PASSCODE de ambiente.',
        });
        res.json({
          token,
          user: {
            uid: 'local:0',
            email,
            displayName: 'Administrador (Ambiente)',
            role: 'admin',
            municipality: 'Crissiumal',
          },
        });
        return;
      }

      const credential = await findCredentialByEmail(email);
      if (!credential || !credential.active || !verifyPassword(password, credential.passwordHash)) {
        res.status(401).json({ error: 'E-mail ou senha incorretos.' });
        return;
      }

      await markCredentialLogin(credential.id);
      const role: 'admin' | 'gestor' = credential.role === 'admin' ? 'admin' : 'gestor';
      const token = issueLocalSessionToken({
        credentialId: credential.id,
        email: credential.email,
        displayName: credential.displayName,
        role,
        municipality: credential.municipality,
      });

      await recordAuditLog({
        actorEmail: credential.email,
        actorRole: role,
        action: 'local_login',
        target: credential.email,
        details: 'Login autenticado com senha scrypt no PostgreSQL.',
      });

      res.json({
        token,
        user: {
          uid: `local:${credential.id}`,
          email: credential.email,
          displayName: credential.displayName,
          role,
          municipality: credential.municipality,
        },
      });
    } catch (error) {
      console.error('Local login error:', error);
      res.status(500).json({ error: 'Não foi possível validar o login no momento.' });
    }
  });

  // ============================================================================
  // PROTECTED POSTGRESQL ADMIN ROUTES (Credentials, Subdomains, Audit Logs)
  // ============================================================================
  app.get('/api/admin/credentials', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const credentials = await listSafeCredentials();
      res.json({ credentials });
    } catch (error) {
      console.error('Failed to list credentials:', error);
      res.status(500).json({ error: 'Erro ao carregar contas de acesso.' });
    }
  });

  app.post('/api/admin/credentials', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const displayName =
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role: 'admin' | 'gestor' = req.body?.role === 'admin' ? 'admin' : 'gestor';
      const municipality =
        typeof req.body?.municipality === 'string' && req.body.municipality.trim()
          ? req.body.municipality.trim().slice(0, 500)
          : 'Site Principal';

      if (!EMAIL_REGEX.test(email)) {
        res.status(400).json({ error: 'Informe um e-mail válido.' });
        return;
      }
      if (displayName.length < 2 || displayName.length > 80) {
        res.status(400).json({ error: 'Informe o nome completo do gestor (2 a 80 caracteres).' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'A senha deve conter no mínimo 8 caracteres.' });
        return;
      }

      const saved = await upsertLocalCredential({
        email,
        displayName,
        password,
        role,
        municipality,
        createdByUserId: req.actor?.dbUserId ?? null,
      });

      await recordAuditLog({
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        action: 'upsert_credential',
        target: saved.email,
        details: `Conta ${saved.role} (${saved.municipality}) criada/atualizada com hash scrypt.`,
      });

      res.status(201).json({ credential: saved });
    } catch (error) {
      console.error('Failed to save credential:', error);
      res.status(500).json({ error: 'Não foi possível salvar a credencial.' });
    }
  });

  app.delete('/api/admin/credentials/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const deleted = await deleteLocalCredential(id);
      if (!deleted) {
        res.status(404).json({ error: 'Credencial não encontrada.' });
        return;
      }
      await recordAuditLog({
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        action: 'delete_credential',
        target: deleted.email,
        details: 'Credencial local removida do PostgreSQL.',
      });
      res.json({ deleted });
    } catch (error) {
      console.error('Failed to delete credential:', error);
      res.status(500).json({ error: 'Não foi possível excluir a credencial.' });
    }
  });

  app.get('/api/admin/subdomains', requireAuth, requireStaff, async (req, res) => {
    try {
      const baseDomain = getConfiguredBaseDomain(req);
      await ensureDefaultSubdomains(baseDomain);
      const subdomains = await listSubdomains(false);
      res.json({ baseDomain, subdomains });
    } catch (error) {
      console.error('Failed to load subdomains:', error);
      res.status(500).json({ error: 'Não foi possível carregar os subdomínios.' });
    }
  });

  app.post('/api/admin/subdomains', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const baseDomain = getConfiguredBaseDomain(req);
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const targetType: 'portal_page' | 'proxy_service' | 'redirect' =
        req.body?.targetType === 'proxy_service'
          ? 'proxy_service'
          : req.body?.targetType === 'redirect'
          ? 'redirect'
          : 'portal_page';
      const targetValue =
        typeof req.body?.targetValue === 'string' ? req.body.targetValue.trim() : '';
      const themeAccent: 'sky' | 'agro' = req.body?.themeAccent === 'agro' ? 'agro' : 'sky';
      const customHostname =
        typeof req.body?.hostname === 'string' && req.body.hostname.trim().length > 0
          ? req.body.hostname.trim().toLowerCase()
          : `${slug}.${baseDomain}`;

      if (!SLUG_REGEX.test(slug)) {
        res.status(400).json({
          error: 'Subdomínio inválido. Use apenas letras minúsculas, números e hífen (ex.: eventos, agro, radio).',
        });
        return;
      }
      if (!/^[a-z0-9.-]{3,120}$/.test(customHostname)) {
        res.status(400).json({ error: 'Hostname inválido.' });
        return;
      }
      if (title.length < 2 || title.length > 90) {
        res.status(400).json({ error: 'Informe um título entre 2 e 90 caracteres.' });
        return;
      }

      const targetErr = validateTargetValue(targetType, targetValue);
      if (targetErr) {
        res.status(400).json({ error: targetErr });
        return;
      }

      const saved = await upsertSubdomain({
        slug,
        hostname: customHostname,
        title,
        description: description || `Ambiente dedicado ${slug}`,
        targetType,
        targetValue,
        themeAccent,
        active: true,
        createdByUserId: req.actor?.dbUserId ?? null,
      });

      await recordAuditLog({
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        action: 'upsert_subdomain',
        target: saved.hostname,
        details: `Destino ${saved.targetType}: ${saved.targetValue}`,
      });

      res.status(201).json({ subdomain: saved });
    } catch (error) {
      console.error('Failed to save subdomain:', error);
      res.status(500).json({ error: 'Não foi possível salvar o subdomínio.' });
    }
  });

  app.patch('/api/admin/subdomains/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const active = Boolean(req.body?.active);
      const updated = await toggleSubdomainActive(id, active);
      if (!updated) {
        res.status(404).json({ error: 'Subdomínio não encontrado.' });
        return;
      }
      await recordAuditLog({
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        action: 'toggle_subdomain',
        target: updated.hostname,
        details: active ? 'Ativado' : 'Desativado',
      });
      res.json({ subdomain: updated });
    } catch (error) {
      console.error('Failed to toggle subdomain:', error);
      res.status(500).json({ error: 'Não foi possível atualizar o subdomínio.' });
    }
  });

  app.delete('/api/admin/subdomains/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const deleted = await deleteSubdomain(id);
      if (!deleted) {
        res.status(404).json({ error: 'Subdomínio não encontrado.' });
        return;
      }
      await recordAuditLog({
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        action: 'delete_subdomain',
        target: deleted.slug,
        details: 'Subdomínio removido.',
      });
      res.json({ deleted });
    } catch (error) {
      console.error('Failed to delete subdomain:', error);
      res.status(500).json({ error: 'Não foi possível excluir o subdomínio.' });
    }
  });

  app.get('/api/admin/audit', requireAuth, requireStaff, async (_req, res) => {
    try {
      const logs = await listRecentAuditLogs(25);
      res.json({ logs });
    } catch (error) {
      console.error('Failed to load audit logs:', error);
      res.status(500).json({ error: 'Não foi possível carregar o histórico.' });
    }
  });

  // ============================================================================
  // NUMBERED VISUAL SITE MAP + VISUAL BUILDER, DRAFTS, HISTORY & METRICS
  // ============================================================================
  app.get('/api/site-map', (_req, res) => {
    res.json({
      items: COMPONENT_ALIAS_REGISTRY,
      total: COMPONENT_ALIAS_REGISTRY.length,
    });
  });

  app.get('/api/site-settings', async (req, res) => {
    try {
      const includeDraft = req.query['preview'] === 'draft';
      const [visualBuilder, appearance, draftVisualBuilder] = await Promise.all([
        getPortalSetting<Record<string, unknown>>('visual_builder'),
        getPortalSetting<Record<string, unknown>>('site_appearance'),
        getPortalSetting<Record<string, unknown>>('visual_builder_draft'),
      ]);
      res.json({
        visualBuilder,
        appearance,
        hasDraft: Boolean(draftVisualBuilder),
        draftVisualBuilder: includeDraft ? draftVisualBuilder : null,
      });
    } catch (error) {
      console.error('Failed to load site settings:', error);
      res.json({ visualBuilder: null, appearance: null, hasDraft: false, draftVisualBuilder: null });
    }
  });

  app.put(
    '/api/site-settings/visual-builder',
    express.json({ limit: '2mb' }),
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const config = req.body?.config;
        const summary =
          typeof req.body?.summary === 'string' && req.body.summary.trim()
            ? req.body.summary.trim().slice(0, 160)
            : 'Alteração visual publicada no portal';
        if (!config || typeof config !== 'object' || !config.pages) {
          res.status(400).json({ error: 'Configuração visual inválida.' });
          return;
        }
        await savePortalSettingWithRevision('visual_builder', config, req.actor!.email, summary);
        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'save_visual_builder',
          target: 'visual_builder',
          details: summary,
        });
        res.json({ ok: true });
      } catch (error) {
        console.error('Failed to save visual builder config:', error);
        res.status(500).json({ error: 'Não foi possível salvar o layout visual.' });
      }
    }
  );

  app.put(
    '/api/site-settings/visual-builder/draft',
    express.json({ limit: '2mb' }),
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const config = req.body?.config;
        if (!config || typeof config !== 'object' || !config.pages) {
          res.status(400).json({ error: 'Rascunho visual inválido.' });
          return;
        }
        await upsertPortalSetting('visual_builder_draft', config, req.actor!.email);
        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'save_visual_draft',
          target: 'visual_builder_draft',
          details: 'Rascunho salvo para prévia antes/depois.',
        });
        res.json({ ok: true, previewUrl: '/?preview=draft' });
      } catch (error) {
        console.error('Failed to save visual draft:', error);
        res.status(500).json({ error: 'Não foi possível salvar o rascunho de prévia.' });
      }
    }
  );

  app.post(
    '/api/site-settings/visual-builder/publish-draft',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const draft = await getPortalSetting<Record<string, unknown>>('visual_builder_draft');
        if (!draft) {
          res.status(404).json({ error: 'Nenhum rascunho pendente para publicar.' });
          return;
        }
        const summary =
          typeof req.body?.summary === 'string' && req.body.summary.trim()
            ? req.body.summary.trim().slice(0, 160)
            : 'Rascunho aprovado e publicado no portal';
        await savePortalSettingWithRevision('visual_builder', draft, req.actor!.email, summary);
        await deletePortalSetting('visual_builder_draft');
        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'publish_visual_draft',
          target: 'visual_builder',
          details: summary,
        });
        res.json({ ok: true, visualBuilder: draft });
      } catch (error) {
        console.error('Failed to publish visual draft:', error);
        res.status(500).json({ error: 'Não foi possível publicar o rascunho.' });
      }
    }
  );

  app.delete(
    '/api/site-settings/visual-builder/draft',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        await deletePortalSetting('visual_builder_draft');
        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'discard_visual_draft',
          target: 'visual_builder_draft',
          details: 'Rascunho descartado.',
        });
        res.json({ ok: true });
      } catch (error) {
        console.error('Failed to discard visual draft:', error);
        res.status(500).json({ error: 'Não foi possível descartar o rascunho.' });
      }
    }
  );

  app.put(
    '/api/site-settings/appearance',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const appearance = req.body?.appearance;
        const summary =
          typeof req.body?.summary === 'string' && req.body.summary.trim()
            ? req.body.summary.trim().slice(0, 160)
            : 'Transparências e aparência atualizadas';
        if (!appearance || typeof appearance !== 'object') {
          res.status(400).json({ error: 'Configuração de aparência inválida.' });
          return;
        }
        await savePortalSettingWithRevision('site_appearance', appearance, req.actor!.email, summary);
        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'save_site_appearance',
          target: 'site_appearance',
          details: summary,
        });
        res.json({ ok: true });
      } catch (error) {
        console.error('Failed to save appearance settings:', error);
        res.status(500).json({ error: 'Não foi possível salvar a aparência.' });
      }
    }
  );

  app.get('/api/site-settings/history', requireAuth, requireStaff, async (_req, res) => {
    try {
      const revisions = await listPortalSettingRevisions(20);
      res.json({ revisions });
    } catch (error) {
      console.error('Failed to load settings history:', error);
      res.status(500).json({ error: 'Não foi possível carregar o histórico de alterações.' });
    }
  });

  app.post(
    '/api/site-settings/rollback/:id',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params['id']);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID de versão inválido.' });
          return;
        }
        const revision = await getPortalSettingRevisionById(id);
        if (!revision) {
          res.status(404).json({ error: 'Versão não encontrada no histórico.' });
          return;
        }
        const parsed = JSON.parse(revision.valueJson) as Record<string, unknown>;
        const settingKey =
          revision.settingKey === 'site_appearance' ? 'site_appearance' : 'visual_builder';
        const restoreSummary = `Versão restaurada: ${revision.summary || `#${id}`}`;
        await savePortalSettingWithRevision(settingKey, parsed, req.actor!.email, restoreSummary);
        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'rollback_setting',
          target: settingKey,
          details: restoreSummary,
        });
        res.json({ ok: true, settingKey, restoredValue: parsed });
      } catch (error) {
        console.error('Failed to rollback setting revision:', error);
        res.status(500).json({ error: 'Não foi possível restaurar a versão selecionada.' });
      }
    }
  );

  const validEngagementTypes = new Set(['article_view', 'social_share', 'search_query', 'proposal_view']);
  app.post('/api/engagement', async (req, res) => {
    try {
      const eventType = typeof req.body?.eventType === 'string' ? req.body.eventType : '';
      const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
      if (!validEngagementTypes.has(eventType) || !targetId) {
        res.status(400).json({ ok: false });
        return;
      }
      await recordEngagementEventPg({
        eventType: eventType as 'article_view' | 'social_share' | 'search_query' | 'proposal_view',
        targetId,
        channel: typeof req.body?.channel === 'string' ? req.body.channel : '',
        municipality: typeof req.body?.municipality === 'string' ? req.body.municipality : '',
      });
      res.status(201).json({ ok: true });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  app.get('/api/admin/metrics', requireAuth, requireStaff, async (_req, res) => {
    try {
      const metrics = await getEngagementMetricsPg();
      res.json(metrics);
    } catch (error) {
      console.error('Failed to load PostgreSQL metrics:', error);
      res.status(500).json({ error: 'Não foi possível carregar métricas do portal.' });
    }
  });

  // ============================================================================
  // AUTHENTICATED IMAGE UPLOAD FOR VISUAL PAGE BUILDER (Firebase Admin or Local Staff)
  // ============================================================================
  app.post(
    '/api/media/upload',
    express.json({ limit: '6mb' }),
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
        const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          res.status(400).json({ error: 'Formato inválido. Envie JPG, PNG ou WEBP.' });
          return;
        }

        const mime = match[1];
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
          res.status(400).json({ error: 'A imagem deve ter no máximo 4 MB.' });
          return;
        }

        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        const filename = `img-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const targetPath = path.resolve(uploadsDir, filename);

        if (!targetPath.startsWith(uploadsDir + path.sep)) {
          res.status(400).json({ error: 'Caminho de arquivo inválido.' });
          return;
        }

        fs.mkdirSync(uploadsDir, { recursive: true });
        fs.writeFileSync(targetPath, buffer);

        await recordAuditLog({
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          action: 'media_upload',
          target: filename,
          details: `Upload de imagem (${Math.round(buffer.length / 1024)} KB).`,
        });

        res.json({ url: `/assets/uploads/${filename}` });
      } catch (error) {
        console.error('Media upload error:', error);
        res.status(500).json({
          error: 'Não foi possível salvar a imagem enviada.',
        });
      }
    }
  );

  // Real-time weather & rain forecast via Open-Meteo API
  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat ?? -27.4986);
    const lng = Number(req.query.lng ?? -54.1011);
    const name = String(req.query.name ?? 'Crissiumal');

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Coordenadas inválidas para previsão do tempo.' });
      return;
    }

    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', String(lat));
      url.searchParams.set('longitude', String(lng));
      url.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m'
      );
      url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,precipitation');
      url.searchParams.set(
        'daily',
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max'
      );
      url.searchParams.set('timezone', 'America/Sao_Paulo');
      url.searchParams.set('forecast_days', '5');

      const response = await fetchWithTimeout(url.toString(), {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`Open-Meteo status ${response.status}`);
      }

      const raw = await response.json();
      const payload = {
        municipality: name,
        source: 'Open-Meteo (Tempo Real)',
        fetchedAt: new Date().toISOString(),
        current: raw.current ?? null,
        hourly: {
          time: (raw.hourly?.time ?? []).slice(0, 12),
          temperature_2m: (raw.hourly?.temperature_2m ?? []).slice(0, 12),
          precipitation_probability: (raw.hourly?.precipitation_probability ?? []).slice(0, 12),
          precipitation: (raw.hourly?.precipitation ?? []).slice(0, 12),
        },
        daily: raw.daily ?? null,
      };

      weatherCache.set(cacheKey, {
        data: payload,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });

      res.json(payload);
    } catch (error) {
      res.status(502).json({
        error: 'Não foi possível consultar a previsão meteorológica em tempo real no momento.',
        detail: error instanceof Error ? error.message : 'Erro desconhecido',
      });
    }
  });

  // Real-time Federal Government Open Data Integration (Senado, Câmara, IBGE, Portal da Transparência)
  app.get('/api/transparency/federal', async (_req, res) => {
    if (federalCache && federalCache.expiresAt > Date.now()) {
      res.json(federalCache.data);
      return;
    }

    const ibgeCodes = '4306007|4321907|4309605|4321477|4309704|4302204';

    const [camaraRes, senadoRes, ibgeRes] = await Promise.allSettled([
      fetchWithTimeout(
        'https://dadosabertos.camara.leg.br/api/v2/proposicoes?siglaTipo=PL&ano=2025&ordem=DESC&ordenarPor=id&itens=6',
        { headers: { Accept: 'application/json' } }
      ),
      fetchWithTimeout(
        'https://legis.senado.leg.br/dadosabertos/materia/pesquisa/lista?sigla=PL&ano=2025',
        { headers: { Accept: 'application/json' } }
      ),
      fetchWithTimeout(
        `https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${ibgeCodes}`,
        { headers: { Accept: 'application/json' } }
      ),
    ]);

    let camaraBills: Array<{
      id: number;
      siglaTipo: string;
      numero: number;
      ano: number;
      ementa: string;
      uri: string;
    }> = [];
    let camaraStatus = 'indisponivel';

    if (camaraRes.status === 'fulfilled' && camaraRes.value.ok) {
      try {
        const json = await camaraRes.value.json();
        camaraBills = Array.isArray(json?.dados)
          ? json.dados.slice(0, 6).map((item: any) => ({
              id: Number(item.id),
              siglaTipo: String(item.siglaTipo ?? 'PL'),
              numero: Number(item.numero ?? 0),
              ano: Number(item.ano ?? 2025),
              ementa: String(item.ementa ?? ''),
              uri: String(item.uri ?? ''),
            }))
          : [];
        camaraStatus = 'conectado';
      } catch {
        camaraStatus = 'erro_parse';
      }
    }

    let senadoMaterias: Array<{
      codigo: string;
      identificacao: string;
      ementa: string;
      data: string;
    }> = [];
    let senadoStatus = 'indisponivel';

    if (senadoRes.status === 'fulfilled' && senadoRes.value.ok) {
      try {
        const json = await senadoRes.value.json();
        const materias =
          json?.PesquisaBasicaMateria?.Materias?.Materia ??
          json?.ListaMaterias?.Materias?.Materia ??
          [];
        const arr = Array.isArray(materias) ? materias : [materias].filter(Boolean);
        senadoMaterias = arr.slice(0, 6).map((m: any) => ({
          codigo: String(m.Codigo ?? m.CodigoMateria ?? ''),
          identificacao: String(
            m.DescricaoIdentificacao ??
              `${m.Sigla ?? 'PL'} ${m.Numero ?? ''}/${m.Ano ?? ''}`.trim()
          ),
          ementa: String(m.Ementa ?? m.EmentaMateria ?? 'Matéria legislativa federal'),
          data: String(m.DataApresentacao ?? m.Data ?? ''),
        }));
        senadoStatus = senadoMaterias.length > 0 ? 'conectado' : 'sem_registros';
      } catch {
        senadoStatus = 'erro_parse';
      }
    }

    let ibgeMunicipalities: Array<{
      id: number;
      nome: string;
      microrregiao: string;
      mesorregiao: string;
      uf: string;
    }> = [];
    let ibgeStatus = 'indisponivel';

    if (ibgeRes.status === 'fulfilled' && ibgeRes.value.ok) {
      try {
        const json = await ibgeRes.value.json();
        const arr = Array.isArray(json) ? json : [json].filter(Boolean);
        ibgeMunicipalities = arr.map((m: any) => ({
          id: Number(m.id),
          nome: String(m.nome ?? ''),
          microrregiao: String(m.microrregiao?.nome ?? 'Três Passos'),
          mesorregiao: String(m.microrregiao?.mesorregiao?.nome ?? 'Noroeste Rio-grandense'),
          uf: String(m.microrregiao?.mesorregiao?.UF?.sigla ?? 'RS'),
        }));
        ibgeStatus = 'conectado';
      } catch {
        ibgeStatus = 'erro_parse';
      }
    }

    let portalTransparenciaStatus = 'chave_nao_configurada';
    let portalEmendas: Array<{
      codigoEmenda: string;
      ano: number;
      autor: string;
      funcao: string;
      valorEmpenhado: string;
      valorPago: string;
    }> = [];

    const transparenciaKey = process.env['TRANSPARENCIA_API_KEY']?.trim();
    if (transparenciaKey) {
      try {
        const tRes = await fetchWithTimeout(
          'https://api.portaldatransparencia.gov.br/api-de-dados/emendas?ano=2025&pagina=1',
          {
            headers: {
              Accept: 'application/json',
              'chave-api-dados': transparenciaKey,
            },
          }
        );
        if (tRes.ok) {
          const tJson = await tRes.json();
          portalEmendas = Array.isArray(tJson)
            ? tJson.slice(0, 5).map((e: any) => ({
                codigoEmenda: String(e.codigoEmenda ?? ''),
                ano: Number(e.ano ?? 2025),
                autor: String(e.nomeAutor ?? e.autor ?? ''),
                funcao: String(e.funcao ?? ''),
                valorEmpenhado: String(e.valorEmpenhado ?? '0'),
                valorPago: String(e.valorPago ?? '0'),
              }))
            : [];
          portalTransparenciaStatus = 'conectado';
        } else {
          portalTransparenciaStatus = `status_${tRes.status}`;
        }
      } catch {
        portalTransparenciaStatus = 'erro_conexao';
      }
    }

    const result = {
      fetchedAt: new Date().toISOString(),
      sources: {
        senadoFederal: { status: senadoStatus, count: senadoMaterias.length },
        camaraDeputados: { status: camaraStatus, count: camaraBills.length },
        ibgeLocalidades: { status: ibgeStatus, count: ibgeMunicipalities.length },
        portalTransparencia: { status: portalTransparenciaStatus, count: portalEmendas.length },
      },
      senadoMaterias,
      camaraBills,
      ibgeMunicipalities,
      portalEmendas,
    };

    federalCache = {
      data: result,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };

    res.json(result);
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(appRoot, 'dist');
    const publicDir = path.resolve(appRoot, 'public');
    app.use('/assets/uploads', express.static(uploadsDir));
    app.use(express.static(distDir));
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portal Cívico server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Express server:', err);
  process.exit(1);
});
