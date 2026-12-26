import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  ensureDefaultTenant,
  findActiveDbSessionByRawToken,
  getAllowedSiteIdsForCredential,
  getOrCreateUser,
  normalizeAdminLevel,
} from '../db/repository.ts';
import type { AdminLevel } from '../types/portal.ts';

// Legacy HMAC signing key fallback for stateless API tokens when needed
const LOCAL_TOKEN_SECRET =
  process.env['AUTH_SECRET']?.trim() || crypto.randomBytes(32).toString('hex');
const LOCAL_TOKEN_TTL_SECONDS = 12 * 60 * 60; // 12 hours
export const SESSION_COOKIE_NAME = 'blog1_session';

export interface AuthenticatedActor {
  uid: string;
  dbUserId: number;
  credentialId: number | null;
  sessionId: number | null;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor' | 'cidadao';
  adminLevel: AdminLevel;
  siteId: number; // Currently scoped siteId for this request
  allowedSiteIds: number[];
  municipality: string;
  authViaCookie: boolean;
  supportReason?: string;
}

export interface AuthRequest extends Request {
  actor?: AuthenticatedActor;
}

interface LegacyTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin' | 'gestor';
  mun: string;
  exp: number;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '')
      .toLowerCase()
      .includes('https');
  const maxAge = 7 * 24 * 60 * 60; // 7 days
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) {
    // Iframe-compatible & production HTTPS safe cookie
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '')
      .toLowerCase()
      .includes('https');
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyLegacyHmacToken(token: string): LegacyTokenPayload | null {
  if (!token.startsWith('pgs.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', LOCAL_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as LegacyTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function issueLegacyToken(params: {
  credentialId: number;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor';
  municipality: string;
}): string {
  const payload: LegacyTokenPayload = {
    sub: `local:${params.credentialId}`,
    email: params.email.toLowerCase(),
    name: params.displayName,
    role: params.role,
    mun: params.municipality,
    exp: Math.floor(Date.now() / 1000) + LOCAL_TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', LOCAL_TOKEN_SECRET).update(encoded).digest('base64url');
  return `pgs.${encoded}.${sig}`;
}

function isCsrfOriginValid(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with']) return true;

  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients or same-origin requests without Origin
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export async function resolveActorFromRequest(req: Request): Promise<AuthenticatedActor | null> {
  const authHeader = req.headers.authorization;
  let rawToken = '';
  let authViaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      rawToken = cookies[SESSION_COOKIE_NAME];
      authViaCookie = true;
    }
  }

  if (!rawToken) return null;

  const tenant = await ensureDefaultTenant();

  // Path A: Revocable PostgreSQL DB session token (b1s_...)
  if (rawToken.startsWith('b1s_')) {
    const session = await findActiveDbSessionByRawToken(rawToken);
    if (!session) return null;

    const adminLevel = normalizeAdminLevel(session.role, session.adminLevel);
    const legacyRole: 'admin' | 'gestor' = adminLevel === 'provider_admin' ? 'admin' : 'gestor';
    const dbUser = await getOrCreateUser({
      uid: session.credentialId ? `local:${session.credentialId}` : `local:env:${session.email}`,
      email: session.email,
      displayName: session.displayName,
      role: legacyRole,
      municipality: session.municipality,
    });

    const allowedSiteIds = session.credentialId
      ? await getAllowedSiteIdsForCredential(session.credentialId)
      : [tenant.siteId];

    // Enforce siteId isolation: requested siteId header/query must be in allowedSiteIds (or provider_admin)
    const requestedSiteIdRaw =
      req.headers['x-site-id'] || (typeof req.query['siteId'] === 'string' ? req.query['siteId'] : '');
    const parsedRequestedSiteId = Number(requestedSiteIdRaw);
    let effectiveSiteId = session.siteId || allowedSiteIds[0] || tenant.siteId;

    if (Number.isInteger(parsedRequestedSiteId) && parsedRequestedSiteId > 0) {
      if (adminLevel === 'provider_admin' || allowedSiteIds.includes(parsedRequestedSiteId)) {
        effectiveSiteId = parsedRequestedSiteId;
      } else {
        // Signal explicit forbidden tenant mismatch later if caller requested unauthorized site
        effectiveSiteId = -1;
      }
    }

    const supportReasonHeader = req.headers['x-support-reason'];
    const supportReason =
      typeof supportReasonHeader === 'string' ? supportReasonHeader.trim().slice(0, 200) : '';

    return {
      uid: dbUser.uid,
      dbUserId: dbUser.id,
      credentialId: session.credentialId,
      sessionId: session.id,
      email: session.email,
      displayName: session.displayName,
      role: legacyRole,
      adminLevel,
      siteId: effectiveSiteId,
      allowedSiteIds: allowedSiteIds.length > 0 ? allowedSiteIds : [tenant.siteId],
      municipality: session.municipality,
      authViaCookie,
      supportReason,
    };
  }

  // Path B: Legacy stateless HMAC token (pgs. ...) for smooth transition
  const legacy = verifyLegacyHmacToken(rawToken);
  if (!legacy) return null;

  const adminLevel: AdminLevel = legacy.role === 'admin' ? 'provider_admin' : 'client_admin';
  const dbUser = await getOrCreateUser({
    uid: legacy.sub,
    email: legacy.email,
    displayName: legacy.name,
    role: legacy.role,
    municipality: legacy.mun,
  });

  return {
    uid: dbUser.uid,
    dbUserId: dbUser.id,
    credentialId: null,
    sessionId: null,
    email: dbUser.email,
    displayName: dbUser.displayName,
    role: legacy.role,
    adminLevel,
    siteId: tenant.siteId,
    allowedSiteIds: [tenant.siteId],
    municipality: dbUser.municipality,
    authViaCookie: false,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actor = await resolveActorFromRequest(req);
    if (!actor) {
      res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
      return;
    }

    if (actor.authViaCookie && !isCsrfOriginValid(req)) {
      res.status(403).json({ error: 'Origem da requisição não autorizada.' });
      return;
    }

    if (actor.siteId === -1) {
      res.status(403).json({ error: 'Você não tem permissão para acessar os dados deste site.' });
      return;
    }

    req.actor = actor;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(500).json({ error: 'Erro interno ao validar sua sessão.' });
  }
};

export const requireStaff = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (
    !req.actor ||
    (req.actor.adminLevel !== 'provider_admin' &&
      req.actor.adminLevel !== 'client_admin' &&
      req.actor.adminLevel !== 'content_editor')
  ) {
    res.status(403).json({ error: 'Acesso restrito a responsáveis pelo site.' });
    return;
  }
  next();
};

export const requireClientAdminOrProvider = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (
    !req.actor ||
    (req.actor.adminLevel !== 'provider_admin' && req.actor.adminLevel !== 'client_admin')
  ) {
    res.status(403).json({ error: 'Ação permitida apenas ao administrador do site ou provedor.' });
    return;
  }
  next();
};

export const requireProviderAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.actor || req.actor.adminLevel !== 'provider_admin') {
    res.status(403).json({ error: 'Ação permitida apenas ao painel técnico do provedor.' });
    return;
  }
  next();
};

// Backwards-compatible alias
export const requireAdmin = requireProviderAdmin;
