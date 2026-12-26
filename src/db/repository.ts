import crypto from 'crypto';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { db } from './index.ts';
import {
  clients,
  localCredentials,
  mediaFiles,
  passwordResetTokens,
  portalEngagementEvents,
  portalSettingRevisions,
  portalSettings,
  portalSubdomains,
  securityAuditLogs,
  sites,
  siteSettings,
  userSessions,
  userSiteRoles,
  users,
} from './schema.ts';
import type { AdminLevel } from '../types/portal.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'edinho.grubert@gmail.com';
const SCRYPT_KEY_LEN = 64;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days revocable DB session
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes single-use token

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

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function normalizeAdminLevel(
  role?: string | null,
  adminLevel?: string | null
): AdminLevel {
  if (
    adminLevel === 'provider_admin' ||
    adminLevel === 'client_admin' ||
    adminLevel === 'content_editor'
  ) {
    return adminLevel;
  }
  return role === 'admin' ? 'provider_admin' : 'client_admin';
}

// ============================================================================
// MULTI-CLIENT & MULTI-SITE BOOTSTRAP + MANAGEMENT
// ============================================================================
let defaultTenantBootstrapped = false;

export async function ensureDefaultTenant(baseDomain = 'walterheck.duckdns.org'): Promise<{
  clientId: number;
  siteId: number;
}> {
  if (defaultTenantBootstrapped) {
    const existingSite = await db
      .select({ id: sites.id, clientId: sites.clientId })
      .from(sites)
      .orderBy(sites.id)
      .limit(1);
    if (existingSite[0]) {
      return { clientId: existingSite[0].clientId, siteId: existingSite[0].id };
    }
  }

  let [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.slug, 'walter-heck'))
    .limit(1);

  if (!client) {
    [client] = await db
      .insert(clients)
      .values({
        slug: 'walter-heck',
        name: 'Walter Luiz Heck',
        contactName: 'Edson / Walter Heck',
        contactEmail: BOOTSTRAP_ADMIN_EMAIL,
        plan: 'institucional',
        active: true,
      })
      .onConflictDoNothing({ target: clients.slug })
      .returning();

    if (!client) {
      [client] = await db
        .select()
        .from(clients)
        .where(eq(clients.slug, 'walter-heck'))
        .limit(1);
    }
  }

  let [site] = await db
    .select()
    .from(sites)
    .where(eq(sites.slug, 'site-principal'))
    .limit(1);

  if (!site) {
    [site] = await db
      .insert(sites)
      .values({
        clientId: client.id,
        slug: 'site-principal',
        primaryDomain: baseDomain || 'walterheck.duckdns.org',
        title: 'Portal Walter Luiz Heck',
        description: 'Portal institucional, jornal agro & cidades, obras e participação cidadã.',
        modulesJson: JSON.stringify({
          jornal: true,
          palestras: true,
          obras: true,
          sobre: true,
          participar: true,
        }),
        active: true,
      })
      .onConflictDoNothing({ target: sites.slug })
      .returning();

    if (!site) {
      [site] = await db
        .select()
        .from(sites)
        .where(eq(sites.slug, 'site-principal'))
        .limit(1);
    }
  }

  defaultTenantBootstrapped = true;
  return { clientId: client.id, siteId: site.id };
}

export async function listClients() {
  await ensureDefaultTenant();
  return db.select().from(clients).orderBy(clients.id);
}

export async function createClient(params: {
  slug: string;
  name: string;
  contactName?: string;
  contactEmail?: string;
  plan?: string;
}) {
  const [row] = await db
    .insert(clients)
    .values({
      slug: params.slug.toLowerCase().trim(),
      name: params.name.trim(),
      contactName: (params.contactName || '').trim(),
      contactEmail: (params.contactEmail || '').trim().toLowerCase(),
      plan: (params.plan || 'padrao').trim(),
      active: true,
      updatedAt: new Date(),
    })
    .returning();
  return row;
}

export async function listSites(clientId?: number) {
  await ensureDefaultTenant();
  if (clientId) {
    return db.select().from(sites).where(eq(sites.clientId, clientId)).orderBy(sites.id);
  }
  return db.select().from(sites).orderBy(sites.id);
}

export async function findSiteById(siteId: number) {
  const rows = await db.select().from(sites).where(eq(sites.id, siteId)).limit(1);
  return rows[0] ?? null;
}

export async function findSiteByDomainOrSlug(hostOrSlug: string) {
  const clean = hostOrSlug.trim().toLowerCase().split(':')[0];
  if (!clean) return null;
  const bySlug = await db.select().from(sites).where(eq(sites.slug, clean)).limit(1);
  if (bySlug[0]) return bySlug[0];
  const byDomain = await db.select().from(sites).where(eq(sites.primaryDomain, clean)).limit(1);
  return byDomain[0] ?? null;
}

export async function createSite(params: {
  clientId: number;
  slug: string;
  primaryDomain?: string;
  title: string;
  description?: string;
}) {
  const [row] = await db
    .insert(sites)
    .values({
      clientId: params.clientId,
      slug: params.slug.toLowerCase().trim(),
      primaryDomain: (params.primaryDomain || '').toLowerCase().trim(),
      title: params.title.trim(),
      description: (params.description || '').trim(),
      active: true,
      updatedAt: new Date(),
    })
    .returning();
  return row;
}

export async function getAllowedSiteIdsForCredential(credentialId: number): Promise<number[]> {
  const [cred] = await db
    .select({
      id: localCredentials.id,
      role: localCredentials.role,
      adminLevel: localCredentials.adminLevel,
      defaultSiteId: localCredentials.defaultSiteId,
    })
    .from(localCredentials)
    .where(eq(localCredentials.id, credentialId))
    .limit(1);

  if (!cred) return [];
  const level = normalizeAdminLevel(cred.role, cred.adminLevel);
  if (level === 'provider_admin') {
    const allSites = await db.select({ id: sites.id }).from(sites).orderBy(sites.id);
    return allSites.length > 0 ? allSites.map((s) => s.id) : [1];
  }

  const assigned = await db
    .select({ siteId: userSiteRoles.siteId })
    .from(userSiteRoles)
    .where(and(eq(userSiteRoles.credentialId, credentialId), eq(userSiteRoles.active, true)));

  const ids = new Set<number>(assigned.map((r) => r.siteId));
  if (cred.defaultSiteId) ids.add(cred.defaultSiteId);
  if (ids.size === 0) {
    const def = await ensureDefaultTenant();
    ids.add(def.siteId);
  }
  return Array.from(ids);
}

export async function assignUserSiteRole(params: {
  credentialId: number;
  siteId: number;
  role: 'client_admin' | 'content_editor';
}) {
  const [row] = await db
    .insert(userSiteRoles)
    .values({
      credentialId: params.credentialId,
      siteId: params.siteId,
      role: params.role,
      active: true,
    })
    .onConflictDoUpdate({
      target: [userSiteRoles.credentialId, userSiteRoles.siteId],
      set: { role: params.role, active: true },
    })
    .returning();
  return row;
}

// ============================================================================
// USERS & LOCAL CREDENTIALS (POSTGRESQL + SCRYPT)
// ============================================================================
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
  const [row] = await db
    .insert(users)
    .values({
      uid: params.uid,
      email: normalizedEmail,
      displayName: params.displayName || normalizedEmail.split('@')[0] || 'Usuário',
      role: effectiveRole,
      municipality: params.municipality || 'Site Principal',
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
}

export async function countAdminCredentials(): Promise<number> {
  const rows = await db
    .select({ id: localCredentials.id })
    .from(localCredentials)
    .where(eq(localCredentials.role, 'admin'));
  return rows.length;
}

export async function findCredentialByEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(localCredentials)
    .where(eq(localCredentials.email, normalized))
    .limit(1);
  return rows[0] ?? null;
}

export async function findCredentialById(id: number) {
  const rows = await db
    .select()
    .from(localCredentials)
    .where(eq(localCredentials.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function listSafeCredentials() {
  return db
    .select({
      id: localCredentials.id,
      email: localCredentials.email,
      displayName: localCredentials.displayName,
      role: localCredentials.role,
      adminLevel: localCredentials.adminLevel,
      defaultSiteId: localCredentials.defaultSiteId,
      municipality: localCredentials.municipality,
      active: localCredentials.active,
      lastLoginAt: localCredentials.lastLoginAt,
      createdAt: localCredentials.createdAt,
      updatedAt: localCredentials.updatedAt,
    })
    .from(localCredentials)
    .orderBy(desc(localCredentials.createdAt));
}

export async function upsertLocalCredential(params: {
  email: string;
  displayName: string;
  password: string;
  role: 'admin' | 'gestor';
  adminLevel?: AdminLevel;
  defaultSiteId?: number | null;
  municipality: string;
  createdByUserId?: number | null;
}) {
  const tenant = await ensureDefaultTenant();
  const normalizedEmail = params.email.trim().toLowerCase();
  const passwordHash = hashPassword(params.password);
  const resolvedLevel: AdminLevel =
    params.adminLevel || (params.role === 'admin' ? 'provider_admin' : 'client_admin');
  const legacyRole: 'admin' | 'gestor' = resolvedLevel === 'provider_admin' ? 'admin' : 'gestor';
  const targetSiteId = params.defaultSiteId ?? tenant.siteId;

  const [row] = await db
    .insert(localCredentials)
    .values({
      email: normalizedEmail,
      displayName: params.displayName.trim(),
      role: legacyRole,
      adminLevel: resolvedLevel,
      defaultSiteId: targetSiteId,
      municipality: params.municipality.trim() || 'Site Principal',
      passwordHash,
      active: true,
      emailVerified: true,
      passwordChangedAt: new Date(),
      createdByUserId: params.createdByUserId ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: localCredentials.email,
      set: {
        displayName: params.displayName.trim(),
        role: legacyRole,
        adminLevel: resolvedLevel,
        defaultSiteId: targetSiteId,
        municipality: params.municipality.trim() || 'Site Principal',
        passwordHash,
        active: true,
        passwordChangedAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning({
      id: localCredentials.id,
      email: localCredentials.email,
      displayName: localCredentials.displayName,
      role: localCredentials.role,
      adminLevel: localCredentials.adminLevel,
      defaultSiteId: localCredentials.defaultSiteId,
      municipality: localCredentials.municipality,
      active: localCredentials.active,
      createdAt: localCredentials.createdAt,
      updatedAt: localCredentials.updatedAt,
    });

  if (resolvedLevel !== 'provider_admin' && targetSiteId) {
    await assignUserSiteRole({
      credentialId: row.id,
      siteId: targetSiteId,
      role: resolvedLevel === 'content_editor' ? 'content_editor' : 'client_admin',
    });
  }

  return row;
}

export async function updateCredentialPassword(credentialId: number, newPassword: string) {
  const passwordHash = hashPassword(newPassword);
  const [row] = await db
    .update(localCredentials)
    .set({
      passwordHash,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(localCredentials.id, credentialId))
    .returning({ id: localCredentials.id, email: localCredentials.email });
  return row ?? null;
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
  const deleted = await db
    .delete(localCredentials)
    .where(eq(localCredentials.id, credentialId))
    .returning({ id: localCredentials.id, email: localCredentials.email });
  return deleted[0] ?? null;
}

// ============================================================================
// REVOCABLE SESSIONS & PASSWORD RESET TOKENS
// ============================================================================
export async function createDbSession(params: {
  credentialId: number | null;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor';
  adminLevel: AdminLevel;
  siteId: number;
  municipality: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const rawToken = `b1s_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const [session] = await db
    .insert(userSessions)
    .values({
      credentialId: params.credentialId,
      tokenHash,
      email: params.email.toLowerCase(),
      displayName: params.displayName,
      role: params.role,
      adminLevel: params.adminLevel,
      siteId: params.siteId,
      municipality: params.municipality || 'Site Principal',
      userAgent: (params.userAgent || '').slice(0, 240),
      ipAddress: (params.ipAddress || '').slice(0, 80),
      expiresAt,
      lastSeenAt: new Date(),
    })
    .returning();

  return { rawToken, session };
}

export async function findActiveDbSessionByRawToken(rawToken: string) {
  if (!rawToken.startsWith('b1s_')) return null;
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  const rows = await db
    .select()
    .from(userSessions)
    .where(
      and(
        eq(userSessions.tokenHash, tokenHash),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, now)
      )
    )
    .limit(1);

  const session = rows[0] ?? null;
  if (!session) return null;

  // Sliding renewal if more than 12 hours since last seen
  if (now.getTime() - new Date(session.lastSeenAt).getTime() > 12 * 60 * 60 * 1000) {
    const extendedExpiry = new Date(Date.now() + SESSION_TTL_MS);
    void db
      .update(userSessions)
      .set({ lastSeenAt: now, expiresAt: extendedExpiry })
      .where(eq(userSessions.id, session.id))
      .catch(() => {});
  }
  return session;
}

export async function revokeDbSessionById(sessionId: number, emailRestriction?: string) {
  const whereClause = emailRestriction
    ? and(eq(userSessions.id, sessionId), eq(userSessions.email, emailRestriction.toLowerCase()))
    : eq(userSessions.id, sessionId);
  const [row] = await db
    .update(userSessions)
    .set({ revokedAt: new Date() })
    .where(whereClause)
    .returning({ id: userSessions.id, email: userSessions.email });
  return row ?? null;
}

export async function revokeAllOtherSessionsForCredential(
  credentialId: number,
  keepSessionId?: number
) {
  const whereClause = keepSessionId
    ? and(
        eq(userSessions.credentialId, credentialId),
        isNull(userSessions.revokedAt),
        ne(userSessions.id, keepSessionId)
      )
    : and(eq(userSessions.credentialId, credentialId), isNull(userSessions.revokedAt));
  await db.update(userSessions).set({ revokedAt: new Date() }).where(whereClause);
}

export async function listActiveSessions(filterEmail?: string) {
  const now = new Date();
  const condition = filterEmail
    ? and(
        eq(userSessions.email, filterEmail.toLowerCase()),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, now)
      )
    : and(isNull(userSessions.revokedAt), gt(userSessions.expiresAt, now));

  return db
    .select({
      id: userSessions.id,
      email: userSessions.email,
      displayName: userSessions.displayName,
      adminLevel: userSessions.adminLevel,
      siteId: userSessions.siteId,
      userAgent: userSessions.userAgent,
      ipAddress: userSessions.ipAddress,
      expiresAt: userSessions.expiresAt,
      lastSeenAt: userSessions.lastSeenAt,
      createdAt: userSessions.createdAt,
    })
    .from(userSessions)
    .where(condition)
    .orderBy(desc(userSessions.lastSeenAt))
    .limit(50);
}

export async function createPasswordResetToken(credentialId: number, requestedIp = '') {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await db.insert(passwordResetTokens).values({
    credentialId,
    tokenHash,
    expiresAt,
    requestedIp: requestedIp.slice(0, 80),
  });

  return { rawToken, expiresAt };
}

export async function consumePasswordResetToken(rawToken: string, newPassword: string) {
  const tokenHash = hashOpaqueToken(rawToken.trim());
  const now = new Date();
  const [record] = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now)
      )
    )
    .limit(1);

  if (!record) return null;

  await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(eq(passwordResetTokens.id, record.id));

  const updated = await updateCredentialPassword(record.credentialId, newPassword);
  await revokeAllOtherSessionsForCredential(record.credentialId);
  return updated;
}

// ============================================================================
// SUBDOMAINS
// ============================================================================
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
  const tenant = await ensureDefaultTenant(baseDomain);
  const existing = await db.select({ id: portalSubdomains.id }).from(portalSubdomains).limit(1);
  if (existing.length > 0) return;

  const cleanBase =
    baseDomain.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim() || 'portal.local';
  for (const item of DEFAULT_SUBDOMAINS) {
    await db
      .insert(portalSubdomains)
      .values({
        siteId: tenant.siteId,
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
}

export async function listSubdomains(onlyActive = false) {
  if (onlyActive) {
    return db
      .select()
      .from(portalSubdomains)
      .where(eq(portalSubdomains.active, true))
      .orderBy(portalSubdomains.slug);
  }
  return db.select().from(portalSubdomains).orderBy(portalSubdomains.slug);
}

export async function findSubdomainBySlug(slug: string) {
  const rows = await db
    .select()
    .from(portalSubdomains)
    .where(eq(portalSubdomains.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertSubdomain(params: {
  siteId?: number | null;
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
  const [row] = await db
    .insert(portalSubdomains)
    .values({
      siteId: params.siteId ?? 1,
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
        siteId: params.siteId ?? 1,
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
}

export async function toggleSubdomainActive(id: number, active: boolean) {
  const [row] = await db
    .update(portalSubdomains)
    .set({ active, updatedAt: new Date() })
    .where(eq(portalSubdomains.id, id))
    .returning();
  return row ?? null;
}

export async function deleteSubdomain(id: number) {
  const [row] = await db
    .delete(portalSubdomains)
    .where(eq(portalSubdomains.id, id))
    .returning({ id: portalSubdomains.id, slug: portalSubdomains.slug });
  return row ?? null;
}

// ============================================================================
// TRANSPARENT AUDIT TRAIL (READ-ONLY FOR CLIENTS, GLOBAL FOR PROVIDER)
// ============================================================================
export async function recordAuditLog(params: {
  siteId?: number;
  clientId?: number | null;
  actorEmail: string;
  actorRole: string;
  actorType?: 'provider_technical' | 'client_admin' | 'content_editor' | 'system';
  action: string;
  resourceType?: string;
  target: string;
  reason?: string;
  details?: string;
  beforeJson?: string;
  afterJson?: string;
  sessionId?: number | null;
  source?: string;
}) {
  try {
    const inferredActorType =
      params.actorType ||
      (params.actorRole === 'admin' || params.actorRole === 'provider_admin'
        ? 'provider_technical'
        : params.actorRole === 'content_editor'
        ? 'content_editor'
        : 'client_admin');

    await db.insert(securityAuditLogs).values({
      siteId: params.siteId ?? 1,
      clientId: params.clientId ?? null,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      actorType: inferredActorType,
      action: params.action,
      resourceType: params.resourceType || 'portal',
      target: params.target,
      reason: (params.reason || '').slice(0, 240),
      details: (params.details || '').slice(0, 500),
      beforeJson: (params.beforeJson || '').slice(0, 2000),
      afterJson: (params.afterJson || '').slice(0, 2000),
      sessionId: params.sessionId ?? null,
      source: params.source || 'web',
    });
  } catch (error) {
    console.error('Database recordAuditLog failed:', error);
  }
}

export async function listRecentAuditLogs(options?: {
  limit?: number;
  siteId?: number;
  onlyProviderTechnical?: boolean;
}) {
  const limit = options?.limit ?? 40;
  const conditions = [];
  if (options?.siteId) {
    conditions.push(eq(securityAuditLogs.siteId, options.siteId));
  }
  if (options?.onlyProviderTechnical) {
    conditions.push(eq(securityAuditLogs.actorType, 'provider_technical'));
  }

  if (conditions.length === 0) {
    return db
      .select()
      .from(securityAuditLogs)
      .orderBy(desc(securityAuditLogs.createdAt))
      .limit(limit);
  }

  return db
    .select()
    .from(securityAuditLogs)
    .where(conditions.length === 1 ? conditions[0] : and(...conditions))
    .orderBy(desc(securityAuditLogs.createdAt))
    .limit(limit);
}

// ============================================================================
// SITE-SCOPED & USER-SCOPED SETTINGS, DRAFTS & REVISIONS
// ============================================================================
export async function getSiteSetting<T = unknown>(
  siteId: number,
  settingKey: string,
  ownerEmail = ''
): Promise<{ value: T; version: number; updatedBy: string; updatedAt: Date } | null> {
  try {
    const rows = await db
      .select()
      .from(siteSettings)
      .where(
        and(
          eq(siteSettings.siteId, siteId),
          eq(siteSettings.settingKey, settingKey),
          eq(siteSettings.ownerEmail, ownerEmail.toLowerCase())
        )
      )
      .limit(1);

    if (rows[0]) {
      return {
        value: JSON.parse(rows[0].valueJson) as T,
        version: rows[0].version,
        updatedBy: rows[0].updatedBy,
        updatedAt: rows[0].updatedAt,
      };
    }

    // Backwards-compatible fallback to legacy portal_settings for siteId === 1
    if (siteId === 1 && !ownerEmail) {
      const legacy = await db
        .select()
        .from(portalSettings)
        .where(eq(portalSettings.key, settingKey))
        .limit(1);
      if (legacy[0]) {
        return {
          value: JSON.parse(legacy[0].valueJson) as T,
          version: 1,
          updatedBy: legacy[0].updatedBy,
          updatedAt: legacy[0].updatedAt,
        };
      }
    }
    return null;
  } catch (error) {
    console.error(`Database getSiteSetting(${siteId}, ${settingKey}) failed:`, error);
    return null;
  }
}

export async function upsertSiteSetting(params: {
  siteId: number;
  settingKey: string;
  ownerEmail?: string;
  value: unknown;
  updatedBy: string;
  expectedVersion?: number;
}): Promise<{ version: number; conflict?: boolean }> {
  const owner = (params.ownerEmail || '').toLowerCase();
  const serialized = JSON.stringify(params.value);

  const existing = await db
    .select()
    .from(siteSettings)
    .where(
      and(
        eq(siteSettings.siteId, params.siteId),
        eq(siteSettings.settingKey, params.settingKey),
        eq(siteSettings.ownerEmail, owner)
      )
    )
    .limit(1);

  if (existing[0]) {
    if (
      typeof params.expectedVersion === 'number' &&
      params.expectedVersion > 0 &&
      existing[0].version !== params.expectedVersion
    ) {
      return { version: existing[0].version, conflict: true };
    }
    const nextVersion = existing[0].version + 1;
    await db
      .update(siteSettings)
      .set({
        valueJson: serialized,
        version: nextVersion,
        updatedBy: params.updatedBy,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, existing[0].id));

    if (params.siteId === 1 && !owner) {
      await db
        .insert(portalSettings)
        .values({
          key: params.settingKey,
          valueJson: serialized,
          updatedBy: params.updatedBy,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: portalSettings.key,
          set: { valueJson: serialized, updatedBy: params.updatedBy, updatedAt: new Date() },
        });
    }
    return { version: nextVersion };
  }

  await db.insert(siteSettings).values({
    siteId: params.siteId,
    settingKey: params.settingKey,
    ownerEmail: owner,
    valueJson: serialized,
    version: 1,
    updatedBy: params.updatedBy,
    updatedAt: new Date(),
  });

  if (params.siteId === 1 && !owner) {
    await db
      .insert(portalSettings)
      .values({
        key: params.settingKey,
        valueJson: serialized,
        updatedBy: params.updatedBy,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: portalSettings.key,
        set: { valueJson: serialized, updatedBy: params.updatedBy, updatedAt: new Date() },
      });
  }

  return { version: 1 };
}

export async function deleteSiteSetting(siteId: number, settingKey: string, ownerEmail = '') {
  await db
    .delete(siteSettings)
    .where(
      and(
        eq(siteSettings.siteId, siteId),
        eq(siteSettings.settingKey, settingKey),
        eq(siteSettings.ownerEmail, ownerEmail.toLowerCase())
      )
    );
  if (siteId === 1 && !ownerEmail) {
    await db.delete(portalSettings).where(eq(portalSettings.key, settingKey));
  }
}

export async function listUserDraftsForSite(siteId: number) {
  return db
    .select({
      ownerEmail: siteSettings.ownerEmail,
      version: siteSettings.version,
      updatedBy: siteSettings.updatedBy,
      updatedAt: siteSettings.updatedAt,
    })
    .from(siteSettings)
    .where(
      and(eq(siteSettings.siteId, siteId), eq(siteSettings.settingKey, 'visual_builder_draft'))
    )
    .orderBy(desc(siteSettings.updatedAt));
}

export async function savePortalSettingWithRevision(
  siteId: number,
  key: 'visual_builder' | 'site_appearance',
  value: unknown,
  updatedBy: string,
  summary: string
) {
  const serialized = JSON.stringify(value);
  await upsertSiteSetting({
    siteId,
    settingKey: key,
    ownerEmail: '',
    value,
    updatedBy,
  });
  await db.insert(portalSettingRevisions).values({
    siteId,
    settingKey: key,
    valueJson: serialized,
    summary: summary.trim().slice(0, 180) || 'Atualização publicada no portal',
    actorEmail: updatedBy,
  });
}

export async function listPortalSettingRevisions(siteId: number, limit = 25) {
  return db
    .select({
      id: portalSettingRevisions.id,
      siteId: portalSettingRevisions.siteId,
      settingKey: portalSettingRevisions.settingKey,
      summary: portalSettingRevisions.summary,
      actorEmail: portalSettingRevisions.actorEmail,
      createdAt: portalSettingRevisions.createdAt,
    })
    .from(portalSettingRevisions)
    .where(eq(portalSettingRevisions.siteId, siteId))
    .orderBy(desc(portalSettingRevisions.createdAt))
    .limit(limit);
}

export async function getPortalSettingRevisionById(siteId: number, id: number) {
  const rows = await db
    .select()
    .from(portalSettingRevisions)
    .where(and(eq(portalSettingRevisions.id, id), eq(portalSettingRevisions.siteId, siteId)))
    .limit(1);
  return rows[0] ?? null;
}

// ============================================================================
// MEDIA & DOCUMENT LIBRARY (POSTGRESQL METADATA + SOFT DELETE / RESTORE)
// ============================================================================
export async function recordMediaFile(params: {
  siteId: number;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'document';
  url: string;
  uploadedBy: string;
}) {
  const [row] = await db
    .insert(mediaFiles)
    .values({
      siteId: params.siteId,
      filename: params.filename,
      originalName: params.originalName.slice(0, 180),
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      kind: params.kind,
      url: params.url,
      uploadedBy: params.uploadedBy,
    })
    .returning();
  return row;
}

export async function listMediaFiles(siteId: number, includeDeleted = false) {
  if (includeDeleted) {
    return db
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.siteId, siteId))
      .orderBy(desc(mediaFiles.createdAt))
      .limit(200);
  }
  return db
    .select()
    .from(mediaFiles)
    .where(and(eq(mediaFiles.siteId, siteId), isNull(mediaFiles.deletedAt)))
    .orderBy(desc(mediaFiles.createdAt))
    .limit(200);
}

export async function softDeleteMediaFile(siteId: number, id: number) {
  const [row] = await db
    .update(mediaFiles)
    .set({ deletedAt: new Date() })
    .where(and(eq(mediaFiles.id, id), eq(mediaFiles.siteId, siteId)))
    .returning();
  return row ?? null;
}

export async function restoreMediaFile(siteId: number, id: number) {
  const [row] = await db
    .update(mediaFiles)
    .set({ deletedAt: null })
    .where(and(eq(mediaFiles.id, id), eq(mediaFiles.siteId, siteId)))
    .returning();
  return row ?? null;
}

// ============================================================================
// ENGAGEMENT METRICS (POSTGRESQL)
// ============================================================================
export async function recordEngagementEventPg(params: {
  siteId?: number;
  eventType: 'article_view' | 'social_share' | 'search_query' | 'proposal_view' | 'document_view';
  targetId: string;
  channel?: string;
  municipality?: string;
}) {
  try {
    await db.insert(portalEngagementEvents).values({
      siteId: params.siteId ?? 1,
      eventType: params.eventType,
      targetId: params.targetId.slice(0, 120),
      channel: (params.channel || '').slice(0, 60),
      municipality: (params.municipality || '').slice(0, 80),
    });
  } catch (error) {
    console.error('Database recordEngagementEventPg failed:', error);
  }
}

export async function getEngagementMetricsPg(siteId: number) {
  const rows = await db
    .select()
    .from(portalEngagementEvents)
    .where(eq(portalEngagementEvents.siteId, siteId))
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
    totalEvents: rows.length,
    recentEvents: rows.slice(0, 15).map((r) => ({
      id: r.id,
      eventType: r.eventType,
      targetId: r.targetId,
      channel: r.channel || '',
      municipality: r.municipality || '',
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
