import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { BOOTSTRAP_ADMIN_EMAIL, getOrCreateUser } from '../db/repository.ts';

// Session signing key for local PostgreSQL manager logins: uses process.env.AUTH_SECRET or random in-memory key
const LOCAL_TOKEN_SECRET = process.env['AUTH_SECRET']?.trim() || crypto.randomBytes(32).toString('hex');
const LOCAL_TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export interface AuthenticatedActor {
  uid: string;
  dbUserId: number;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor' | 'cidadao';
  municipality: string;
  provider: 'firebase' | 'local';
}

export interface AuthRequest extends Request {
  actor?: AuthenticatedActor;
}

interface LocalTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin' | 'gestor';
  mun: string;
  exp: number;
}

export function issueLocalSessionToken(params: {
  credentialId: number;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor';
  municipality: string;
}): string {
  const payload: LocalTokenPayload = {
    sub: `local:${params.credentialId}`,
    email: params.email.toLowerCase(),
    name: params.displayName,
    role: params.role,
    mun: params.municipality,
    exp: Math.floor(Date.now() / 1000) + LOCAL_TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', LOCAL_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `pgs.${encoded}.${sig}`;
}

function verifyLocalSessionToken(token: string): LocalTokenPayload | null {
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
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as LocalTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token de acesso vazio.' });
    return;
  }

  // Path A: Local PostgreSQL manager token (issued after scrypt password verification)
  if (token.startsWith('pgs.')) {
    const localPayload = verifyLocalSessionToken(token);
    if (!localPayload) {
      res.status(401).json({ error: 'Sessão local inválida ou expirada.' });
      return;
    }
    try {
      const dbUser = await getOrCreateUser({
        uid: localPayload.sub,
        email: localPayload.email,
        displayName: localPayload.name,
        role: localPayload.role,
        municipality: localPayload.mun,
      });
      req.actor = {
        uid: dbUser.uid,
        dbUserId: dbUser.id,
        email: dbUser.email,
        displayName: dbUser.displayName,
        role: localPayload.role,
        municipality: dbUser.municipality,
        provider: 'local',
      };
      next();
      return;
    } catch (error) {
      console.error('Local auth user sync error:', error);
      res.status(500).json({ error: 'Erro interno ao validar sessão.' });
      return;
    }
  }

  // Path B: Firebase Auth ID token verified cryptographically via Firebase Admin SDK
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Conta com e-mail verificado obrigatória.' });
      return;
    }

    const isBootstrapAdmin = decoded.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    const dbUser = await getOrCreateUser({
      uid: decoded.uid,
      email: decoded.email,
      displayName: decoded.name || decoded.email.split('@')[0],
      role: isBootstrapAdmin ? 'admin' : 'cidadao',
    });

    const resolvedRole: 'admin' | 'gestor' | 'cidadao' = isBootstrapAdmin
      ? 'admin'
      : dbUser.role === 'admin' || dbUser.role === 'gestor'
      ? dbUser.role
      : 'cidadao';

    req.actor = {
      uid: decoded.uid,
      dbUserId: dbUser.id,
      email: dbUser.email,
      displayName: dbUser.displayName,
      role: resolvedRole,
      municipality: dbUser.municipality,
      provider: 'firebase',
    };
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
};

export const requireStaff = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.actor || (req.actor.role !== 'admin' && req.actor.role !== 'gestor')) {
    res.status(403).json({ error: 'Acesso restrito a administradores e gestores.' });
    return;
  }
  next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.actor || req.actor.role !== 'admin') {
    res.status(403).json({ error: 'Ação permitida apenas ao administrador principal.' });
    return;
  }
  next();
};
