import crypto from 'crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  localCredentials,
  portalEngagementEvents,
  portalSettingRevisions,
  portalSettings,
  portalSubdomains,
  securityAuditLogs,
  users,
} from './schema.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'edinho.grubert@gmail.com';

const SCRYPT_KEY_LEN = 64;

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, SCRYPT_KEY_LEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, storedHex] = parts;
  if (!salt || !storedHex) return false;
  try {
    const derived = crypto.scryptSync(plainPassword, salt, SCRYPT_KEY_LEN);
    const storedBuf = Buffer.from(storedHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  role?: 'admin' | 'gestor' | 'cidadao';
  municipality?: string;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const effectiveRole =
    normalizedEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
      ? 'admin'
      : params.role || 'cidadao';
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        displayName: params.displayName || normalizedEmail.split('@')[0] || 'Usuário',
        role: effectiveRole,
        municipality: params.municipality || 'Crissiumal',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          displayName: params.displayName || normalizedEmail.split('@')[0] || 'Usuário',
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Não foi possível sincronizar o perfil no banco de dados.', { cause: error });
  }
}

export async function countAdminCredentials(): Promise<number> {
  try {
    const rows = await db
      .select({ id: localCredentials.id })
      .from(localCredentials)
      .where(eq(localCredentials.role, 'admin'));
    return rows.length;
  } catch (error) {
    console.error('Database countAdminCredentials failed:', error);
    throw new Error('Não foi possível consultar credenciais administrativas.', { cause: error });
  }
}

export async function findCredentialByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(localCredentials)
      .where(eq(localCredentials.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database findCredentialByEmail failed:', error);
    throw new Error('Falha ao validar credenciais de acesso.', { cause: error });
  }
}

export async function listSafeCredentials() {
  try {
    return await db
      .select({
        id: localCredentials.id,
        email: localCredentials.email,
        displayName: localCredentials.displayName,
        role: localCredentials.role,
        municipality: localCredentials.municipality,
        active: localCredentials.active,
        lastLoginAt: localCredentials.lastLoginAt,
        createdAt: localCredentials.createdAt,
        updatedAt: localCredentials.updatedAt,
      })
      .from(localCredentials)
      .orderBy(desc(localCredentials.createdAt));
  } catch (error) {
    console.error('Database listSafeCredentials failed:', error);
    throw new Error('Não foi possível listar as contas cadastradas.', { cause: error });
  }
}

export async function upsertLocalCredential(params: {
  email: string;
  displayName: string;
  password: string;
  role: 'admin' | 'gestor';
  municipality: string;
  createdByUserId?: number | null;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const passwordHash = hashPassword(params.password);
  try {
    const [row] = await db
      .insert(localCredentials)
      .values({
        email: normalizedEmail,
        displayName: params.displayName.trim(),
        role: params.role,
        municipality: params.municipality.trim() || 'Crissiumal',
        passwordHash,
        active: true,
        createdByUserId: params.createdByUserId ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: localCredentials.email,
        set: {
          displayName: params.displayName.trim(),
          role: params.role,
          municipality: params.municipality.trim() || 'Crissiumal',
          passwordHash,
          active: true,
          updatedAt: new Date(),
        },
      })
      .returning({
        id: localCredentials.id,
        email: localCredentials.email,
        displayName: localCredentials.displayName,
        role: localCredentials.role,
        municipality: localCredentials.municipality,
        active: localCredentials.active,
        createdAt: localCredentials.createdAt,
        updatedAt: localCredentials.updatedAt,
      });
    return row;
  } catch (error) {
    console.error('Database upsertLocalCredential failed:', error);
    throw new Error('Não foi possível salvar a credencial no banco.', { cause: error });
  }
}

export async function markCredentialLogin(credentialId: number) {
  try {
    await db
      .update(localCredentials)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(localCredentials.id, credentialId));
  } catch (error) {
    console.error('Database markCredentialLogin failed:', error);
  }
}

export async function deleteLocalCredential(credentialId: number) {
  try {
    const deleted = await db
      .delete(localCredentials)
      .where(eq(localCredentials.id, credentialId))
      .returning({ id: localCredentials.id, email: localCredentials.email });
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database deleteLocalCredential failed:', error);
    throw new Error('Não foi possível remover a credencial selecionada.', { cause: error });
  }
}

const DEFAULT_SUBDOMAINS: Array<{
  slug: string;
  title: string;
  description: string;
  targetType: 'portal_page' | 'proxy_service' | 'redirect';
  targetValue: string;
  themeAccent: 'sky' | 'agro';
}> = [
  {
    slug: 'palestras',
    title: 'Palestras, Livro & Cooperativismo',
    description: 'Agenda de palestras, conceitos do livro "Por que minha cidade encolheu" e emendas.',
    targetType: 'portal_page',
    targetValue: 'palestras',
    themeAccent: 'agro',
  },
  {
    slug: 'obras',
    title: 'Mapa Interativo de Obras',
    description: 'Acompanhamento georreferenciado de obras e investimentos na Região Celeiro.',
    targetType: 'portal_page',
    targetValue: 'obras',
    themeAccent: 'sky',
  },
  {
    slug: 'jornal',
    title: 'Jornal Agro & Cidades',
    description: 'Notícias regionais, galeria fotográfica e vídeos da comunidade.',
    targetType: 'portal_page',
    targetValue: 'jornal',
    themeAccent: 'sky',
  },
  {
    slug: 'participar',
    title: 'Protocolo & Escuta Cidadã',
    description: 'Solicitações comunitárias sem login, protocolo ao vivo e newsletter semanal.',
    targetType: 'portal_page',
    targetValue: 'participar',
    themeAccent: 'agro',
  },
];

export async function ensureDefaultSubdomains(baseDomain: string) {
  try {
    const existing = await db.select({ id: portalSubdomains.id }).from(portalSubdomains).limit(1);
    if (existing.length > 0) return;

    const cleanBase = baseDomain.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim() || 'portal.local';
    for (const item of DEFAULT_SUBDOMAINS) {
      await db
        .insert(portalSubdomains)
        .values({
          slug: item.slug,
          hostname: `${item.slug}.${cleanBase}`,
          title: item.title,
          description: item.description,
          targetType: item.targetType,
          targetValue: item.targetValue,
          themeAccent: item.themeAccent,
          active: true,
        })
        .onConflictDoNothing({ target: portalSubdomains.slug });
    }
  } catch (error) {
    console.error('Database ensureDefaultSubdomains failed:', error);
    throw new Error('Não foi possível inicializar os subdomínios padrão.', { cause: error });
  }
}

export async function listSubdomains(onlyActive = false) {
  try {
    const baseQuery = db
      .select()
      .from(portalSubdomains)
      .orderBy(portalSubdomains.slug);
    if (onlyActive) {
      return await db
        .select()
        .from(portalSubdomains)
        .where(eq(portalSubdomains.active, true))
        .orderBy(portalSubdomains.slug);
    }
    return await baseQuery;
  } catch (error) {
    console.error('Database listSubdomains failed:', error);
    throw new Error('Não foi possível carregar os subdomínios.', { cause: error });
  }
}

export async function findSubdomainBySlug(slug: string) {
  try {
    const rows = await db
      .select()
      .from(portalSubdomains)
      .where(eq(portalSubdomains.slug, slug.toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database findSubdomainBySlug failed:', error);
    throw new Error('Falha ao resolver subdomínio.', { cause: error });
  }
}

export async function upsertSubdomain(params: {
  slug: string;
  hostname: string;
  title: string;
  description: string;
  targetType: 'portal_page' | 'proxy_service' | 'redirect';
  targetValue: string;
  themeAccent: 'sky' | 'agro';
  active?: boolean;
  createdByUserId?: number | null;
}) {
  try {
    const [row] = await db
      .insert(portalSubdomains)
      .values({
        slug: params.slug.toLowerCase(),
        hostname: params.hostname.toLowerCase(),
        title: params.title.trim(),
        description: params.description.trim(),
        targetType: params.targetType,
        targetValue: params.targetValue.trim(),
        themeAccent: params.themeAccent,
        active: params.active ?? true,
        createdByUserId: params.createdByUserId ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: portalSubdomains.slug,
        set: {
          hostname: params.hostname.toLowerCase(),
          title: params.title.trim(),
          description: params.description.trim(),
          targetType: params.targetType,
          targetValue: params.targetValue.trim(),
          themeAccent: params.themeAccent,
          active: params.active ?? true,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database upsertSubdomain failed:', error);
    throw new Error('Não foi possível salvar o subdomínio.', { cause: error });
  }
}

export async function toggleSubdomainActive(id: number, active: boolean) {
  try {
    const [row] = await db
      .update(portalSubdomains)
      .set({ active, updatedAt: new Date() })
      .where(eq(portalSubdomains.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    console.error('Database toggleSubdomainActive failed:', error);
    throw new Error('Não foi possível atualizar o status do subdomínio.', { cause: error });
  }
}

export async function deleteSubdomain(id: number) {
  try {
    const [row] = await db
      .delete(portalSubdomains)
      .where(eq(portalSubdomains.id, id))
      .returning({ id: portalSubdomains.id, slug: portalSubdomains.slug });
    return row ?? null;
  } catch (error) {
    console.error('Database deleteSubdomain failed:', error);
    throw new Error('Não foi possível excluir o subdomínio.', { cause: error });
  }
}

export async function recordAuditLog(params: {
  actorEmail: string;
  actorRole: string;
  action: string;
  target: string;
  details?: string;
}) {
  try {
    await db.insert(securityAuditLogs).values({
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: params.action,
      target: params.target,
      details: params.details || '',
    });
  } catch (error) {
    console.error('Database recordAuditLog failed:', error);
  }
}

export async function listRecentAuditLogs(limit = 25) {
  try {
    return await db
      .select()
      .from(securityAuditLogs)
      .orderBy(desc(securityAuditLogs.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Database listRecentAuditLogs failed:', error);
    throw new Error('Não foi possível consultar o histórico de auditoria.', { cause: error });
  }
}

export async function getPortalSetting<T = unknown>(key: string): Promise<T | null> {
  try {
    const rows = await db
      .select()
      .from(portalSettings)
      .where(eq(portalSettings.key, key))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return JSON.parse(row.valueJson) as T;
  } catch (error) {
    console.error(`Database getPortalSetting(${key}) failed:`, error);
    return null;
  }
}

export async function upsertPortalSetting(key: string, value: unknown, updatedBy: string) {
  try {
    const serialized = JSON.stringify(value);
    const [row] = await db
      .insert(portalSettings)
      .values({
        key,
        valueJson: serialized,
        updatedBy,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: portalSettings.key,
        set: {
          valueJson: serialized,
          updatedBy,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error(`Database upsertPortalSetting(${key}) failed:`, error);
    throw new Error('Não foi possível salvar as configurações no PostgreSQL.', { cause: error });
  }
}

export async function deletePortalSetting(key: string) {
  try {
    await db.delete(portalSettings).where(eq(portalSettings.key, key));
  } catch (error) {
    console.error(`Database deletePortalSetting(${key}) failed:`, error);
  }
}

export async function savePortalSettingWithRevision(
  key: 'visual_builder' | 'site_appearance',
  value: unknown,
  updatedBy: string,
  summary: string
) {
  const serialized = JSON.stringify(value);
  await upsertPortalSetting(key, value, updatedBy);
  try {
    await db.insert(portalSettingRevisions).values({
      settingKey: key,
      valueJson: serialized,
      summary: summary.trim().slice(0, 180) || 'Atualização publicada no portal',
      actorEmail: updatedBy,
    });
  } catch (error) {
    console.error(`Database savePortalSettingWithRevision(${key}) revision insert failed:`, error);
  }
}

export async function listPortalSettingRevisions(limit = 20) {
  try {
    return await db
      .select({
        id: portalSettingRevisions.id,
        settingKey: portalSettingRevisions.settingKey,
        summary: portalSettingRevisions.summary,
        actorEmail: portalSettingRevisions.actorEmail,
        createdAt: portalSettingRevisions.createdAt,
      })
      .from(portalSettingRevisions)
      .orderBy(desc(portalSettingRevisions.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Database listPortalSettingRevisions failed:', error);
    return [];
  }
}

export async function getPortalSettingRevisionById(id: number) {
  try {
    const rows = await db
      .select()
      .from(portalSettingRevisions)
      .where(eq(portalSettingRevisions.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error(`Database getPortalSettingRevisionById(${id}) failed:`, error);
    return null;
  }
}

export async function recordEngagementEventPg(params: {
  eventType: 'article_view' | 'social_share' | 'search_query' | 'proposal_view';
  targetId: string;
  channel?: string;
  municipality?: string;
}) {
  try {
    await db.insert(portalEngagementEvents).values({
      eventType: params.eventType,
      targetId: params.targetId.slice(0, 120),
      channel: (params.channel || '').slice(0, 60),
      municipality: (params.municipality || '').slice(0, 80),
    });
  } catch (error) {
    console.error('Database recordEngagementEventPg failed:', error);
  }
}

export async function getEngagementMetricsPg() {
  try {
    const rows = await db
      .select()
      .from(portalEngagementEvents)
      .orderBy(desc(portalEngagementEvents.createdAt))
      .limit(500);

    let views = 0;
    let shares = 0;
    let searches = 0;
    for (const r of rows) {
      if (r.eventType === 'article_view') views++;
      else if (r.eventType === 'social_share') shares++;
      else if (r.eventType === 'search_query') searches++;
    }

    return {
      views,
      shares,
      searches,
      recentEvents: rows.slice(0, 15).map((r) => ({
        id: `pg-${r.id}`,
        eventType: r.eventType as 'article_view' | 'social_share' | 'search_query' | 'proposal_view',
        targetId: r.targetId,
        channel: r.channel || undefined,
        municipality: r.municipality || undefined,
      })),
    };
  } catch (error) {
    console.error('Database getEngagementMetricsPg failed:', error);
    return { views: 0, shares: 0, searches: 0, recentEvents: [] };
  }
}
