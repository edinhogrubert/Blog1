import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createAmendmentPg,
  createArticlePg,
  createCitizenRequestPg,
  createCommentPg,
  createContactMessagePg,
  createMuralAdPg,
  createProposalPg,
  createPublicDocumentPg,
  createPublicWorkPg,
  createSatisfactionRatingPg,
  createServiceAlertPg,
  deleteAmendmentPg,
  deleteArticlePg,
  deleteMuralAdPg,
  deleteProposalPg,
  deletePublicDocumentPg,
  deletePublicWorkPg,
  deleteServiceAlertPg,
  getPublicPortalBundle,
  getPublicProtocolTrackerPg,
  listCitizenRequestsPg,
  listContactMessagesPg,
  listNewsletterSubscribersPg,
  markContactMessageRepliedPg,
  moveArticleToPositionPg,
  publishNewsletterEditionPg,
  subscribeNewsletterPg,
  updateAmendmentPg,
  updateArticlePg,
  updateArticleStatusPg,
  updateCitizenRequestStatusPg,
  updateMuralAdPg,
  updateProposalPg,
  updatePublicWorkPg,
} from './src/db/cmsRepository.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  consumePasswordResetToken,
  countAdminCredentials,
  createClient,
  createDbSession,
  createPasswordResetToken,
  createSite,
  deleteLocalCredential,
  deleteSiteSetting,
  deleteSubdomain,
  ensureDefaultSubdomains,
  ensureDefaultTenant,
  findCredentialByEmail,
  findCredentialById,
  findSiteByDomainOrSlug,
  findSiteById,
  findSubdomainBySlug,
  getAllowedSiteIdsForCredential,
  getEngagementMetricsPg,
  getPortalSettingRevisionById,
  getSiteSetting,
  listActiveSessions,
  listClients,
  listMediaFiles,
  listPortalSettingRevisions,
  listRecentAuditLogs,
  listSafeCredentials,
  listSites,
  listSubdomains,
  listUserDraftsForSite,
  markCredentialLogin,
  normalizeAdminLevel,
  recordAuditLog,
  recordEngagementEventPg,
  recordMediaFile,
  restoreMediaFile,
  revokeAllOtherSessionsForCredential,
  revokeDbSessionById,
  savePortalSettingWithRevision,
  softDeleteMediaFile,
  toggleSubdomainActive,
  updateCredentialPassword,
  upsertLocalCredential,
  upsertSiteSetting,
  upsertSubdomain,
  verifyPassword,
} from './src/db/repository.ts';
import { liveEventHub } from './src/lib/liveEvents.ts';
import { isSmtpConfigured, sendPasswordResetEmail } from './src/lib/mailer.ts';
import { COMPONENT_ALIAS_REGISTRY } from './src/lib/siteMapRegistry.ts';
import {
  clearSessionCookie,
  requireAuth,
  requireClientAdminOrProvider,
  requireProviderAdmin,
  requireStaff,
  resolveActorFromRequest,
  setSessionCookie,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type { AdminLevel, RequestCategory, RequestStatus } from './src/types/portal.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot =
  path.basename(__dirname) === 'dist-server' ? path.resolve(__dirname, '..') : __dirname;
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

// Sliding-window rate limiter for login & public submissions
const rateLimitBuckets = new Map<string, number[]>();
function isRateLimited(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const prev = rateLimitBuckets.get(bucketKey) || [];
  const recent = prev.filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    rateLimitBuckets.set(bucketKey, recent);
    return true;
  }
  recent.push(now);
  rateLimitBuckets.set(bucketKey, recent);
  if (rateLimitBuckets.size > 2000) {
    for (const [k, v] of rateLimitBuckets.entries()) {
      if (v.every((ts) => now - ts >= windowMs)) rateLimitBuckets.delete(k);
    }
  }
  return false;
}

function getClientIp(req: express.Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.ip || 'unknown';
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 6500
): Promise<Response> {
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
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost')
    .split(',')[0]
    .trim();
  return hostHeader.split(':')[0].toLowerCase();
}

function getPublicBaseUrl(req: express.Request): string {
  const envUrl = process.env['APP_URL']?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) return envUrl.replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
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

async function resolvePublicSiteId(req: express.Request): Promise<number> {
  const tenant = await ensureDefaultTenant(getConfiguredBaseDomain(req));
  const querySiteId = Number(req.query['siteId']);
  if (Number.isInteger(querySiteId) && querySiteId > 0) {
    const site = await findSiteById(querySiteId);
    if (site && site.active) return site.id;
  }
  const siteSlug = typeof req.query['site'] === 'string' ? req.query['site'].trim().toLowerCase() : '';
  if (siteSlug && SLUG_REGEX.test(siteSlug)) {
    const bySlug = await findSiteByDomainOrSlug(siteSlug);
    if (bySlug && bySlug.active) return bySlug.id;
  }
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (hostHeader) {
    const byHost = await findSiteByDomainOrSlug(hostHeader);
    if (byHost && byHost.active) return byHost.id;
  }
  return tenant.siteId;
}

function actorAuditType(level: AdminLevel): 'provider_technical' | 'client_admin' | 'content_editor' {
  if (level === 'provider_admin') return 'provider_technical';
  if (level === 'content_editor') return 'content_editor';
  return 'client_admin';
}

function validateFileMagicBytes(mime: string, buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Persistent uploads directory (supports both legacy /assets/uploads/<file> and /assets/uploads/site-<id>/<file>)
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/assets/uploads', express.static(uploadsDir));

  // Health checks
  const healthHandler = (_req: express.Request, res: express.Response) => {
    res.json({
      ok: true,
      service: 'portal-blog1-postgres',
      firebaseFree: true,
      timestamp: new Date().toISOString(),
    });
  };
  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  // ============================================================================
  // LIVE REAL-TIME UPDATES VIA OWN SERVER-SENT EVENTS (SSE — ZERO FIREBASE)
  // ============================================================================
  app.get('/api/events', async (req, res) => {
    const siteId = await resolvePublicSiteId(req).catch(() => 1);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected', siteId, timestamp: new Date().toISOString() })}\n\n`);

    const unsubscribe = liveEventHub.subscribe((evt) => {
      if (evt.siteId !== siteId) return;
      try {
        res.write(`data: ${JSON.stringify(evt)}\n\n`);
      } catch {
        // Ignore broken pipe
      }
    });

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // ============================================================================
  // SITE CONTEXT & MULTI-SUBDOMAIN RESOLUTION
  // ============================================================================
  app.get('/api/site-context', async (req, res) => {
    const baseDomain = getConfiguredBaseDomain(req);
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const previewSlug =
      typeof req.query.sub === 'string' ? req.query.sub.trim().toLowerCase() : '';
    const detectedSlug =
      (previewSlug && SLUG_REGEX.test(previewSlug) ? previewSlug : null) ||
      extractSubdomainSlug(hostHeader, baseDomain);

    try {
      const siteId = await resolvePublicSiteId(req);
      await ensureDefaultSubdomains(baseDomain);
      const activeSubdomains = await listSubdomains(true);
      let activeSubdomain = detectedSlug ? await findSubdomainBySlug(detectedSlug) : null;
      if (activeSubdomain && !activeSubdomain.active) {
        activeSubdomain = null;
      }

      res.json({
        siteId,
        baseDomain,
        host: hostHeader.split(',')[0].trim(),
        activeSubdomain,
        subdomains: activeSubdomains,
      });
    } catch (error) {
      console.error('Failed to resolve site context:', error);
      res.json({
        siteId: 1,
        baseDomain,
        host: hostHeader.split(',')[0].trim(),
        activeSubdomain: null,
        subdomains: [],
      });
    }
  });

  // ============================================================================
  // OWN POSTGRESQL IDENTITY, REVOCABLE SESSIONS & PASSWORD RESET
  // ============================================================================
  app.get('/api/auth/local/status', async (_req, res) => {
    try {
      const envPasscodeConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const adminCount = await countAdminCredentials();
      res.json({
        initialized: adminCount > 0 || envPasscodeConfigured,
        hasDatabaseAdmin: adminCount > 0,
        envPasscodeConfigured,
        smtpConfigured: isSmtpConfigured(),
      });
    } catch (error) {
      console.error('Failed to check local auth status:', error);
      res.status(500).json({ error: 'Não foi possível verificar o status de acesso.' });
    }
  });

  app.get('/api/auth/session', async (req, res) => {
    try {
      const actor = await resolveActorFromRequest(req);
      if (!actor || actor.siteId === -1) {
        res.json({ authenticated: false, user: null });
        return;
      }
      res.json({
        authenticated: true,
        user: {
          uid: actor.uid,
          email: actor.email,
          displayName: actor.displayName,
          role: actor.role,
          adminLevel: actor.adminLevel,
          siteId: actor.siteId,
          allowedSiteIds: actor.allowedSiteIds,
          municipality: actor.municipality,
        },
      });
    } catch (error) {
      console.error('Session check failed:', error);
      res.json({ authenticated: false, user: null });
    }
  });

  app.post('/api/auth/local/setup', async (req, res) => {
    try {
      const envPasscodeConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
      const existingAdmins = await countAdminCredentials();
      if (existingAdmins > 0 || envPasscodeConfigured) {
        res.status(409).json({
          error: 'O acesso administrativo inicial já foi configurado. Faça login normalmente.',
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

      const tenant = await ensureDefaultTenant(getConfiguredBaseDomain(req));
      const created = await upsertLocalCredential({
        email,
        displayName,
        password,
        role: 'admin',
        adminLevel: 'provider_admin',
        defaultSiteId: tenant.siteId,
        municipality: 'Site Principal + Todos os Subdomínios',
      });

      const { rawToken, session } = await createDbSession({
        credentialId: created.id,
        email: created.email,
        displayName: created.displayName,
        role: 'admin',
        adminLevel: 'provider_admin',
        siteId: tenant.siteId,
        municipality: created.municipality,
        userAgent: String(req.headers['user-agent'] || ''),
        ipAddress: getClientIp(req),
      });

      setSessionCookie(req, res, rawToken);

      await recordAuditLog({
        siteId: tenant.siteId,
        clientId: tenant.clientId,
        actorEmail: created.email,
        actorRole: 'admin',
        actorType: 'provider_technical',
        action: 'local_admin_setup',
        resourceType: 'auth',
        target: created.email,
        details: 'Credencial administrativa inicial criada no PostgreSQL.',
        sessionId: session.id,
      });

      res.status(201).json({
        token: rawToken,
        user: {
          uid: `local:${created.id}`,
          email: created.email,
          displayName: created.displayName,
          role: 'admin',
          adminLevel: 'provider_admin',
          siteId: tenant.siteId,
          allowedSiteIds: [tenant.siteId],
          municipality: created.municipality,
        },
      });
    } catch (error) {
      console.error('Failed to setup local admin:', error);
      res.status(500).json({ error: 'Não foi possível criar a conta inicial.' });
    }
  });

  app.post('/api/auth/local/login', async (req, res) => {
    try {
      const ip = getClientIp(req);
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Informe e-mail e senha.' });
        return;
      }

      if (isRateLimited(`login:${ip}:${email}`, 10, 10 * 60 * 1000)) {
        res.status(429).json({
          error: 'Muitas tentativas de login seguidas. Aguarde alguns minutos e tente novamente.',
        });
        return;
      }

      const tenant = await ensureDefaultTenant(getConfiguredBaseDomain(req));
      const envPasscode = process.env['ADMIN_PASSCODE']?.trim();

      if (
        envPasscode &&
        email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
        safeCompareStrings(password, envPasscode)
      ) {
        const { rawToken, session } = await createDbSession({
          credentialId: null,
          email,
          displayName: 'Administrador Técnico (Ambiente)',
          role: 'admin',
          adminLevel: 'provider_admin',
          siteId: tenant.siteId,
          municipality: 'Site Principal + Todos os Subdomínios',
          userAgent: String(req.headers['user-agent'] || ''),
          ipAddress: ip,
        });
        setSessionCookie(req, res, rawToken);
        await recordAuditLog({
          siteId: tenant.siteId,
          clientId: tenant.clientId,
          actorEmail: email,
          actorRole: 'admin',
          actorType: 'provider_technical',
          action: 'local_login_env',
          resourceType: 'auth',
          target: email,
          details: 'Login técnico via ADMIN_PASSCODE.',
          sessionId: session.id,
        });
        res.json({
          token: rawToken,
          user: {
            uid: `local:env:${email}`,
            email,
            displayName: 'Administrador Técnico (Ambiente)',
            role: 'admin',
            adminLevel: 'provider_admin',
            siteId: tenant.siteId,
            allowedSiteIds: [tenant.siteId],
            municipality: 'Site Principal + Todos os Subdomínios',
          },
        });
        return;
      }

      const credential = await findCredentialByEmail(email);
      if (!credential || !credential.active || !verifyPassword(password, credential.passwordHash)) {
        await recordAuditLog({
          siteId: tenant.siteId,
          actorEmail: email,
          actorRole: 'anonymous',
          actorType: 'system',
          action: 'login_failed',
          resourceType: 'auth',
          target: email,
          details: `Tentativa de login recusada (IP ${ip}).`,
        });
        res.status(401).json({ error: 'E-mail ou senha incorretos.' });
        return;
      }

      await markCredentialLogin(credential.id);
      const adminLevel = normalizeAdminLevel(credential.role, credential.adminLevel);
      const legacyRole: 'admin' | 'gestor' = adminLevel === 'provider_admin' ? 'admin' : 'gestor';
      const allowedSiteIds = await getAllowedSiteIdsForCredential(credential.id);
      const initialSiteId = credential.defaultSiteId || allowedSiteIds[0] || tenant.siteId;

      const { rawToken, session } = await createDbSession({
        credentialId: credential.id,
        email: credential.email,
        displayName: credential.displayName,
        role: legacyRole,
        adminLevel,
        siteId: initialSiteId,
        municipality: credential.municipality,
        userAgent: String(req.headers['user-agent'] || ''),
        ipAddress: ip,
      });

      setSessionCookie(req, res, rawToken);

      await recordAuditLog({
        siteId: initialSiteId,
        actorEmail: credential.email,
        actorRole: legacyRole,
        actorType: actorAuditType(adminLevel),
        action: 'local_login',
        resourceType: 'auth',
        target: credential.email,
        details: 'Sessão iniciada com senha protegida no PostgreSQL.',
        sessionId: session.id,
      });

      res.json({
        token: rawToken,
        user: {
          uid: `local:${credential.id}`,
          email: credential.email,
          displayName: credential.displayName,
          role: legacyRole,
          adminLevel,
          siteId: initialSiteId,
          allowedSiteIds,
          municipality: credential.municipality,
        },
      });
    } catch (error) {
      console.error('Local login error:', error);
      res.status(500).json({ error: 'Não foi possível validar o login no momento.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const actor = await resolveActorFromRequest(req);
      if (actor?.sessionId) {
        await revokeDbSessionById(actor.sessionId);
        await recordAuditLog({
          siteId: actor.siteId > 0 ? actor.siteId : 1,
          actorEmail: actor.email,
          actorRole: actor.role,
          actorType: actorAuditType(actor.adminLevel),
          action: 'logout',
          resourceType: 'auth',
          target: actor.email,
          details: 'Sessão encerrada pelo usuário.',
          sessionId: actor.sessionId,
        });
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch {
      clearSessionCookie(req, res);
      res.json({ ok: true });
    }
  });

  app.get('/api/auth/sessions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const filterEmail =
        req.actor!.adminLevel === 'provider_admin' && req.query['all'] === 'true'
          ? undefined
          : req.actor!.email;
      const sessions = await listActiveSessions(filterEmail);
      res.json({
        sessions: sessions.map((s) => ({
          ...s,
          expiresAt: s.expiresAt.toISOString(),
          lastSeenAt: s.lastSeenAt.toISOString(),
          createdAt: s.createdAt.toISOString(),
          isCurrent: s.id === req.actor!.sessionId,
        })),
      });
    } catch (error) {
      console.error('Failed to list sessions:', error);
      res.status(500).json({ error: 'Não foi possível carregar sessões ativas.' });
    }
  });

  app.post('/api/auth/sessions/:id/revoke', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de sessão inválido.' });
        return;
      }
      const restriction =
        req.actor!.adminLevel === 'provider_admin' ? undefined : req.actor!.email;
      const revoked = await revokeDbSessionById(id, restriction);
      if (!revoked) {
        res.status(404).json({ error: 'Sessão não encontrada.' });
        return;
      }
      await recordAuditLog({
        siteId: req.actor!.siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'revoke_session',
        resourceType: 'auth',
        target: revoked.email,
        details: `Sessão #${id} revogada.`,
        sessionId: req.actor!.sessionId,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to revoke session:', error);
      res.status(500).json({ error: 'Não foi possível revogar a sessão.' });
    }
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.actor?.credentialId) {
        res.status(400).json({
          error: 'Esta conta usa senha de ambiente do servidor e não pode ser alterada aqui.',
        });
        return;
      }
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'A nova senha deve ter entre 8 e 128 caracteres.' });
        return;
      }

      const credential = await findCredentialById(req.actor.credentialId);
      if (!credential || !verifyPassword(currentPassword, credential.passwordHash)) {
        res.status(401).json({ error: 'A senha atual informada está incorreta.' });
        return;
      }

      await updateCredentialPassword(credential.id, newPassword);
      await revokeAllOtherSessionsForCredential(credential.id, req.actor.sessionId ?? undefined);

      await recordAuditLog({
        siteId: req.actor.siteId,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
        actorType: actorAuditType(req.actor.adminLevel),
        action: 'change_password',
        resourceType: 'auth',
        target: req.actor.email,
        details: 'Senha alterada pelo próprio usuário; outras sessões foram encerradas.',
        sessionId: req.actor.sessionId,
      });

      res.json({ ok: true, message: 'Senha atualizada com segurança.' });
    } catch (error) {
      console.error('Failed to change password:', error);
      res.status(500).json({ error: 'Não foi possível atualizar a senha agora.' });
    }
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const ip = getClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (isRateLimited(`forgot:${ip}`, 5, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Aguarde alguns minutos antes de solicitar outro link.' });
      return;
    }

    const neutralMessage = isSmtpConfigured()
      ? 'Se o e-mail estiver cadastrado, enviamos um link de uso único válido por 30 minutos.'
      : 'Pedido registrado. Como o envio automático de e-mail (SMTP) não está ativo neste servidor, solicite o link de uso único ao suporte técnico.';

    try {
      const credential = await findCredentialByEmail(email);
      if (credential && credential.active) {
        const { rawToken } = await createPasswordResetToken(credential.id, ip);
        const resetUrl = `${getPublicBaseUrl(req)}/?reset_token=${encodeURIComponent(rawToken)}`;
        await sendPasswordResetEmail({
          to: credential.email,
          displayName: credential.displayName,
          resetUrl,
          expiresMinutes: 30,
        });
        await recordAuditLog({
          siteId: credential.defaultSiteId || 1,
          actorEmail: credential.email,
          actorRole: credential.role,
          actorType: 'system',
          action: 'password_reset_requested',
          resourceType: 'auth',
          target: credential.email,
          details: isSmtpConfigured()
            ? 'Token de recuperação enviado por SMTP.'
            : 'Token de recuperação gerado (SMTP não configurado).',
        });
      }
      res.json({ ok: true, message: neutralMessage, smtpConfigured: isSmtpConfigured() });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.json({ ok: true, message: neutralMessage, smtpConfigured: isSmtpConfigured() });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (!token || token.length < 16) {
        res.status(400).json({ error: 'Código de recuperação inválido ou incompleto.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'A nova senha deve ter entre 8 e 128 caracteres.' });
        return;
      }

      const updated = await consumePasswordResetToken(token, newPassword);
      if (!updated) {
        res.status(400).json({
          error: 'Link de recuperação inválido, já utilizado ou expirado (validade de 30 minutos).',
        });
        return;
      }

      await recordAuditLog({
        siteId: 1,
        actorEmail: updated.email,
        actorRole: 'gestor',
        actorType: 'system',
        action: 'password_reset_completed',
        resourceType: 'auth',
        target: updated.email,
        details: 'Senha redefinida com token de uso único; sessões anteriores revogadas.',
      });

      res.json({ ok: true, message: 'Senha redefinida com sucesso! Já pode entrar.' });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Não foi possível concluir a redefinição de senha.' });
    }
  });

  // ============================================================================
  // PUBLIC CMS & CITIZEN PARTICIPATION ROUTES (100% POSTGRESQL, NO PII LEAKAGE)
  // ============================================================================
  app.get('/api/cms/public', async (req, res) => {
    try {
      const siteId = await resolvePublicSiteId(req);
      const bundle = await getPublicPortalBundle(siteId, false);
      res.json({ siteId, ...bundle });
    } catch (error) {
      console.error('Failed to load public CMS bundle:', error);
      res.status(500).json({ error: 'Não foi possível carregar o conteúdo do portal.' });
    }
  });

  app.get('/api/public/protocols/:code', async (req, res) => {
    try {
      const siteId = await resolvePublicSiteId(req);
      const code = String(req.params['code'] || '').trim().toUpperCase();
      if (!/^GAB-2026-[0-9]{4,6}$/.test(code)) {
        res.status(400).json({ error: 'Formato de protocolo inválido.' });
        return;
      }
      const tracker = await getPublicProtocolTrackerPg(siteId, code);
      if (!tracker) {
        res.status(404).json({ error: 'Protocolo não encontrado.' });
        return;
      }
      res.json({ tracker });
    } catch (error) {
      console.error('Failed to load protocol tracker:', error);
      res.status(500).json({ error: 'Não foi possível consultar o protocolo.' });
    }
  });

  app.post('/api/public/requests', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(`pub_req:${ip}`, 10, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Muitas solicitações enviadas. Tente novamente em instantes.' });
        return;
      }
      const siteId = await resolvePublicSiteId(req);
      const citizenName = typeof req.body?.citizenName === 'string' ? req.body.citizenName.trim() : '';
      const citizenContact =
        typeof req.body?.citizenContact === 'string' ? req.body.citizenContact.trim() : '';
      const municipality =
        typeof req.body?.municipality === 'string' ? req.body.municipality.trim() : 'Crissiumal';
      const neighborhood =
        typeof req.body?.neighborhood === 'string' ? req.body.neighborhood.trim() : '';
      const category = (req.body?.category || 'Pavimentação e Vias') as RequestCategory;
      const urgency =
        req.body?.urgency === 'Urgente' || req.body?.urgency === 'Prioritária'
          ? req.body.urgency
          : 'Normal';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

      if (citizenName.length < 2 || citizenContact.length < 5 || description.length < 10) {
        res.status(400).json({ error: 'Preencha nome, contato e descrição completa da demanda.' });
        return;
      }

      const protocolCode = await createCitizenRequestPg(siteId, {
        citizenName,
        citizenContact,
        municipality,
        neighborhood: neighborhood || 'Centro',
        category,
        urgency,
        description,
      });

      liveEventHub.publish({ type: 'protocol_updated', siteId, protocolCode });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'citizen_requests' });
      res.status(201).json({ protocolCode });
    } catch (error) {
      console.error('Failed to submit citizen request:', error);
      res.status(500).json({ error: 'Não foi possível registrar a solicitação.' });
    }
  });

  app.post('/api/public/comments', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(`pub_com:${ip}`, 15, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Aguarde alguns minutos antes de comentar novamente.' });
        return;
      }
      const siteId = await resolvePublicSiteId(req);
      const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
      const targetType = req.body?.targetType === 'proposal' ? 'proposal' : 'article';
      const authorName = typeof req.body?.authorName === 'string' ? req.body.authorName.trim() : '';
      const municipality =
        typeof req.body?.municipality === 'string' ? req.body.municipality.trim() : 'Crissiumal';
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

      if (!targetId || authorName.length < 2 || content.length < 4) {
        res.status(400).json({ error: 'Informe seu nome e comentário.' });
        return;
      }

      await createCommentPg(siteId, { targetId, targetType, authorName, municipality, content });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'comments' });
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Failed to submit comment:', error);
      res.status(500).json({ error: 'Não foi possível salvar o comentário.' });
    }
  });

  app.post('/api/public/ratings', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(`pub_rat:${ip}`, 15, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Aguarde alguns minutos antes de enviar outra avaliação.' });
        return;
      }
      const siteId = await resolvePublicSiteId(req);
      const area = typeof req.body?.area === 'string' ? req.body.area : 'Infraestrutura';
      const municipality =
        typeof req.body?.municipality === 'string' ? req.body.municipality.trim() : 'Crissiumal';
      const score = Number(req.body?.score);
      const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';

      if (!Number.isFinite(score) || score < 1 || score > 5) {
        res.status(400).json({ error: 'Nota inválida.' });
        return;
      }

      await createSatisfactionRatingPg(siteId, {
        area: area as any,
        municipality,
        score,
        feedback,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'ratings' });
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Failed to submit rating:', error);
      res.status(500).json({ error: 'Não foi possível salvar sua avaliação.' });
    }
  });

  app.post('/api/public/newsletter', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(`pub_nl:${ip}`, 10, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
        return;
      }
      const siteId = await resolvePublicSiteId(req);
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const municipality =
        typeof req.body?.municipality === 'string' ? req.body.municipality.trim() : 'Crissiumal';

      if (name.length < 2 || !EMAIL_REGEX.test(email)) {
        res.status(400).json({ error: 'Informe nome e e-mail válidos.' });
        return;
      }

      await subscribeNewsletterPg(siteId, { name, email, municipality });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'newsletter_subscribers' });
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Failed to subscribe newsletter:', error);
      res.status(500).json({ error: 'Não foi possível concluir a inscrição.' });
    }
  });

  app.post('/api/public/contact', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(`pub_msg:${ip}`, 10, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Aguarde alguns minutos antes de enviar nova mensagem.' });
        return;
      }
      const siteId = await resolvePublicSiteId(req);
      const senderName = typeof req.body?.senderName === 'string' ? req.body.senderName.trim() : '';
      const senderEmail =
        typeof req.body?.senderEmail === 'string' ? req.body.senderEmail.trim().toLowerCase() : '';
      const municipality =
        typeof req.body?.municipality === 'string' ? req.body.municipality.trim() : 'Crissiumal';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

      if (senderName.length < 2 || !EMAIL_REGEX.test(senderEmail) || message.length < 5) {
        res.status(400).json({ error: 'Preencha nome, e-mail e mensagem.' });
        return;
      }

      await createContactMessagePg(siteId, {
        senderName,
        senderEmail,
        municipality,
        subject: subject || 'Mensagem pelo Portal',
        message,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'contact_messages' });
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Failed to send contact message:', error);
      res.status(500).json({ error: 'Não foi possível enviar sua mensagem.' });
    }
  });

  // ============================================================================
  // STAFF CMS & OPERATIONS ROUTES (STRICTLY SCOPED BY req.actor.siteId)
  // ============================================================================
  app.get('/api/cms/staff', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const [bundle, citizenRequests, contactMessages, subscribers, metrics, drafts] =
        await Promise.all([
          getPublicPortalBundle(siteId, true),
          listCitizenRequestsPg(siteId),
          listContactMessagesPg(siteId),
          listNewsletterSubscribersPg(siteId),
          getEngagementMetricsPg(siteId),
          listUserDraftsForSite(siteId),
        ]);

      // Compute informative 30+ day stale content alerts (never mutates anything!)
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const staleWorks = bundle.works
        .filter((w) => {
          if (w.status === 'Concluída') return false;
          const ts = new Date(w.updatedAt || w.createdAt || 0).getTime();
          return ts > 0 && ts < thirtyDaysAgo;
        })
        .map((w) => ({
          id: w.id,
          type: 'work' as const,
          title: w.title,
          updatedAt: w.updatedAt || w.createdAt || '',
        }));

      const latestArticleTs = bundle.articles[0]
        ? new Date(bundle.articles[0].updatedAt || bundle.articles[0].createdAt || 0).getTime()
        : 0;
      const noRecentNews = latestArticleTs > 0 && latestArticleTs < thirtyDaysAgo;

      res.json({
        siteId,
        articles: bundle.articles,
        works: bundle.works,
        proposals: bundle.proposals,
        amendments: bundle.amendments,
        documents: bundle.documents,
        alerts: bundle.alerts,
        newsletterEditions: bundle.newsletterEditions,
        muralAds: bundle.muralAds,
        citizenRequests,
        contactMessages,
        subscribers,
        metrics,
        activeVisualDrafts: drafts,
        staleWarnings: {
          staleWorks,
          noRecentNews,
        },
      });
    } catch (error) {
      console.error('Failed to load staff CMS bundle:', error);
      res.status(500).json({ error: 'Não foi possível carregar os dados do painel.' });
    }
  });

  app.post('/api/cms/articles', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      if (title.length < 3 || body.length < 10) {
        res.status(400).json({ error: 'Informe título e texto da notícia.' });
        return;
      }
      const requestedPos = Number(req.body?.position);
      const created = await createArticlePg(siteId, {
        title,
        subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle : '',
        category: req.body?.category || 'Comunidade',
        municipality: req.body?.municipality || 'Crissiumal',
        neighborhood: req.body?.neighborhood || 'Geral',
        author: req.body?.author || req.actor!.displayName || 'Walter Luiz Heck',
        readTimeMinutes:
          Number(req.body?.readTimeMinutes) ||
          Math.max(1, Math.round(body.split(/\s+/).length / 180)),
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '',
        featured: Boolean(req.body?.featured),
        status: req.body?.status === 'draft' ? 'draft' : 'published',
        body,
        publishedAt: req.body?.publishedAt || new Date().toISOString().slice(0, 10),
        position: Number.isFinite(requestedPos) && requestedPos > 0 ? requestedPos : 1,
      });

      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: created.status === 'draft' ? 'create_article_draft' : 'publish_article',
        resourceType: 'article',
        target: created.slugId,
        reason: req.actor!.supportReason,
        details: `${created.status === 'draft' ? 'Rascunho criado' : 'Notícia publicada'}: "${created.title}"`,
        sessionId: req.actor!.sessionId,
      });

      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'articles' });
      res.status(201).json({ article: created });
    } catch (error) {
      console.error('Failed to create article:', error);
      res.status(500).json({ error: 'Não foi possível salvar a notícia.' });
    }
  });

  app.patch('/api/cms/articles/:slugId/status', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const slugId = String(req.params['slugId'] || '');
      const status = req.body?.status === 'draft' ? 'draft' : 'published';
      const updated = await updateArticleStatusPg(siteId, slugId, status);
      if (!updated) {
        res.status(404).json({ error: 'Notícia não encontrada neste site.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: status === 'published' ? 'publish_article' : 'unpublish_article',
        resourceType: 'article',
        target: slugId,
        reason: req.actor!.supportReason,
        details: `Notícia "${updated.title}" marcada como ${status === 'published' ? 'publicada' : 'rascunho'}.`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'articles' });
      res.json({ article: updated });
    } catch (error) {
      console.error('Failed to update article status:', error);
      res.status(500).json({ error: 'Não foi possível atualizar a notícia.' });
    }
  });

  app.patch('/api/cms/articles/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const identifier = String(req.params['slugId'] || '');
      const updated = await updateArticlePg(siteId, identifier, {
        title: typeof req.body?.title === 'string' ? req.body.title : undefined,
        subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle : undefined,
        body: typeof req.body?.body === 'string' ? req.body.body : undefined,
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
        publishedAt: typeof req.body?.publishedAt === 'string' ? req.body.publishedAt : undefined,
        status:
          req.body?.status === 'draft' || req.body?.status === 'published'
            ? req.body.status
            : undefined,
        author: typeof req.body?.author === 'string' ? req.body.author : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        municipality: typeof req.body?.municipality === 'string' ? req.body.municipality : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Publicação não encontrada neste site.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'update_article',
        resourceType: 'article',
        target: `#${updated.id} (${updated.slugId})`,
        reason: req.actor!.supportReason,
        details: `Publicação #${updated.id} atualizada: "${updated.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'articles' });
      res.json({ article: { ...updated, postCode: updated.id } });
    } catch (error) {
      console.error('Failed to update article:', error);
      res.status(500).json({ error: 'Não foi possível atualizar a publicação.' });
    }
  });

  app.patch(
    '/api/cms/articles/:slugId/position',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const identifier = String(req.params['slugId'] || '');
        const position =
          typeof req.body?.position === 'number' || typeof req.body?.position === 'string'
            ? Number(req.body.position)
            : undefined;
        const delta =
          typeof req.body?.delta === 'number' || typeof req.body?.delta === 'string'
            ? Number(req.body.delta)
            : undefined;
        if (
          (position === undefined || !Number.isFinite(position)) &&
          (delta === undefined || !Number.isFinite(delta))
        ) {
          res.status(400).json({ error: 'Informe uma posição ou deslocamento válido.' });
          return;
        }
        const result = await moveArticleToPositionPg(siteId, identifier, { position, delta });
        if (!result) {
          res.status(404).json({ error: 'Publicação não encontrada neste site.' });
          return;
        }
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'reorder_article',
          resourceType: 'article',
          target: `#${result.article.id}`,
          reason: req.actor!.supportReason,
          details: `Publicação #${result.article.id} movida para a ${result.position}ª posição.`,
          sessionId: req.actor!.sessionId,
        });
        liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'articles' });
        res.json({ ok: true, position: result.position, postCode: result.article.id });
      } catch (error) {
        console.error('Failed to reorder article:', error);
        res.status(500).json({ error: 'Não foi possível reordenar a publicação.' });
      }
    }
  );

  app.delete('/api/cms/articles/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const slugId = String(req.params['slugId'] || '');
      const deleted = await deleteArticlePg(siteId, slugId);
      if (!deleted) {
        res.status(404).json({ error: 'Publicação não encontrada.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'delete_article',
        resourceType: 'article',
        target: `#${deleted.id} (${deleted.slugId})`,
        reason: req.actor!.supportReason,
        details: `Publicação removida: "${deleted.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'articles' });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete article:', error);
      res.status(500).json({ error: 'Não foi possível remover a publicação.' });
    }
  });

  // Mural Sidebar Advertising Routes
  const sanitizeAdLink = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/')
    ) {
      return trimmed.slice(0, 500);
    }
    return '';
  };

  app.post('/api/cms/mural-ads', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (title.length < 2) {
        res.status(400).json({ error: 'Informe o nome ou título do anúncio.' });
        return;
      }
      const rawLink = typeof req.body?.linkUrl === 'string' ? req.body.linkUrl.trim() : '';
      const linkUrl = sanitizeAdLink(rawLink);
      if (rawLink && !linkUrl) {
        res.status(400).json({ error: 'Use um link iniciado por https://, http:// ou /.' });
        return;
      }
      const ad = await createMuralAdPg(siteId, {
        title,
        description: typeof req.body?.description === 'string' ? req.body.description : '',
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '',
        linkUrl,
        afterPosition: Number(req.body?.afterPosition) || 5,
        active: req.body?.active !== false,
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'create_mural_ad',
        resourceType: 'mural_ad',
        target: String(ad.id),
        reason: req.actor!.supportReason,
        details: `Anúncio "${ad.title}" cadastrado na região da ${ad.afterPosition}ª publicação.`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'mural_ads' });
      res.status(201).json({ ad });
    } catch (error) {
      console.error('Failed to create mural ad:', error);
      res.status(500).json({ error: 'Não foi possível salvar o anúncio.' });
    }
  });

  app.patch('/api/cms/mural-ads/:id', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const adId = Number(req.params['id']);
      if (!Number.isFinite(adId) || adId <= 0) {
        res.status(400).json({ error: 'Código de anúncio inválido.' });
        return;
      }
      const rawLink = typeof req.body?.linkUrl === 'string' ? req.body.linkUrl.trim() : undefined;
      const safeLink = rawLink !== undefined ? sanitizeAdLink(rawLink) : undefined;
      if (rawLink && !safeLink) {
        res.status(400).json({ error: 'Use um link iniciado por https://, http:// ou /.' });
        return;
      }
      const ad = await updateMuralAdPg(siteId, adId, {
        title: typeof req.body?.title === 'string' ? req.body.title : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
        linkUrl: safeLink,
        afterPosition:
          req.body?.afterPosition !== undefined ? Number(req.body.afterPosition) : undefined,
        active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
      });
      if (!ad) {
        res.status(404).json({ error: 'Anúncio não encontrado.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'mural_ads' });
      res.json({ ad });
    } catch (error) {
      console.error('Failed to update mural ad:', error);
      res.status(500).json({ error: 'Não foi possível atualizar o anúncio.' });
    }
  });

  app.delete('/api/cms/mural-ads/:id', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const adId = Number(req.params['id']);
      if (!Number.isFinite(adId) || adId <= 0) {
        res.status(400).json({ error: 'Código de anúncio inválido.' });
        return;
      }
      const deleted = await deleteMuralAdPg(siteId, adId);
      if (!deleted) {
        res.status(404).json({ error: 'Anúncio não encontrado.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'mural_ads' });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete mural ad:', error);
      res.status(500).json({ error: 'Não foi possível remover o anúncio.' });
    }
  });

  app.post('/api/cms/works', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      if (title.length < 3 || description.length < 5) {
        res.status(400).json({ error: 'Informe nome e descrição da obra.' });
        return;
      }
      const created = await createPublicWorkPg(siteId, {
        title,
        municipality: req.body?.municipality || 'Crissiumal',
        neighborhood: req.body?.neighborhood || 'Centro',
        interventionType: req.body?.interventionType || 'Pavimentação',
        status: req.body?.status || 'Em Execução',
        progressPercent: Number(req.body?.progressPercent) || 0,
        budget: Number(req.body?.budget) || 0,
        amendmentRef: req.body?.amendmentRef || '',
        contractor: req.body?.contractor || '',
        expectedCompletion: req.body?.expectedCompletion || '',
        description,
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '',
        lat: Number(req.body?.lat) || -27.4986,
        lng: Number(req.body?.lng) || -54.1011,
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'create_work',
        resourceType: 'work',
        target: created.slugId,
        reason: req.actor!.supportReason,
        details: `Obra cadastrada: "${created.title}" (${created.progressPercent}%)`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'works' });
      res.status(201).json({ work: created });
    } catch (error) {
      console.error('Failed to create work:', error);
      res.status(500).json({ error: 'Não foi possível salvar a obra.' });
    }
  });

  app.patch('/api/cms/works/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const slugId = String(req.params['slugId'] || '');
      const updated = await updatePublicWorkPg(siteId, slugId, {
        status: req.body?.status || 'Em Execução',
        progressPercent: Number(req.body?.progressPercent) || 0,
        description: typeof req.body?.description === 'string' ? req.body.description : '',
        imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Obra não encontrada neste site.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'update_work',
        resourceType: 'work',
        target: slugId,
        reason: req.actor!.supportReason,
        details: `Obra "${updated.title}" atualizada para ${updated.status} (${updated.progressPercent}%).`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'works' });
      res.json({ work: updated });
    } catch (error) {
      console.error('Failed to update work:', error);
      res.status(500).json({ error: 'Não foi possível atualizar a obra.' });
    }
  });

  app.delete('/api/cms/works/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const slugId = String(req.params['slugId'] || '');
      const deleted = await deletePublicWorkPg(siteId, slugId);
      if (!deleted) {
        res.status(404).json({ error: 'Obra não encontrada.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'delete_work',
        resourceType: 'work',
        target: slugId,
        reason: req.actor!.supportReason,
        details: `Obra removida: "${deleted.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'works' });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete work:', error);
      res.status(500).json({ error: 'Não foi possível remover a obra.' });
    }
  });

  app.post('/api/cms/proposals', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const created = await createProposalPg(siteId, {
        code: String(req.body?.code || 'PAL-2026'),
        title: String(req.body?.title || ''),
        axis: req.body?.axis || 'Desenvolvimento Regional',
        status: req.body?.status || 'Em Tramitação',
        municipalityScope: String(req.body?.municipalityScope || 'Região Celeiro'),
        summary: String(req.body?.summary || ''),
        impactMetric: String(req.body?.impactMetric || ''),
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'create_proposal',
        resourceType: 'proposal',
        target: created.slugId,
        reason: req.actor!.supportReason,
        details: `Palestra/proposta criada: "${created.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'proposals' });
      res.status(201).json({ proposal: created });
    } catch (error) {
      console.error('Failed to create proposal:', error);
      res.status(500).json({ error: 'Não foi possível salvar a palestra/proposta.' });
    }
  });

  app.patch('/api/cms/proposals/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const slugId = String(req.params['slugId'] || '');
      const updated = await updateProposalPg(siteId, slugId, {
        code: String(req.body?.code || 'PAL-2026'),
        title: String(req.body?.title || ''),
        axis: req.body?.axis || 'Desenvolvimento Regional',
        status: req.body?.status || 'Em Tramitação',
        municipalityScope: String(req.body?.municipalityScope || 'Região Celeiro'),
        summary: String(req.body?.summary || ''),
        impactMetric: String(req.body?.impactMetric || ''),
      });
      if (!updated) {
        res.status(404).json({ error: 'Proposta não encontrada.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'update_proposal',
        resourceType: 'proposal',
        target: slugId,
        reason: req.actor!.supportReason,
        details: `Palestra/proposta atualizada: "${updated.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'proposals' });
      res.json({ proposal: updated });
    } catch (error) {
      console.error('Failed to update proposal:', error);
      res.status(500).json({ error: 'Não foi possível atualizar a proposta.' });
    }
  });

  app.delete('/api/cms/proposals/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const deleted = await deleteProposalPg(siteId, String(req.params['slugId'] || ''));
      if (!deleted) {
        res.status(404).json({ error: 'Proposta não encontrada.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'proposals' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível remover a proposta.' });
    }
  });

  app.post('/api/cms/amendments', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const created = await createAmendmentPg(siteId, {
        number: String(req.body?.number || ''),
        title: String(req.body?.title || ''),
        municipality: String(req.body?.municipality || 'Crissiumal'),
        area: req.body?.area || 'Infraestrutura',
        year: Number(req.body?.year) || 2026,
        allocatedValue: Number(req.body?.allocatedValue) || 0,
        paidValue: Number(req.body?.paidValue) || 0,
        status: req.body?.status || 'Empenhada',
        federalSourceCode: String(req.body?.federalSourceCode || ''),
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'create_amendment',
        resourceType: 'amendment',
        target: created.slugId,
        reason: req.actor!.supportReason,
        details: `Emenda/recurso registrado: "${created.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'amendments' });
      res.status(201).json({ amendment: created });
    } catch {
      res.status(500).json({ error: 'Não foi possível salvar o recurso/emenda.' });
    }
  });

  app.patch('/api/cms/amendments/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const updated = await updateAmendmentPg(siteId, String(req.params['slugId'] || ''), {
        number: String(req.body?.number || ''),
        title: String(req.body?.title || ''),
        municipality: String(req.body?.municipality || 'Crissiumal'),
        area: req.body?.area || 'Infraestrutura',
        year: Number(req.body?.year) || 2026,
        allocatedValue: Number(req.body?.allocatedValue) || 0,
        paidValue: Number(req.body?.paidValue) || 0,
        status: req.body?.status || 'Empenhada',
        federalSourceCode: String(req.body?.federalSourceCode || ''),
      });
      if (!updated) {
        res.status(404).json({ error: 'Recurso não encontrado.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'amendments' });
      res.json({ amendment: updated });
    } catch {
      res.status(500).json({ error: 'Não foi possível atualizar o recurso.' });
    }
  });

  app.delete('/api/cms/amendments/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const deleted = await deleteAmendmentPg(siteId, String(req.params['slugId'] || ''));
      if (!deleted) {
        res.status(404).json({ error: 'Recurso não encontrado.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'amendments' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível remover o recurso.' });
    }
  });

  app.post('/api/cms/documents', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const created = await createPublicDocumentPg(siteId, {
        code: String(req.body?.code || 'DOC-2026'),
        title: String(req.body?.title || ''),
        category: req.body?.category || 'Prestação de Contas',
        year: Number(req.body?.year) || 2026,
        summary: String(req.body?.summary || ''),
        fileUrl: typeof req.body?.fileUrl === 'string' ? req.body.fileUrl : '',
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'create_document',
        resourceType: 'document',
        target: created.slugId,
        reason: req.actor!.supportReason,
        details: `Documento publicado: "${created.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'documents' });
      res.status(201).json({ document: created });
    } catch {
      res.status(500).json({ error: 'Não foi possível salvar o documento.' });
    }
  });

  app.delete('/api/cms/documents/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const deleted = await deletePublicDocumentPg(siteId, String(req.params['slugId'] || ''));
      if (!deleted) {
        res.status(404).json({ error: 'Documento não encontrado.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'documents' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível remover o documento.' });
    }
  });

  app.post('/api/cms/alerts', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const created = await createServiceAlertPg(siteId, {
        title: String(req.body?.title || ''),
        municipality: String(req.body?.municipality || 'Crissiumal'),
        severity: req.body?.severity || 'Atenção',
        category: req.body?.category || 'Defesa Civil e Chuvas',
        message: String(req.body?.message || ''),
        active: true,
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'create_alert',
        resourceType: 'alert',
        target: created.slugId,
        reason: req.actor!.supportReason,
        details: `Aviso publicado: "${created.title}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'alerts' });
      res.status(201).json({ alert: created });
    } catch {
      res.status(500).json({ error: 'Não foi possível publicar o aviso.' });
    }
  });

  app.delete('/api/cms/alerts/:slugId', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const deleted = await deleteServiceAlertPg(siteId, String(req.params['slugId'] || ''));
      if (!deleted) {
        res.status(404).json({ error: 'Aviso não encontrado.' });
        return;
      }
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'alerts' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível remover o aviso.' });
    }
  });

  app.patch(
    '/api/cms/requests/:protocolCode',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const protocolCode = String(req.params['protocolCode'] || '').trim().toUpperCase();
        const status = (req.body?.status || 'em_analise') as RequestStatus;
        const assignedDepartment =
          typeof req.body?.assignedDepartment === 'string'
            ? req.body.assignedDepartment
            : 'Triagem Regional';
        const managerNotes =
          typeof req.body?.managerNotes === 'string' ? req.body.managerNotes : '';

        const updated = await updateCitizenRequestStatusPg(siteId, protocolCode, {
          status,
          assignedDepartment,
          managerNotes,
        });
        if (!updated) {
          res.status(404).json({ error: 'Protocolo não encontrado neste site.' });
          return;
        }
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'update_citizen_request',
          resourceType: 'citizen_request',
          target: protocolCode,
          reason: req.actor!.supportReason,
          details: `Protocolo ${protocolCode} atualizado para "${status}".`,
          sessionId: req.actor!.sessionId,
        });
        liveEventHub.publish({ type: 'protocol_updated', siteId, protocolCode });
        liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'citizen_requests' });
        res.json({ request: updated });
      } catch (error) {
        console.error('Failed to update citizen request:', error);
        res.status(500).json({ error: 'Não foi possível atualizar o atendimento.' });
      }
    }
  );

  app.patch('/api/cms/contacts/:id/reply', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const updated = await markContactMessageRepliedPg(siteId, id);
      if (!updated) {
        res.status(404).json({ error: 'Mensagem não encontrada.' });
        return;
      }
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'reply_contact_message',
        resourceType: 'contact_message',
        target: String(id),
        reason: req.actor!.supportReason,
        details: `Mensagem de ${updated.senderName} marcada como respondida.`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'contact_messages' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível atualizar a mensagem.' });
    }
  });

  app.post('/api/cms/newsletter/editions', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const siteId = req.actor!.siteId;
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const highlights = typeof req.body?.highlights === 'string' ? req.body.highlights.trim() : '';
      if (subject.length < 3 || highlights.length < 5) {
        res.status(400).json({ error: 'Informe assunto e destaques do boletim.' });
        return;
      }
      const subs = await listNewsletterSubscribersPg(siteId);
      const editionNumber = Number(req.body?.editionNumber) || 1;
      const created = await publishNewsletterEditionPg(siteId, {
        editionNumber,
        subject,
        highlights,
        recipientCount: subs.filter((s) => s.active).length,
        sentByEmail: req.actor!.email,
      });
      await recordAuditLog({
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'publish_newsletter',
        resourceType: 'newsletter',
        target: `ed-${editionNumber}`,
        reason: req.actor!.supportReason,
        details: `Boletim #${editionNumber} publicado: "${subject}"`,
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'cms_updated', siteId, resource: 'newsletter_editions' });
      res.status(201).json({ edition: created });
    } catch {
      res.status(500).json({ error: 'Não foi possível publicar o boletim.' });
    }
  });

  // ============================================================================
  // VISUAL BUILDER, USER-SCOPED DRAFTS, REVISIONS & APPEARANCE (SITE-SCOPED)
  // ============================================================================
  app.get('/api/site-map', (_req, res) => {
    res.json({
      items: COMPONENT_ALIAS_REGISTRY,
      total: COMPONENT_ALIAS_REGISTRY.length,
    });
  });

  app.get('/api/site-settings', async (req, res) => {
    try {
      const siteId = await resolvePublicSiteId(req);
      const includeDraft = req.query['preview'] === 'draft';
      const actor = await resolveActorFromRequest(req).catch(() => null);

      const [visualBuilderRow, appearanceRow, userDraftRow, sharedDraftRow] = await Promise.all([
        getSiteSetting<Record<string, unknown>>(siteId, 'visual_builder', ''),
        getSiteSetting<Record<string, unknown>>(siteId, 'site_appearance', ''),
        actor?.email
          ? getSiteSetting<Record<string, unknown>>(siteId, 'visual_builder_draft', actor.email)
          : Promise.resolve(null),
        getSiteSetting<Record<string, unknown>>(siteId, 'visual_builder_draft', ''),
      ]);

      const activeDraft = userDraftRow || sharedDraftRow;

      res.json({
        siteId,
        visualBuilder: visualBuilderRow?.value ?? null,
        visualVersion: visualBuilderRow?.version ?? 1,
        appearance: appearanceRow?.value ?? null,
        hasDraft: Boolean(activeDraft),
        draftVersion: activeDraft?.version ?? 0,
        draftOwner: activeDraft?.updatedBy ?? '',
        draftVisualBuilder: includeDraft ? activeDraft?.value ?? null : null,
      });
    } catch (error) {
      console.error('Failed to load site settings:', error);
      res.json({
        siteId: 1,
        visualBuilder: null,
        appearance: null,
        hasDraft: false,
        draftVersion: 0,
        draftVisualBuilder: null,
      });
    }
  });

  app.put(
    '/api/site-settings/visual-builder',
    express.json({ limit: '2mb' }),
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const config = req.body?.config;
        const summary =
          typeof req.body?.summary === 'string' && req.body.summary.trim()
            ? req.body.summary.trim().slice(0, 160)
            : 'Alteração visual publicada no site';
        if (!config || typeof config !== 'object' || !config.pages) {
          res.status(400).json({ error: 'Configuração visual inválida.' });
          return;
        }
        await savePortalSettingWithRevision(
          siteId,
          'visual_builder',
          config,
          req.actor!.email,
          summary
        );
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'save_visual_builder',
          resourceType: 'visual_builder',
          target: `site:${siteId}`,
          reason: req.actor!.supportReason,
          details: summary,
          sessionId: req.actor!.sessionId,
        });
        liveEventHub.publish({ type: 'settings_updated', siteId, resource: 'visual_builder' });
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
        const siteId = req.actor!.siteId;
        const config = req.body?.config;
        const expectedVersion =
          typeof req.body?.expectedVersion === 'number' ? req.body.expectedVersion : undefined;
        if (!config || typeof config !== 'object' || !config.pages) {
          res.status(400).json({ error: 'Rascunho visual inválido.' });
          return;
        }
        const result = await upsertSiteSetting({
          siteId,
          settingKey: 'visual_builder_draft',
          ownerEmail: req.actor!.email,
          value: config,
          updatedBy: req.actor!.email,
          expectedVersion,
        });

        if (result.conflict) {
          res.status(409).json({
            error:
              'Seu rascunho foi atualizado em outra aba. Recarregue antes de salvar para não perder alterações.',
            currentVersion: result.version,
          });
          return;
        }

        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'save_visual_draft',
          resourceType: 'visual_builder_draft',
          target: `site:${siteId}`,
          reason: req.actor!.supportReason,
          details: `Rascunho individual salvo (versão ${result.version}).`,
          sessionId: req.actor!.sessionId,
        });
        res.json({ ok: true, version: result.version, previewUrl: '/?preview=draft' });
      } catch (error) {
        console.error('Failed to save visual draft:', error);
        res.status(500).json({ error: 'Não foi possível salvar o rascunho.' });
      }
    }
  );

  app.post(
    '/api/site-settings/visual-builder/publish-draft',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const userDraft = await getSiteSetting<Record<string, unknown>>(
          siteId,
          'visual_builder_draft',
          req.actor!.email
        );
        const sharedDraft = userDraft
          ? null
          : await getSiteSetting<Record<string, unknown>>(siteId, 'visual_builder_draft', '');
        const draft = userDraft || sharedDraft;

        if (!draft) {
          res.status(404).json({ error: 'Nenhum rascunho pendente para publicar.' });
          return;
        }
        const summary =
          typeof req.body?.summary === 'string' && req.body.summary.trim()
            ? req.body.summary.trim().slice(0, 160)
            : 'Rascunho aprovado e publicado no site';
        await savePortalSettingWithRevision(
          siteId,
          'visual_builder',
          draft.value,
          req.actor!.email,
          summary
        );
        await deleteSiteSetting(siteId, 'visual_builder_draft', userDraft ? req.actor!.email : '');
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'publish_visual_draft',
          resourceType: 'visual_builder',
          target: `site:${siteId}`,
          reason: req.actor!.supportReason,
          details: summary,
          sessionId: req.actor!.sessionId,
        });
        liveEventHub.publish({ type: 'settings_updated', siteId, resource: 'visual_builder' });
        res.json({ ok: true, visualBuilder: draft.value });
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
        const siteId = req.actor!.siteId;
        await deleteSiteSetting(siteId, 'visual_builder_draft', req.actor!.email);
        await deleteSiteSetting(siteId, 'visual_builder_draft', '');
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'discard_visual_draft',
          resourceType: 'visual_builder_draft',
          target: `site:${siteId}`,
          reason: req.actor!.supportReason,
          details: 'Rascunho visual descartado.',
          sessionId: req.actor!.sessionId,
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
    requireClientAdminOrProvider,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const appearance = req.body?.appearance;
        const summary =
          typeof req.body?.summary === 'string' && req.body.summary.trim()
            ? req.body.summary.trim().slice(0, 160)
            : 'Aparência e contrastes atualizados';
        if (!appearance || typeof appearance !== 'object') {
          res.status(400).json({ error: 'Configuração de aparência inválida.' });
          return;
        }
        await savePortalSettingWithRevision(
          siteId,
          'site_appearance',
          appearance,
          req.actor!.email,
          summary
        );
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'save_site_appearance',
          resourceType: 'site_appearance',
          target: `site:${siteId}`,
          reason: req.actor!.supportReason,
          details: summary,
          sessionId: req.actor!.sessionId,
        });
        liveEventHub.publish({ type: 'settings_updated', siteId, resource: 'appearance' });
        res.json({ ok: true });
      } catch (error) {
        console.error('Failed to save appearance settings:', error);
        res.status(500).json({ error: 'Não foi possível salvar a aparência.' });
      }
    }
  );

  app.get('/api/site-settings/history', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const revisions = await listPortalSettingRevisions(req.actor!.siteId, 25);
      res.json({ revisions });
    } catch (error) {
      console.error('Failed to load settings history:', error);
      res.status(500).json({ error: 'Não foi possível carregar o histórico de versões.' });
    }
  });

  app.post(
    '/api/site-settings/rollback/:id',
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const id = Number(req.params['id']);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID de versão inválido.' });
          return;
        }
        const revision = await getPortalSettingRevisionById(siteId, id);
        if (!revision) {
          res.status(404).json({ error: 'Versão não encontrada para este site.' });
          return;
        }
        const parsed = JSON.parse(revision.valueJson) as Record<string, unknown>;
        const settingKey =
          revision.settingKey === 'site_appearance' ? 'site_appearance' : 'visual_builder';
        const restoreSummary = `Versão restaurada: ${revision.summary || `#${id}`}`;
        await savePortalSettingWithRevision(
          siteId,
          settingKey,
          parsed,
          req.actor!.email,
          restoreSummary
        );
        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'rollback_setting',
          resourceType: settingKey,
          target: `revision:${id}`,
          reason: req.actor!.supportReason,
          details: restoreSummary,
          sessionId: req.actor!.sessionId,
        });
        liveEventHub.publish({ type: 'settings_updated', siteId, resource: settingKey });
        res.json({ ok: true, settingKey, restoredValue: parsed });
      } catch (error) {
        console.error('Failed to rollback setting revision:', error);
        res.status(500).json({ error: 'Não foi possível restaurar esta versão.' });
      }
    }
  );

  // ============================================================================
  // MEDIA & DOCUMENT LIBRARY (PERSISTENT STORAGE + METADATA + SOFT DELETE/RESTORE)
  // ============================================================================
  app.get('/api/media', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const includeDeleted = req.query['includeDeleted'] === 'true';
      const files = await listMediaFiles(req.actor!.siteId, includeDeleted);
      res.json({
        files: files.map((f) => ({
          ...f,
          deletedAt: f.deletedAt ? f.deletedAt.toISOString() : null,
          createdAt: f.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Failed to list media files:', error);
      res.status(500).json({ error: 'Não foi possível carregar a biblioteca de arquivos.' });
    }
  });

  app.post(
    '/api/media/upload',
    express.json({ limit: '12mb' }),
    requireAuth,
    requireStaff,
    async (req: AuthRequest, res) => {
      try {
        const siteId = req.actor!.siteId;
        const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
        const originalName =
          typeof req.body?.filename === 'string' ? req.body.filename.trim().slice(0, 140) : 'arquivo';

        const match = dataUrl.match(
          /^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/
        );
        if (!match) {
          res.status(400).json({ error: 'Formato não aceito. Envie foto (JPG, PNG, WEBP) ou PDF.' });
          return;
        }

        const mime = match[1];
        const isDoc = mime === 'application/pdf';
        const maxBytes = isDoc ? 8 * 1024 * 1024 : 5 * 1024 * 1024;
        const buffer = Buffer.from(match[2], 'base64');

        if (buffer.length === 0 || buffer.length > maxBytes) {
          res.status(400).json({
            error: isDoc
              ? 'O documento PDF deve ter no máximo 8 MB.'
              : 'A imagem deve ter no máximo 5 MB após otimização.',
          });
          return;
        }

        if (!validateFileMagicBytes(mime, buffer)) {
          res.status(400).json({
            error: 'O conteúdo do arquivo não confere com o formato informado.',
          });
          return;
        }

        const ext =
          mime === 'application/pdf'
            ? 'pdf'
            : mime === 'image/png'
            ? 'png'
            : mime === 'image/webp'
            ? 'webp'
            : 'jpg';
        const prefix = isDoc ? 'doc' : 'img';
        const siteSubdir = `site-${siteId}`;
        const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const siteDir = path.resolve(uploadsDir, siteSubdir);
        const targetPath = path.resolve(siteDir, filename);

        if (
          !siteDir.startsWith(uploadsDir + path.sep) ||
          !targetPath.startsWith(siteDir + path.sep)
        ) {
          res.status(400).json({ error: 'Caminho de arquivo inválido.' });
          return;
        }

        fs.mkdirSync(siteDir, { recursive: true });
        fs.writeFileSync(targetPath, buffer);

        const publicUrl = `/assets/uploads/${siteSubdir}/${filename}`;
        const saved = await recordMediaFile({
          siteId,
          filename: `${siteSubdir}/${filename}`,
          originalName,
          mimeType: mime,
          sizeBytes: buffer.length,
          kind: isDoc ? 'document' : 'image',
          url: publicUrl,
          uploadedBy: req.actor!.email,
        });

        await recordAuditLog({
          siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: actorAuditType(req.actor!.adminLevel),
          action: 'media_upload',
          resourceType: isDoc ? 'document_file' : 'image_file',
          target: filename,
          reason: req.actor!.supportReason,
          details: `Arquivo "${originalName}" enviado (${Math.round(buffer.length / 1024)} KB).`,
          sessionId: req.actor!.sessionId,
        });

        liveEventHub.publish({ type: 'media_updated', siteId });
        res.status(201).json({
          url: publicUrl,
          file: {
            ...saved,
            deletedAt: null,
            createdAt: saved.createdAt.toISOString(),
          },
        });
      } catch (error) {
        console.error('Media upload error:', error);
        res.status(500).json({ error: 'Não foi possível salvar o arquivo enviado.' });
      }
    }
  );

  app.delete('/api/media/:id', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const deleted = await softDeleteMediaFile(req.actor!.siteId, id);
      if (!deleted) {
        res.status(404).json({ error: 'Arquivo não encontrado neste site.' });
        return;
      }
      await recordAuditLog({
        siteId: req.actor!.siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'media_soft_delete',
        resourceType: 'media_file',
        target: deleted.originalName || deleted.filename,
        reason: req.actor!.supportReason,
        details: 'Arquivo movido para a lixeira da biblioteca.',
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'media_updated', siteId: req.actor!.siteId });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível mover o arquivo para a lixeira.' });
    }
  });

  app.post('/api/media/:id/restore', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      const restored = await restoreMediaFile(req.actor!.siteId, id);
      if (!restored) {
        res.status(404).json({ error: 'Arquivo não encontrado.' });
        return;
      }
      await recordAuditLog({
        siteId: req.actor!.siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: actorAuditType(req.actor!.adminLevel),
        action: 'media_restore',
        resourceType: 'media_file',
        target: restored.originalName || restored.filename,
        reason: req.actor!.supportReason,
        details: 'Arquivo restaurado da lixeira.',
        sessionId: req.actor!.sessionId,
      });
      liveEventHub.publish({ type: 'media_updated', siteId: req.actor!.siteId });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível restaurar o arquivo.' });
    }
  });

  // ============================================================================
  // TRANSPARENT AUDIT TRAIL FOR CLIENTS (READ-ONLY) & METRICS
  // ============================================================================
  app.get(
    '/api/client/audit',
    requireAuth,
    requireClientAdminOrProvider,
    async (req: AuthRequest, res) => {
      try {
        const onlyTechnical = req.query['onlyTechnical'] === 'true';
        const logs = await listRecentAuditLogs({
          limit: 60,
          siteId: req.actor!.siteId,
          onlyProviderTechnical: onlyTechnical,
        });
        res.json({
          siteId: req.actor!.siteId,
          logs: logs.map((l) => ({
            ...l,
            createdAt: l.createdAt.toISOString(),
          })),
        });
      } catch (error) {
        console.error('Failed to load client audit logs:', error);
        res.status(500).json({ error: 'Não foi possível carregar o histórico de atividades.' });
      }
    }
  );

  const validEngagementTypes = new Set([
    'article_view',
    'social_share',
    'search_query',
    'proposal_view',
    'document_view',
  ]);
  app.post('/api/engagement', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (isRateLimited(`eng:${ip}`, 60, 60 * 1000)) {
        res.status(200).json({ ok: false });
        return;
      }
      const siteId = await resolvePublicSiteId(req);
      const eventType = typeof req.body?.eventType === 'string' ? req.body.eventType : '';
      const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
      if (!validEngagementTypes.has(eventType) || !targetId) {
        res.status(400).json({ ok: false });
        return;
      }
      await recordEngagementEventPg({
        siteId,
        eventType: eventType as any,
        targetId,
        channel: typeof req.body?.channel === 'string' ? req.body.channel : '',
        municipality: typeof req.body?.municipality === 'string' ? req.body.municipality : '',
      });
      res.status(201).json({ ok: true });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  app.get('/api/admin/metrics', requireAuth, requireStaff, async (req: AuthRequest, res) => {
    try {
      const metrics = await getEngagementMetricsPg(req.actor!.siteId);
      res.json(metrics);
    } catch (error) {
      console.error('Failed to load PostgreSQL metrics:', error);
      res.status(500).json({ error: 'Não foi possível carregar métricas do portal.' });
    }
  });

  // ============================================================================
  // PROVIDER-ONLY TECHNICAL PANEL ROUTES (MULTI-CLIENT, SITES, SUPPORT, ACCOUNTS)
  // ============================================================================
  app.get('/api/provider/clients', requireAuth, requireProviderAdmin, async (_req, res) => {
    try {
      const [clientsList, sitesList] = await Promise.all([listClients(), listSites()]);
      res.json({
        clients: clientsList.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
        sites: sitesList.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
      });
    } catch (error) {
      console.error('Failed to list clients/sites:', error);
      res.status(500).json({ error: 'Não foi possível carregar clientes e sites.' });
    }
  });

  app.post('/api/provider/clients', requireAuth, requireProviderAdmin, async (req: AuthRequest, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
      const slug = rawSlug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36);
      if (name.length < 2 || !SLUG_REGEX.test(slug)) {
        res.status(400).json({ error: 'Informe nome e identificador válido para o cliente.' });
        return;
      }
      const created = await createClient({
        slug,
        name,
        contactName: typeof req.body?.contactName === 'string' ? req.body.contactName : '',
        contactEmail: typeof req.body?.contactEmail === 'string' ? req.body.contactEmail : '',
        plan: typeof req.body?.plan === 'string' ? req.body.plan : 'padrao',
      });
      await recordAuditLog({
        siteId: req.actor!.siteId,
        clientId: created.id,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: 'provider_technical',
        action: 'create_client',
        resourceType: 'client',
        target: created.slug,
        details: `Novo cliente cadastrado: ${created.name}`,
        sessionId: req.actor!.sessionId,
      });
      res.status(201).json({ client: created });
    } catch (error) {
      console.error('Failed to create client:', error);
      res.status(500).json({ error: 'Não foi possível criar o cliente (verifique se o slug já existe).' });
    }
  });

  app.post('/api/provider/sites', requireAuth, requireProviderAdmin, async (req: AuthRequest, res) => {
    try {
      const clientId = Number(req.body?.clientId);
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
      const primaryDomain =
        typeof req.body?.primaryDomain === 'string' ? req.body.primaryDomain.trim().toLowerCase() : '';
      if (!Number.isInteger(clientId) || clientId <= 0 || title.length < 2 || !SLUG_REGEX.test(slug)) {
        res.status(400).json({ error: 'Informe cliente, título e slug válido para o site.' });
        return;
      }
      const created = await createSite({
        clientId,
        slug,
        primaryDomain,
        title,
        description: typeof req.body?.description === 'string' ? req.body.description : '',
      });
      await recordAuditLog({
        siteId: created.id,
        clientId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: 'provider_technical',
        action: 'create_site',
        resourceType: 'site',
        target: created.slug,
        details: `Novo site criado: ${created.title} (${created.primaryDomain || created.slug})`,
        sessionId: req.actor!.sessionId,
      });
      res.status(201).json({ site: created });
    } catch (error) {
      console.error('Failed to create site:', error);
      res.status(500).json({ error: 'Não foi possível criar o site.' });
    }
  });

  app.post(
    '/api/provider/support-access',
    requireAuth,
    requireProviderAdmin,
    async (req: AuthRequest, res) => {
      try {
        const targetSiteId = Number(req.body?.siteId);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
        if (!Number.isInteger(targetSiteId) || targetSiteId <= 0 || reason.length < 4) {
          res.status(400).json({ error: 'Informe o site e o motivo do acesso de suporte.' });
          return;
        }
        const site = await findSiteById(targetSiteId);
        if (!site) {
          res.status(404).json({ error: 'Site não encontrado.' });
          return;
        }
        await recordAuditLog({
          siteId: site.id,
          clientId: site.clientId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: 'provider_technical',
          action: 'provider_support_access',
          resourceType: 'site',
          target: site.title,
          reason,
          details: `Equipe técnica acessou o site "${site.title}" para suporte.`,
          sessionId: req.actor!.sessionId,
        });
        res.json({ ok: true, site });
      } catch {
        res.status(500).json({ error: 'Não foi possível registrar o acesso de suporte.' });
      }
    }
  );

  app.post(
    '/api/provider/credentials/:id/reset-link',
    requireAuth,
    requireProviderAdmin,
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params['id']);
        const credential = await findCredentialById(id);
        if (!credential) {
          res.status(404).json({ error: 'Conta não encontrada.' });
          return;
        }
        const { rawToken, expiresAt } = await createPasswordResetToken(
          credential.id,
          getClientIp(req)
        );
        const resetUrl = `${getPublicBaseUrl(req)}/?reset_token=${encodeURIComponent(rawToken)}`;
        await recordAuditLog({
          siteId: credential.defaultSiteId || 1,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: 'provider_technical',
          action: 'generate_password_reset_link',
          resourceType: 'auth',
          target: credential.email,
          details: 'Link temporário (30 min, uso único) gerado pela equipe técnica.',
          sessionId: req.actor!.sessionId,
        });
        res.json({
          ok: true,
          resetUrl,
          expiresAt: expiresAt.toISOString(),
        });
      } catch {
        res.status(500).json({ error: 'Não foi possível gerar o link de recuperação.' });
      }
    }
  );

  app.get('/api/admin/credentials', requireAuth, requireProviderAdmin, async (_req, res) => {
    try {
      const credentials = await listSafeCredentials();
      res.json({ credentials });
    } catch (error) {
      console.error('Failed to list credentials:', error);
      res.status(500).json({ error: 'Erro ao carregar contas de acesso.' });
    }
  });

  app.post('/api/admin/credentials', requireAuth, requireProviderAdmin, async (req: AuthRequest, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const displayName =
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const adminLevel: AdminLevel =
        req.body?.adminLevel === 'provider_admin' || req.body?.role === 'admin'
          ? 'provider_admin'
          : req.body?.adminLevel === 'content_editor'
          ? 'content_editor'
          : 'client_admin';
      const legacyRole: 'admin' | 'gestor' = adminLevel === 'provider_admin' ? 'admin' : 'gestor';
      const defaultSiteId = Number(req.body?.siteId) > 0 ? Number(req.body.siteId) : 1;
      const municipality =
        typeof req.body?.municipality === 'string' && req.body.municipality.trim()
          ? req.body.municipality.trim().slice(0, 500)
          : 'Site Principal';

      if (!EMAIL_REGEX.test(email)) {
        res.status(400).json({ error: 'Informe um e-mail válido.' });
        return;
      }
      if (displayName.length < 2 || displayName.length > 80) {
        res.status(400).json({ error: 'Informe o nome completo (2 a 80 caracteres).' });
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
        role: legacyRole,
        adminLevel,
        defaultSiteId,
        municipality,
        createdByUserId: req.actor?.dbUserId ?? null,
      });

      await recordAuditLog({
        siteId: defaultSiteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: 'provider_technical',
        action: 'upsert_credential',
        resourceType: 'credential',
        target: saved.email,
        details: `Conta ${adminLevel} vinculada ao site #${defaultSiteId} criada/atualizada.`,
        sessionId: req.actor!.sessionId,
      });

      res.status(201).json({ credential: saved });
    } catch (error) {
      console.error('Failed to save credential:', error);
      res.status(500).json({ error: 'Não foi possível salvar a credencial.' });
    }
  });

  app.delete(
    '/api/admin/credentials/:id',
    requireAuth,
    requireProviderAdmin,
    async (req: AuthRequest, res) => {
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
          siteId: req.actor!.siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: 'provider_technical',
          action: 'delete_credential',
          resourceType: 'credential',
          target: deleted.email,
          details: 'Credencial removida do PostgreSQL.',
          sessionId: req.actor!.sessionId,
        });
        res.json({ deleted });
      } catch (error) {
        console.error('Failed to delete credential:', error);
        res.status(500).json({ error: 'Não foi possível excluir a credencial.' });
      }
    }
  );

  app.get('/api/admin/subdomains', requireAuth, requireProviderAdmin, async (req, res) => {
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

  app.post('/api/admin/subdomains', requireAuth, requireProviderAdmin, async (req: AuthRequest, res) => {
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
      const siteId = Number(req.body?.siteId) > 0 ? Number(req.body.siteId) : req.actor!.siteId;
      const customHostname =
        typeof req.body?.hostname === 'string' && req.body.hostname.trim().length > 0
          ? req.body.hostname.trim().toLowerCase()
          : `${slug}.${baseDomain}`;

      if (!SLUG_REGEX.test(slug)) {
        res.status(400).json({
          error: 'Subdomínio inválido. Use apenas letras minúsculas, números e hífen.',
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
        siteId,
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
        siteId,
        actorEmail: req.actor!.email,
        actorRole: req.actor!.role,
        actorType: 'provider_technical',
        action: 'upsert_subdomain',
        resourceType: 'subdomain',
        target: saved.hostname,
        details: `Destino ${saved.targetType}: ${saved.targetValue}`,
        sessionId: req.actor!.sessionId,
      });

      res.status(201).json({ subdomain: saved });
    } catch (error) {
      console.error('Failed to save subdomain:', error);
      res.status(500).json({ error: 'Não foi possível salvar o subdomínio.' });
    }
  });

  app.patch(
    '/api/admin/subdomains/:id',
    requireAuth,
    requireProviderAdmin,
    async (req: AuthRequest, res) => {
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
          siteId: updated.siteId || 1,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: 'provider_technical',
          action: 'toggle_subdomain',
          resourceType: 'subdomain',
          target: updated.hostname,
          details: active ? 'Ativado' : 'Desativado',
          sessionId: req.actor!.sessionId,
        });
        res.json({ subdomain: updated });
      } catch (error) {
        console.error('Failed to toggle subdomain:', error);
        res.status(500).json({ error: 'Não foi possível atualizar o subdomínio.' });
      }
    }
  );

  app.delete(
    '/api/admin/subdomains/:id',
    requireAuth,
    requireProviderAdmin,
    async (req: AuthRequest, res) => {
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
          siteId: req.actor!.siteId,
          actorEmail: req.actor!.email,
          actorRole: req.actor!.role,
          actorType: 'provider_technical',
          action: 'delete_subdomain',
          resourceType: 'subdomain',
          target: deleted.slug,
          details: 'Subdomínio removido.',
          sessionId: req.actor!.sessionId,
        });
        res.json({ deleted });
      } catch (error) {
        console.error('Failed to delete subdomain:', error);
        res.status(500).json({ error: 'Não foi possível excluir o subdomínio.' });
      }
    }
  );

  app.get('/api/admin/audit', requireAuth, requireProviderAdmin, async (_req, res) => {
    try {
      const logs = await listRecentAuditLogs({ limit: 80 });
      res.json({
        logs: logs.map((l) => ({
          ...l,
          createdAt: l.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Failed to load audit logs:', error);
      res.status(500).json({ error: 'Não foi possível carregar o histórico global.' });
    }
  });

  // ============================================================================
  // EXTERNAL OPTIONAL INTEGRATIONS (WEATHER & FEDERAL OPEN DATA — GRACEFUL FALLBACK)
  // ============================================================================
  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat ?? -27.4986);
    const lng = Number(req.query.lng ?? -54.1011);
    const name = String(req.query.name ?? 'Crissiumal');

    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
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
    } catch {
      res.status(502).json({
        error: 'Previsão do tempo temporariamente indisponível.',
      });
    }
  });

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
    console.log(`Portal Blog1 (PostgreSQL) server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Express server:', err);
  process.exit(1);
});
