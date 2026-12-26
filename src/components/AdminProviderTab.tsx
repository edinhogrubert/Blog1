import {
  Building,
  Check,
  Copy,
  Globe,
  KeyRound,
  Link2,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { buildApiHeaders } from '../services/portalService';
import type {
  AdminLevel,
  AuditLogRecord,
  ClientRecord,
  SessionRecord,
  SiteRecord,
} from '../types/portal';

interface SafeCredentialItem {
  id: number;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor';
  adminLevel: AdminLevel;
  defaultSiteId: number;
  municipality: string;
  active: boolean;
  lastLoginAt: string | null;
}

interface SubdomainItem {
  id: number;
  siteId: number;
  slug: string;
  hostname: string;
  title: string;
  description: string;
  targetType: 'portal_page' | 'proxy_service' | 'redirect';
  targetValue: string;
  themeAccent: 'sky' | 'agro';
  active: boolean;
}

interface AdminProviderTabProps {
  activeSiteId: number;
  activeSupportReason: string;
  onSwitchSite: (siteId: number, siteTitle: string, reason: string) => void;
  onFeedback: (msg: string) => void;
}

const ADMIN_LEVEL_LABELS: Record<AdminLevel, string> = {
  provider_admin: 'Admin Técnico (Provedor)',
  client_admin: 'Dono do Site (Cliente)',
  content_editor: 'Editor de Conteúdo',
};

export function AdminProviderTab({
  activeSiteId,
  activeSupportReason,
  onSwitchSite,
  onFeedback,
}: AdminProviderTabProps) {
  const [section, setSection] = useState<'sites' | 'accounts' | 'sessions' | 'subdomains' | 'audit'>(
    'sites'
  );
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [credentials, setCredentials] = useState<SafeCredentialItem[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [subdomains, setSubdomains] = useState<SubdomainItem[]>([]);
  const [baseDomain, setBaseDomain] = useState('walterheck.duckdns.org');
  const [globalLogs, setGlobalLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Support access switcher
  const [supportReasonInput, setSupportReasonInput] = useState(
    activeSupportReason || 'Manutenção preventiva / apoio solicitado pelo cliente'
  );

  // Create Client form
  const [clientName, setClientName] = useState('');
  const [clientSlug, setClientSlug] = useState('');
  const [clientContact, setClientContact] = useState('');

  // Create Site form
  const [newSiteClientId, setNewSiteClientId] = useState<number>(1);
  const [newSiteTitle, setNewSiteTitle] = useState('');
  const [newSiteSlug, setNewSiteSlug] = useState('');
  const [newSiteDomain, setNewSiteDomain] = useState('');

  // Create/Update Account form
  const [accEmail, setAccEmail] = useState('');
  const [accName, setAccName] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [accLevel, setAccLevel] = useState<AdminLevel>('client_admin');
  const [accSiteId, setAccSiteId] = useState<number>(1);
  const [generatedResetLink, setGeneratedResetLink] = useState<{
    email: string;
    url: string;
  } | null>(null);
  const [copiedReset, setCopiedReset] = useState(false);

  // Create Subdomain form
  const [subSlug, setSubSlug] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [subTargetType, setSubTargetType] = useState<'portal_page' | 'proxy_service' | 'redirect'>(
    'portal_page'
  );
  const [subTargetValue, setSubTargetValue] = useState('inicio');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = buildApiHeaders();
      const [clientsRes, credsRes, sessRes, subRes, auditRes] = await Promise.all([
        fetch('/api/provider/clients', { credentials: 'include', headers }),
        fetch('/api/admin/credentials', { credentials: 'include', headers }),
        fetch('/api/auth/sessions?all=true', { credentials: 'include', headers }),
        fetch('/api/admin/subdomains', { credentials: 'include', headers }),
        fetch('/api/admin/audit', { credentials: 'include', headers }),
      ]);

      if (clientsRes.ok) {
        const d = (await clientsRes.json()) as { clients?: ClientRecord[]; sites?: SiteRecord[] };
        setClients(d.clients || []);
        setSites(d.sites || []);
        if (d.clients?.[0]) setNewSiteClientId(d.clients[0].id);
        if (d.sites?.[0]) setAccSiteId(d.sites[0].id);
      }
      if (credsRes.ok) {
        const d = (await credsRes.json()) as { credentials?: SafeCredentialItem[] };
        setCredentials(d.credentials || []);
      }
      if (sessRes.ok) {
        const d = (await sessRes.json()) as { sessions?: SessionRecord[] };
        setSessions(d.sessions || []);
      }
      if (subRes.ok) {
        const d = (await subRes.json()) as { baseDomain?: string; subdomains?: SubdomainItem[] };
        if (d.baseDomain) setBaseDomain(d.baseDomain);
        setSubdomains(d.subdomains || []);
      }
      if (auditRes.ok) {
        const d = (await auditRes.json()) as { logs?: AuditLogRecord[] };
        setGlobalLogs(d.logs || []);
      }
    } catch {
      onFeedback('Não foi possível carregar os dados técnicos do provedor.');
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleEnterClientSite = async (site: SiteRecord) => {
    const reason = supportReasonInput.trim();
    if (reason.length < 4) {
      onFeedback('Informe o motivo do acesso de suporte (mínimo 4 caracteres).');
      return;
    }
    try {
      const res = await fetch('/api/provider/support-access', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ siteId: site.id, reason }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao registrar acesso de suporte.');
      onSwitchSite(site.id, site.title, reason);
      onFeedback(`Contexto alterado para "${site.title}" (registrado no histórico do cliente).`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao trocar de site.');
    }
  };

  const handleCreateClient = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/provider/clients', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: clientName.trim(),
          slug: clientSlug.trim(),
          contactEmail: clientContact.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao criar cliente.');
      setClientName('');
      setClientSlug('');
      setClientContact('');
      await loadAll();
      onFeedback('Novo cliente cadastrado no PostgreSQL!');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao criar cliente.');
    }
  };

  const handleCreateSite = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/provider/sites', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          clientId: newSiteClientId,
          title: newSiteTitle.trim(),
          slug: newSiteSlug.trim(),
          primaryDomain: newSiteDomain.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao criar site.');
      setNewSiteTitle('');
      setNewSiteSlug('');
      setNewSiteDomain('');
      await loadAll();
      onFeedback('Novo site criado e isolado por siteId!');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao criar site.');
    }
  };

  const handleCreateCredential = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const siteObj = sites.find((s) => s.id === accSiteId);
      const res = await fetch('/api/admin/credentials', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: accEmail.trim(),
          displayName: accName.trim(),
          password: accPassword,
          adminLevel: accLevel,
          siteId: accSiteId,
          municipality:
            accLevel === 'provider_admin'
              ? 'Site Principal + Todos os Subdomínios'
              : siteObj?.title || 'Site Principal',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar conta.');
      setAccEmail('');
      setAccName('');
      setAccPassword('');
      await loadAll();
      onFeedback('Conta de acesso salva com senha criptografada!');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao salvar conta.');
    }
  };

  const handleGenerateResetLink = async (cred: SafeCredentialItem) => {
    try {
      const res = await fetch(`/api/provider/credentials/${cred.id}/reset-link`, {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        resetUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.resetUrl) {
        throw new Error(data.error || 'Não foi possível gerar o link.');
      }
      setGeneratedResetLink({ email: cred.email, url: data.resetUrl });
      onFeedback(`Link de uso único (30 min) gerado para ${cred.email}.`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao gerar link.');
    }
  };

  const handleDeleteCredential = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/credentials/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (!res.ok) throw new Error('Não foi possível remover a conta.');
      await loadAll();
      onFeedback('Conta removida.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao remover conta.');
    }
  };

  const handleRevokeSession = async (id: number) => {
    try {
      const res = await fetch(`/api/auth/sessions/${id}/revoke`, {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (!res.ok) throw new Error('Não foi possível revogar a sessão.');
      await loadAll();
      onFeedback('Sessão encerrada imediatamente.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao encerrar sessão.');
    }
  };

  const handleCreateSubdomain = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/subdomains', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          siteId: activeSiteId,
          slug: subSlug.trim().toLowerCase(),
          title: subTitle.trim(),
          targetType: subTargetType,
          targetValue: subTargetValue.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar subdomínio.');
      setSubSlug('');
      setSubTitle('');
      await loadAll();
      onFeedback('Subdomínio salvo!');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao salvar subdomínio.');
    }
  };

  const handleDeleteSubdomain = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/subdomains/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (!res.ok) throw new Error('Erro ao excluir subdomínio.');
      await loadAll();
      onFeedback('Subdomínio removido.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao excluir subdomínio.');
    }
  };

  return (
    <div className="space-y-5 text-sm">
      <div className="bg-[#0C4A6E] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#7DD3FC] font-semibold inline-flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5" />
            Painel Técnico do Provedor (Exclusivo)
          </p>
          <h3 className="text-lg font-display font-semibold mt-0.5">
            Multi-Cliente, Contas, Sessões e Infraestrutura
          </h3>
          <p className="text-xs text-white/80 mt-0.5">
            Invisível para clientes e editores. Qualquer acesso em site de cliente é gravado no
            histórico transparente dele.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#CBE2DE] pb-3">
        {[
          { id: 'sites', label: `Clientes & Sites (${sites.length})`, icon: Building },
          { id: 'accounts', label: `Contas & Senhas (${credentials.length})`, icon: KeyRound },
          { id: 'sessions', label: `Sessões Ativas (${sessions.length})`, icon: MonitorSmartphone },
          { id: 'subdomains', label: `Subdomínios (${subdomains.length})`, icon: Globe },
          { id: 'audit', label: 'Auditoria Global', icon: Shield },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as typeof section)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
                active
                  ? 'bg-[#0284C7] text-white border-[#0284C7]'
                  : 'bg-white text-[#436157] border-[#CBE2DE] hover:border-[#0284C7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <p className="text-sm text-[#436157]">Carregando painel técnico...</p>
      ) : (
        <>
          {/* CLIENTS & SITES */}
          {section === 'sites' && (
            <div className="space-y-5">
              <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-4 space-y-2.5">
                <label className="block text-xs font-semibold text-[#0369A1]">
                  Motivo do acesso de suporte (fica visível no histórico do cliente)
                </label>
                <input
                  type="text"
                  value={supportReasonInput}
                  onChange={(e) => setSupportReasonInput(e.target.value)}
                  className="w-full bg-white border border-[#BAE6FD] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {sites.map((site) => {
                    const isCurrent = site.id === activeSiteId;
                    return (
                      <div
                        key={site.id}
                        className={`p-4 bg-white border flex items-center justify-between gap-3 ${
                          isCurrent ? 'border-2 border-[#15803D]' : 'border-[#CBE2DE]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs font-bold px-1.5 py-0.5 bg-[#0C4A6E] text-white">
                              Site #{site.id}
                            </span>
                            {isCurrent && (
                              <span className="text-xs font-semibold text-[#15803D]">
                                Ativo agora
                              </span>
                            )}
                          </div>
                          <p className="font-semibold text-[#10241D] mt-1">{site.title}</p>
                          <p className="text-xs text-[#436157]">
                            {site.primaryDomain || site.slug}
                          </p>
                        </div>
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => void handleEnterClientSite(site)}
                            className="px-3 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer shrink-0"
                          >
                            Entrar para suporte
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form
                  onSubmit={handleCreateClient}
                  className="bg-white border border-[#CBE2DE] p-4 space-y-3"
                >
                  <h4 className="font-semibold text-[#10241D] flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-[#15803D]" />
                    Novo Cliente
                  </h4>
                  <input
                    type="text"
                    required
                    placeholder="Nome do cliente (ex: Cooperativa Sul)"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Identificador / slug (ex: coop-sul)"
                    value={clientSlug}
                    onChange={(e) => setClientSlug(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    placeholder="E-mail de contato (opcional)"
                    value={clientContact}
                    onChange={(e) => setClientContact(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                  >
                    Cadastrar Cliente
                  </button>
                </form>

                <form
                  onSubmit={handleCreateSite}
                  className="bg-white border border-[#CBE2DE] p-4 space-y-3"
                >
                  <h4 className="font-semibold text-[#10241D] flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-[#0284C7]" />
                    Novo Site para Cliente
                  </h4>
                  <select
                    value={newSiteClientId}
                    onChange={(e) => setNewSiteClientId(Number(e.target.value))}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (#{c.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Título do site"
                    value={newSiteTitle}
                    onChange={(e) => setNewSiteTitle(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Slug único (ex: site-cooperativa)"
                    value={newSiteSlug}
                    onChange={(e) => setNewSiteSlug(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder={`Domínio (ex: cliente.${baseDomain})`}
                    value={newSiteDomain}
                    onChange={(e) => setNewSiteDomain(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer"
                  >
                    Criar Site Isolado
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ACCOUNTS & PASSWORD RESET LINKS */}
          {section === 'accounts' && (
            <div className="space-y-5">
              {generatedResetLink && (
                <div className="bg-[#F0FDF4] border-2 border-[#15803D] p-4 space-y-2">
                  <p className="font-semibold text-[#166534] text-sm">
                    Link de recuperação gerado para {generatedResetLink.email} (uso único, válido
                    por 30 minutos)
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedResetLink.url}
                      className="flex-1 bg-white border border-[#BBF7D0] px-3 py-2 text-xs font-mono-tabular"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                          void navigator.clipboard.writeText(generatedResetLink.url);
                        }
                        setCopiedReset(true);
                        setTimeout(() => setCopiedReset(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      {copiedReset ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedReset ? 'Copiado!' : 'Copiar link'}</span>
                    </button>
                  </div>
                </div>
              )}

              <form
                onSubmit={handleCreateCredential}
                className="bg-white border border-[#CBE2DE] p-4 space-y-3"
              >
                <h4 className="font-semibold text-[#10241D] flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-[#0284C7]" />
                  Criar ou atualizar conta de acesso
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    placeholder="E-mail de acesso"
                    value={accEmail}
                    onChange={(e) => setAccEmail(e.target.value)}
                    className="border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Nome completo"
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    className="border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Senha inicial (mín. 8 caracteres)"
                    value={accPassword}
                    onChange={(e) => setAccPassword(e.target.value)}
                    className="border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <select
                    value={accLevel}
                    onChange={(e) => setAccLevel(e.target.value as AdminLevel)}
                    className="border border-[#CBE2DE] px-3 py-2 text-sm"
                  >
                    <option value="client_admin">Dono do Site (Cliente)</option>
                    <option value="content_editor">Editor de Conteúdo</option>
                    <option value="provider_admin">Admin Técnico (Provedor)</option>
                  </select>
                  <select
                    value={accSiteId}
                    onChange={(e) => setAccSiteId(Number(e.target.value))}
                    className="border border-[#CBE2DE] px-3 py-2 text-sm"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        Site #{s.id} — {s.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer"
                  >
                    Salvar Conta
                  </button>
                </div>
              </form>

              <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                {credentials.map((cred) => (
                  <div
                    key={cred.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#10241D]">{cred.displayName}</span>
                        <span className="text-xs px-2 py-0.5 bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD] font-semibold">
                          {ADMIN_LEVEL_LABELS[cred.adminLevel] || cred.adminLevel}
                        </span>
                        <span className="text-xs text-[#436157]">Site #{cred.defaultSiteId}</span>
                      </div>
                      <p className="text-xs text-[#436157] mt-0.5">
                        {cred.email} · {cred.municipality}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleGenerateResetLink(cred)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#F0F9FF] border border-[#BAE6FD] text-[#0284C7] text-xs font-semibold cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Gerar link de senha</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCredential(cred.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#FED7AA] text-[#9A3412] text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remover</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ACTIVE SESSIONS */}
          {section === 'sessions' && (
            <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
              {sessions.length === 0 ? (
                <p className="p-4 text-[#436157]">Nenhuma sessão ativa registrada.</p>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#10241D]">
                          {s.displayName} ({s.email})
                        </span>
                        {s.isCurrent && (
                          <span className="text-xs px-2 py-0.5 bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] font-semibold">
                            Esta sessão
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#436157] mt-0.5">
                        Site #{s.siteId} · IP {s.ipAddress || 'n/d'} · Último uso{' '}
                        {new Date(s.lastSeenAt).toLocaleString('pt-BR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.id)}
                        className="px-3 py-1.5 bg-[#9A3412] hover:bg-[#7C2D12] text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Encerrar sessão
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* SUBDOMAINS */}
          {section === 'subdomains' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateSubdomain}
                className="bg-white border border-[#CBE2DE] p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder={`slug (ex: blog)`}
                  value={subSlug}
                  onChange={(e) => setSubSlug(e.target.value)}
                  className="border border-[#CBE2DE] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Título do ambiente"
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  className="border border-[#CBE2DE] px-3 py-2 text-sm"
                />
                <select
                  value={subTargetType}
                  onChange={(e) => setSubTargetType(e.target.value as typeof subTargetType)}
                  className="border border-[#CBE2DE] px-3 py-2 text-sm"
                >
                  <option value="portal_page">Página interna</option>
                  <option value="proxy_service">App / Serviço local</option>
                  <option value="redirect">Redirecionamento URL</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Destino (ex: inicio ou http://127.0.0.1:4001)"
                    value={subTargetValue}
                    onChange={(e) => setSubTargetValue(e.target.value)}
                    className="flex-1 border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </form>

              <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                {subdomains.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-[#10241D]">
                        {sub.hostname} — {sub.title}
                      </p>
                      <p className="text-xs text-[#436157]">
                        Site #{sub.siteId} · {sub.targetType}: {sub.targetValue}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSubdomain(sub.id)}
                      className="px-3 py-1.5 border border-[#FED7AA] text-[#9A3412] text-xs font-semibold cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* GLOBAL AUDIT */}
          {section === 'audit' && (
            <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE] max-h-[460px] overflow-y-auto">
              {globalLogs.map((log) => (
                <div key={log.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#10241D]">
                      [Site #{log.siteId}] {log.action} — {log.actorEmail} ({log.actorType})
                    </span>
                    <span className="text-[#436157]">
                      {new Date(log.createdAt).toLocaleString('pt-BR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  <p className="text-[#436157]">
                    {log.details}
                    {log.reason ? ` · Motivo: ${log.reason}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
