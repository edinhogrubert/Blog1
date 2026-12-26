import {
  Check,
  Copy,
  Globe,
  KeyRound,
  Plus,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { auth } from '../lib/firebase';

interface SafeCredential {
  id: number;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor';
  municipality: string;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface SubdomainRecord {
  id: number;
  slug: string;
  hostname: string;
  title: string;
  description: string;
  targetType: 'portal_page' | 'proxy_service' | 'redirect';
  targetValue: string;
  themeAccent: 'sky' | 'agro';
  active: boolean;
}

interface AuditLogRecord {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

interface AdminInfrastructureTabProps {
  municipalities?: string[];
  localToken: string | null;
  onFeedback: (msg: string) => void;
}

export function AdminInfrastructureTab({
  localToken,
  onFeedback,
}: AdminInfrastructureTabProps) {
  const [credentials, setCredentials] = useState<SafeCredential[]>([]);
  const [subdomains, setSubdomains] = useState<SubdomainRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [baseDomain, setBaseDomain] = useState('walterheck.duckdns.org');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // New credential form
  const [credEmail, setCredEmail] = useState('');
  const [credName, setCredName] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credRole, setCredRole] = useState<'admin' | 'gestor'>('gestor');
  const [credAllSubdomains, setCredAllSubdomains] = useState(false);
  const [credSelectedScopes, setCredSelectedScopes] = useState<string[]>(['Site Principal']);
  const [savingCred, setSavingCred] = useState(false);

  // New subdomain form
  const [subSlug, setSubSlug] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subTargetType, setSubTargetType] = useState<'portal_page' | 'proxy_service' | 'redirect'>(
    'portal_page'
  );
  const [subTargetValue, setSubTargetValue] = useState('jornal');
  const [subAccent, setSubAccent] = useState<'sky' | 'agro'>('sky');
  const [savingSub, setSavingSub] = useState(false);

  const getAuthHeader = useCallback(async (): Promise<string> => {
    if (localToken) return `Bearer ${localToken}`;
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Sessão expirada.');
    const token = await currentUser.getIdToken();
    return `Bearer ${token}`;
  }, [localToken]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const authHeader = await getAuthHeader();
      const headers = { Authorization: authHeader };
      const [credRes, subRes, auditRes] = await Promise.all([
        fetch('/api/admin/credentials', { headers }),
        fetch('/api/admin/subdomains', { headers }),
        fetch('/api/admin/audit', { headers }),
      ]);

      if (credRes.ok) {
        const d = (await credRes.json()) as { credentials: SafeCredential[] };
        setCredentials(d.credentials || []);
      }
      if (subRes.ok) {
        const d = (await subRes.json()) as {
          baseDomain: string;
          subdomains: SubdomainRecord[];
        };
        if (d.baseDomain) setBaseDomain(d.baseDomain);
        setSubdomains(d.subdomains || []);
      }
      if (auditRes.ok) {
        const d = (await auditRes.json()) as { logs: AuditLogRecord[] };
        setAuditLogs(d.logs || []);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar credenciais e subdomínios.'
      );
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleCredentialScope = (scopeValue: string) => {
    setCredAllSubdomains(false);
    setCredSelectedScopes((prev) => {
      const exists = prev.includes(scopeValue);
      if (exists) {
        const next = prev.filter((item) => item !== scopeValue);
        return next.length > 0 ? next : ['Site Principal'];
      }
      return [...prev, scopeValue];
    });
  };

  const handleSaveCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCred(true);
    setErrorMsg('');
    try {
      const scopePayload = credAllSubdomains
        ? 'Site Principal + Todos os Subdomínios'
        : credSelectedScopes.length > 0
        ? credSelectedScopes.join(', ')
        : 'Site Principal';

      const authHeader = await getAuthHeader();
      const res = await fetch('/api/admin/credentials', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: credEmail,
          displayName: credName,
          password: credPassword,
          role: credRole,
          municipality: scopePayload,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar credencial.');

      setCredEmail('');
      setCredName('');
      setCredPassword('');
      setCredAllSubdomains(false);
      setCredSelectedScopes(['Site Principal']);
      onFeedback('Conta e senha protegida (scrypt) salvas no PostgreSQL.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao salvar conta.');
    } finally {
      setSavingCred(false);
    }
  };

  const handleDeleteCredential = async (id: number) => {
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch(`/api/admin/credentials/${id}`, {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || 'Erro ao remover conta.');
      }
      onFeedback('Credencial removida do PostgreSQL.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover credencial.');
    }
  };

  const handleSaveSubdomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSub(true);
    setErrorMsg('');
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch('/api/admin/subdomains', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          slug: subSlug,
          title: subTitle,
          description: subDesc,
          targetType: subTargetType,
          targetValue: subTargetValue,
          themeAccent: subAccent,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar subdomínio.');

      setSubSlug('');
      setSubTitle('');
      setSubDesc('');
      onFeedback('Subdomínio de blog/site registrado no PostgreSQL.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao cadastrar subdomínio.');
    } finally {
      setSavingSub(false);
    }
  };

  const handleToggleSubdomain = async (sub: SubdomainRecord) => {
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch(`/api/admin/subdomains/${sub.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ active: !sub.active }),
      });
      if (!res.ok) throw new Error('Falha ao atualizar status.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar subdomínio.');
    }
  };

  const handleDeleteSubdomain = async (id: number) => {
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch(`/api/admin/subdomains/${id}`, {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      });
      if (!res.ok) throw new Error('Falha ao excluir subdomínio.');
      onFeedback('Subdomínio removido.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover subdomínio.');
    }
  };

  const copyCommand = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedCmd(key);
    setTimeout(() => setCopiedCmd(null), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-display font-semibold text-[#10241D]">
          Senhas Protegidas, Subdomínios de Blogs &amp; Deploy de Produção
        </h3>
        <p className="text-xs text-[#436157] mt-1">
          Gerencie contas com senha criptografada (scrypt no PostgreSQL), organize subdomínios para
          blogs ou novos sites na mesma VM e utilize os scripts automatizados com Docker, PostgreSQL
          16 e Caddy HTTPS.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#9A3412] px-4 py-2.5 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* 1. Local Password Credentials Manager */}
      <div className="bg-white border border-[#CBE2DE] p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#CBE2DE] pb-3">
          <KeyRound className="w-4 h-4 text-[#0284C7]" />
          <div>
            <h4 className="text-sm font-display font-semibold text-[#10241D]">
              Cofre de Contas &amp; Senhas (PostgreSQL + scrypt)
            </h4>
            <p className="text-[11px] text-[#436157]">
              Defina contas de acesso ao portal principal ou a subdomínios de blogs. Senhas recebem
              salt aleatório único e hash criptográfico scrypt.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveCredential} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              minLength={2}
              placeholder="Nome do usuário / autor"
              value={credName}
              onChange={(e) => setCredName(e.target.value)}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              placeholder="E-mail de acesso"
              value={credEmail}
              onChange={(e) => setCredEmail(e.target.value)}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Senha forte (mín. 8 caracteres)"
              value={credPassword}
              onChange={(e) => setCredPassword(e.target.value)}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
            />
            <select
              aria-label="Perfil de permissão"
              value={credRole}
              onChange={(e) => setCredRole(e.target.value as 'admin' | 'gestor')}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
            >
              <option value="gestor">Perfil: Editor / Gestor do Blog</option>
              <option value="admin">Perfil: Administrador Principal</option>
            </select>
          </div>

          <div className="bg-[#F7FBF9] border border-[#CBE2DE] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#10241D]">
                Escopo de Acesso (marque o site principal, um ou vários subdomínios de blogs):
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0284C7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={credAllSubdomains}
                  onChange={(e) => setCredAllSubdomains(e.target.checked)}
                  className="accent-[#0284C7]"
                />
                Acesso global (Site Principal + Todos os Subdomínios)
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <label
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer ${
                  credAllSubdomains || credSelectedScopes.includes('Site Principal')
                    ? 'bg-[#F0FDF4] border-[#15803D] text-[#14532D] font-semibold'
                    : 'bg-white border-[#CBE2DE] text-[#436157]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={credAllSubdomains || credSelectedScopes.includes('Site Principal')}
                  onChange={() => toggleCredentialScope('Site Principal')}
                  className="accent-[#15803D]"
                />
                Site Principal ({baseDomain})
              </label>

              {subdomains.map((sub) => {
                const checked = credAllSubdomains || credSelectedScopes.includes(sub.hostname);
                return (
                  <label
                    key={sub.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer font-mono-tabular ${
                      checked
                        ? 'bg-[#F0F9FF] border-[#0284C7] text-[#0C4A6E] font-semibold'
                        : 'bg-white border-[#CBE2DE] text-[#436157]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCredentialScope(sub.hostname)}
                      className="accent-[#0284C7]"
                    />
                    {sub.hostname}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingCred}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingCred ? 'Salvando...' : 'Criar / Atualizar Senha'}
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#CBE2DE] border border-[#CBE2DE]">
          {loading ? (
            <p className="p-3 text-xs text-[#436157]">Carregando contas...</p>
          ) : credentials.length === 0 ? (
            <p className="p-3 text-xs text-[#436157]">
              Nenhuma conta local cadastrada ainda. Use o formulário acima para criar a primeira senha.
            </p>
          ) : (
            credentials.map((cred) => {
              const scopeItems = cred.municipality
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              return (
                <div
                  key={cred.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#10241D]">
                      {cred.displayName}{' '}
                      <span className="font-normal text-[#436157]">({cred.email})</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#436157]">
                      <span>
                        Perfil: <strong className="uppercase">{cred.role}</strong>
                      </span>
                      <span>·</span>
                      {scopeItems.map((sc) => (
                        <span
                          key={sc}
                          className="px-1.5 py-0.5 bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] font-mono-tabular text-[10px]"
                        >
                          {sc}
                        </span>
                      ))}
                      <span>
                        {cred.lastLoginAt
                          ? `· Último acesso: ${new Date(cred.lastLoginAt).toLocaleString('pt-BR')}`
                          : '· Nunca acessou'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCredential(cred.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#FECACA] text-[#9A3412] hover:bg-[#FEF2F2] text-[11px] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Revogar
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 2. Multi-Subdomain Registry & Expansion for Blogs/Sites */}
      <div className="bg-white border border-[#CBE2DE] p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[#CBE2DE] pb-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#0284C7]" />
            <div>
              <h4 className="text-sm font-display font-semibold text-[#10241D]">
                Subdomínios de Blogs &amp; Novos Sites
              </h4>
              <p className="text-[11px] text-[#436157]">
                Domínio base: <strong className="font-mono-tabular">{baseDomain}</strong> — cadastre
                subdomínios para blogs temáticos ou outros apps hospedados na mesma VM.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveSubdomain} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Subdomínio do blog (ex.: blog, noticias, muse)"
            value={subSlug}
            onChange={(e) => setSubSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs font-mono-tabular"
          />
          <input
            type="text"
            required
            placeholder="Título do blog ou site"
            value={subTitle}
            onChange={(e) => setSubTitle(e.target.value)}
            className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
          />
          <select
            value={subTargetType}
            onChange={(e) => {
              const next = e.target.value as 'portal_page' | 'proxy_service' | 'redirect';
              setSubTargetType(next);
              setSubTargetValue(
                next === 'portal_page'
                  ? 'jornal'
                  : next === 'proxy_service'
                  ? 'http://127.0.0.1:4001'
                  : 'https://'
              );
            }}
            className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
          >
            <option value="portal_page">Seção / Blog interno do portal</option>
            <option value="proxy_service">Outro blog / app na VM (Caddy Proxy)</option>
            <option value="redirect">Redirecionamento externo (HTTPS)</option>
          </select>

          {subTargetType === 'portal_page' ? (
            <select
              value={subTargetValue}
              onChange={(e) => setSubTargetValue(e.target.value)}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
            >
              <option value="jornal">Blog / Jornal &amp; Mídia</option>
              <option value="inicio">Capa Principal</option>
              <option value="palestras">Palestras &amp; Livro</option>
              <option value="obras">Mapa de Obras</option>
              <option value="sobre">Sobre &amp; Acervo</option>
              <option value="participar">Participação &amp; Protocolo</option>
            </select>
          ) : (
            <input
              type="text"
              required
              placeholder={
                subTargetType === 'proxy_service'
                  ? 'Ex.: http://127.0.0.1:4001'
                  : 'Ex.: https://outro-blog.com.br'
              }
              value={subTargetValue}
              onChange={(e) => setSubTargetValue(e.target.value)}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs font-mono-tabular"
            />
          )}

          <input
            type="text"
            placeholder="Descrição curta do blog"
            value={subDesc}
            onChange={(e) => setSubDesc(e.target.value)}
            className="bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
          />

          <div className="flex gap-2">
            <select
              value={subAccent}
              onChange={(e) => setSubAccent(e.target.value as 'sky' | 'agro')}
              className="bg-[#F7FBF9] border border-[#CBE2DE] px-2.5 py-2 text-xs w-28"
            >
              <option value="sky">Azul Céu</option>
              <option value="agro">Verde Agro</option>
            </select>
            <button
              type="submit"
              disabled={savingSub}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingSub ? 'Salvando...' : 'Registrar'}
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#CBE2DE] border border-[#CBE2DE]">
          {subdomains.map((sub) => (
            <div
              key={sub.id}
              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#10241D] font-mono-tabular">
                  {sub.hostname}{' '}
                  <span className="font-sans font-normal text-[#436157]">— {sub.title}</span>
                </p>
                <p className="text-[11px] text-[#436157]">
                  Tipo: <strong>{sub.targetType}</strong> · Destino:{' '}
                  <span className="font-mono-tabular">{sub.targetValue}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleSubdomain(sub)}
                  className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                    sub.active
                      ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                      : 'bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]'
                  }`}
                >
                  {sub.active ? 'Ativo' : 'Pausado'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSubdomain(sub.id)}
                  className="p-1.5 border border-[#FECACA] text-[#9A3412] hover:bg-[#FEF2F2] cursor-pointer"
                  aria-label={`Remover ${sub.slug}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. One-Command VPS Deploy & Subdomain Expansion Guide */}
      <div className="bg-[#0F172A] text-[#E2E8F0] border border-[#0284C7] p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#38BDF8]" />
            <h4 className="text-sm font-display font-semibold text-white">
              Deploy Automatizado em VPS — walterheck.duckdns.org (146.181.63.191)
            </h4>
          </div>
          <span className="text-[11px] font-mono-tabular text-[#7DD3FC]">
            Ubuntu 24.04 · Docker · PostgreSQL 16 · Caddy HTTPS
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#1E293B] border border-[#334155] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#7DD3FC] inline-flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                1. Instalar / Atualizar Portal Completo
              </span>
              <button
                type="button"
                onClick={() => copyCommand('deploy', 'sudo bash deploy.sh')}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0284C7] text-white text-[11px] cursor-pointer"
              >
                {copiedCmd === 'deploy' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCmd === 'deploy' ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="font-mono-tabular text-[11px] text-[#A7F3D0] overflow-x-auto">
              sudo bash deploy.sh
            </pre>
            <p className="text-[11px] text-[#94A3B8]">
              Já vem pré-configurado para walterheck.duckdns.org (146.181.63.191) com Swap 2 GB,
              Docker, PostgreSQL 16, Drizzle, firewall UFW, HTTPS Caddy automático e backup 03:00.
            </p>
          </div>

          <div className="bg-[#1E293B] border border-[#334155] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#7DD3FC] inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                2. Adicionar Outro Blog / Site em Subdomínio
              </span>
              <button
                type="button"
                onClick={() =>
                  copyCommand(
                    'sub',
                    'sudo bash add-subdomain.sh blog.walterheck.duckdns.org 127.0.0.1:4001'
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0284C7] text-white text-[11px] cursor-pointer"
              >
                {copiedCmd === 'sub' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCmd === 'sub' ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="font-mono-tabular text-[11px] text-[#A7F3D0] overflow-x-auto">
              sudo bash add-subdomain.sh blog.walterheck.duckdns.org 127.0.0.1:4001
            </pre>
            <p className="text-[11px] text-[#94A3B8]">
              No DuckDNS, qualquer *.walterheck.duckdns.org já aponta para 146.181.63.191. O script
              cria o arquivo em /etc/caddy/sites.d/ e ativa SSL sem derrubar o portal principal.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Recent Audit Trail */}
      {auditLogs.length > 0 && (
        <div className="bg-white border border-[#CBE2DE] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#10241D]">
            <ShieldCheck className="w-4 h-4 text-[#15803D]" />
            Registros Recentes de Segurança (PostgreSQL)
          </div>
          <div className="max-h-44 overflow-y-auto divide-y divide-[#E2ECE9] text-[11px]">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-1.5 flex flex-wrap justify-between gap-2">
                <span className="text-[#10241D]">
                  <strong>{log.action}</strong> · {log.target}{' '}
                  <span className="text-[#436157]">({log.details})</span>
                </span>
                <span className="font-mono-tabular text-[#436157]">
                  {log.actorEmail} · {new Date(log.createdAt).toLocaleString('pt-BR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
