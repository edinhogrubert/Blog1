import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileText,
  FolderOpen,
  History,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MonitorSmartphone,
  Newspaper,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  clampAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
} from '../lib/appearance';
import { prepareImageForUpload } from '../lib/imageCompressor';
import {
  buildApiHeaders,
  createAmendment,
  createArticle,
  createProposal,
  createPublicDocument,
  createPublicWork,
  createServiceAlert,
  fetchStaffCmsBundle,
  markContactMessageReplied,
  publishNewsletterEdition,
  removeDocument,
  saveSiteAppearance,
  updateArticleStatus,
  updateCitizenRequestStatus,
  uploadMediaFileApi,
  type StaffCmsBundle,
} from '../services/portalService';
import type {
  AmendmentArea,
  AmendmentStatus,
  ArticleCategory,
  DocumentCategory,
  InterventionType,
  ProposalAxis,
  ProposalStatus,
  RequestStatus,
  SessionRecord,
  SiteAppearanceSettings,
  UserProfile,
  WorkStatus,
} from '../types/portal';
import { AdminMediaLibraryTab } from './AdminMediaLibraryTab';
import { AdminProviderTab } from './AdminProviderTab';
import { AdminSupportHistoryTab } from './AdminSupportHistoryTab';
import { AdminTodayTab } from './AdminTodayTab';

export type AdminTabId =
  | 'today'
  | 'content'
  | 'participation'
  | 'media'
  | 'appearance'
  | 'history'
  | 'account'
  | 'provider';

interface AdminDashboardModalProps {
  open: boolean;
  initialTab?: AdminTabId;
  initialResetToken?: string;
  onClearResetToken?: () => void;
  onClose: () => void;
  currentUser: UserProfile | null;
  activeSiteId: number;
  activeSiteTitle: string;
  activeSupportReason: string;
  hasVisualDraft: boolean;
  municipalities: string[];
  appearance: SiteAppearanceSettings;
  onPreviewAppearance: (settings: SiteAppearanceSettings | null) => void;
  onSavedAppearance: (settings: SiteAppearanceSettings) => void;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onLogout: () => Promise<void>;
  onSwitchSite: (siteId: number, siteTitle: string, reason: string) => void;
  onOpenVisualEditor: () => void;
  onOpenDraftPreview: () => void;
  onPortalDataChanged: () => Promise<void>;
}

const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  recebido: 'Recebido',
  em_analise: 'Em análise',
  encaminhado: 'Encaminhado',
  em_execucao: 'Em execução',
  concluido: 'Concluído',
};

export function AdminDashboardModal({
  open,
  initialTab = 'today',
  initialResetToken = '',
  onClearResetToken,
  onClose,
  currentUser,
  activeSiteId,
  activeSiteTitle,
  activeSupportReason,
  hasVisualDraft,
  municipalities,
  appearance,
  onPreviewAppearance,
  onSavedAppearance,
  onAuthSuccess,
  onLogout,
  onSwitchSite,
  onOpenVisualEditor,
  onOpenDraftPreview,
  onPortalDataChanged,
}: AdminDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>(initialTab);
  const [contentSection, setContentSection] = useState<
    'articles' | 'works' | 'proposals' | 'amendments' | 'documents' | 'alerts' | 'newsletter'
  >('articles');

  // Auth / Setup / Forgot / Reset state
  const [authView, setAuthView] = useState<'login' | 'setup' | 'forgot' | 'reset'>(
    initialResetToken ? 'reset' : 'login'
  );
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [resetTokenInput, setResetTokenInput] = useState(initialResetToken);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');

  // Staff bundle & feedback
  const [bundle, setBundle] = useState<StaffCmsBundle | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Appearance draft
  const [appearanceDraft, setAppearanceDraft] = useState<SiteAppearanceSettings>(appearance);
  const [savingAppearance, setSavingAppearance] = useState(false);

  // Account tab state (change password + my sessions)
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [mySessions, setMySessions] = useState<SessionRecord[]>([]);

  // Content tab creation forms
  const [artTitle, setArtTitle] = useState('');
  const [artSubtitle, setArtSubtitle] = useState('');
  const [artCategory, setArtCategory] = useState<ArticleCategory>('Comunidade');
  const [artMunicipality, setArtMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [artBody, setArtBody] = useState('');
  const [artImageUrl, setArtImageUrl] = useState('');
  const [artUploading, setArtUploading] = useState(false);

  const [workTitle, setWorkTitle] = useState('');
  const [workMunicipality, setWorkMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [workNeighborhood, setWorkNeighborhood] = useState('Centro');
  const [workType, setWorkType] = useState<InterventionType>('Pavimentação');
  const [workStatus, setWorkStatus] = useState<WorkStatus>('Em Execução');
  const [workProgress, setWorkProgress] = useState(30);
  const [workBudget, setWorkBudget] = useState(500000);
  const [workDesc, setWorkDesc] = useState('');

  const [propCode, setPropCode] = useState('PAL-2026-04');
  const [propTitle, setPropTitle] = useState('');
  const [propAxis, setPropAxis] = useState<ProposalAxis>('Desenvolvimento Regional');
  const [propStatus, setPropStatus] = useState<ProposalStatus>('Em Execução');
  const [propSummary, setPropSummary] = useState('');
  const [propImpact, setPropImpact] = useState('');

  const [amNumber, setAmNumber] = useState('EM-2026-01');
  const [amTitle, setAmTitle] = useState('');
  const [amMunicipality, setAmMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [amArea, setAmArea] = useState<AmendmentArea>('Infraestrutura');
  const [amAllocated, setAmAllocated] = useState(300000);
  const [amPaid, setAmPaid] = useState(0);
  const [amStatus, setAmStatus] = useState<AmendmentStatus>('Empenhada');

  const [docCode, setDocCode] = useState('DOC-2026-01');
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('Prestação de Contas');
  const [docSummary, setDocSummary] = useState('');
  const [docFileUrl, setDocFileUrl] = useState('');

  const [alertTitle, setAlertTitle] = useState('');
  const [alertMunicipality, setAlertMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [alertSeverity, setAlertSeverity] = useState<'Informativo' | 'Atenção' | 'Urgente'>(
    'Informativo'
  );
  const [alertMessage, setAlertMessage] = useState('');

  const [nlSubject, setNlSubject] = useState('');
  const [nlHighlights, setNlHighlights] = useState('');

  // Participation notes state
  const [reqNotes, setReqNotes] = useState<Record<string, string>>({});
  const [reqStatusMap, setReqStatusMap] = useState<Record<string, RequestStatus>>({});

  const notify = useCallback((msg: string) => {
    setFeedback(msg);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(''), 4200);
    return () => clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setAppearanceDraft(appearance);
    } else {
      onPreviewAppearance(null);
    }
  }, [open, initialTab, appearance, onPreviewAppearance]);

  useEffect(() => {
    if (initialResetToken) {
      setResetTokenInput(initialResetToken);
      setAuthView('reset');
    }
  }, [initialResetToken]);

  // Check if initial admin account exists when logged out
  useEffect(() => {
    if (!open || currentUser) return;
    fetch('/api/auth/local/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { initialized?: boolean; smtpConfigured?: boolean } | null) => {
        if (!d) return;
        setSmtpConfigured(Boolean(d.smtpConfigured));
        if (!d.initialized && !initialResetToken) {
          setAuthView('setup');
        }
      })
      .catch(() => {});
  }, [open, currentUser, initialResetToken]);

  const refreshStaffBundle = useCallback(async () => {
    if (!currentUser) return;
    setLoadingBundle(true);
    try {
      const data = await fetchStaffCmsBundle();
      setBundle(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível carregar os dados do painel.');
    } finally {
      setLoadingBundle(false);
    }
  }, [currentUser, notify]);

  useEffect(() => {
    if (open && currentUser) {
      void refreshStaffBundle();
    }
  }, [open, currentUser, activeSiteId, refreshStaffBundle]);

  const loadMySessions = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/auth/sessions', {
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (res.ok) {
        const d = (await res.json()) as { sessions?: SessionRecord[] };
        setMySessions(d.sessions || []);
      }
    } catch {
      // ignore
    }
  }, [currentUser]);

  useEffect(() => {
    if (open && currentUser && activeTab === 'account') {
      void loadMySessions();
    }
  }, [open, currentUser, activeTab, loadMySessions]);

  if (!open) return null;

  const adminLevel = currentUser?.adminLevel || (currentUser?.role === 'admin' ? 'provider_admin' : 'client_admin');
  const isProvider = adminLevel === 'provider_admin';
  const canManageAppearanceAndAudit = adminLevel === 'provider_admin' || adminLevel === 'client_admin';

  // ---- AUTH HANDLERS ----
  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth/local/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.user || !data.token) {
        throw new Error(data.error || 'E-mail ou senha incorretos.');
      }
      setPasswordInput('');
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth/local/setup', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: emailInput.trim(),
          displayName: nameInput.trim() || 'Administrador Principal',
          password: passwordInput,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.user || !data.token) {
        throw new Error(data.error || 'Não foi possível criar a conta inicial.');
      }
      setPasswordInput('');
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro ao criar conta.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: emailInput.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Não foi possível solicitar recuperação.');
      setAuthSuccessMsg(data.message || 'Pedido de recuperação registrado.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro ao solicitar recuperação.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          token: resetTokenInput.trim(),
          newPassword: passwordInput,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Link inválido ou expirado.');
      setPasswordInput('');
      setResetTokenInput('');
      onClearResetToken?.();
      setAuthSuccessMsg(data.message || 'Senha redefinida! Já pode fazer login.');
      setAuthView('login');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) {
      notify('A confirmação da nova senha não confere.');
      return;
    }
    setChangingPw(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Não foi possível alterar a senha.');
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      await loadMySessions();
      notify(data.message || 'Senha atualizada com segurança!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao alterar senha.');
    } finally {
      setChangingPw(false);
    }
  };

  const handleRevokeMySession = async (id: number) => {
    try {
      const res = await fetch(`/api/auth/sessions/${id}/revoke`, {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (!res.ok) throw new Error('Não foi possível encerrar esta sessão.');
      await loadMySessions();
      notify('Sessão encerrada.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao encerrar sessão.');
    }
  };

  const handleSaveAppearance = async () => {
    setSavingAppearance(true);
    try {
      const clamped = clampAppearanceSettings(appearanceDraft);
      await saveSiteAppearance(clamped);
      onSavedAppearance(clamped);
      onPreviewAppearance(null);
      notify('Aparência e contrastes salvos no site!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar aparência.');
    } finally {
      setSavingAppearance(false);
    }
  };

  // ---- AUTH GATE (WHEN LOGGED OUT) ----
  if (!currentUser) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Acesso ao Painel do Site"
        className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
      >
        <div className="bg-white border border-[#CBE2DE] max-w-md w-full p-6 space-y-5 text-[#10241D] shadow-2xl">
          <div className="flex items-start justify-between border-b border-[#CBE2DE] pb-3">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-[#0284C7]">
                Acesso Seguro · Banco Próprio
              </p>
              <h2 className="text-xl font-display font-semibold mt-0.5">
                {authView === 'setup'
                  ? 'Configurar Primeiro Acesso'
                  : authView === 'forgot'
                  ? 'Recuperar Senha'
                  : authView === 'reset'
                  ? 'Definir Nova Senha'
                  : 'Entrar no Painel do Site'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="p-1 text-[#436157] hover:text-[#10241D] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {authError && (
            <div className="p-3 bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authSuccessMsg && (
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authSuccessMsg}</span>
            </div>
          )}

          {authView === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Senha</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? 'Entrando...' : 'Entrar no Painel'}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setAuthSuccessMsg('');
                    setAuthView('forgot');
                  }}
                  className="text-[#0284C7] hover:underline cursor-pointer"
                >
                  Esqueci minha senha
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setAuthSuccessMsg('');
                    setAuthView('reset');
                  }}
                  className="text-[#436157] hover:underline cursor-pointer"
                >
                  Já tenho um código
                </button>
              </div>
            </form>
          )}

          {authView === 'setup' && (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <p className="text-sm text-[#436157]">
                Crie a conta principal deste portal diretamente no PostgreSQL (sem depender de
                serviços externos).
              </p>
              <div>
                <label className="block text-sm font-medium mb-1">Seu nome</label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Ex: Walter Luiz Heck"
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">E-mail de acesso</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Crie uma senha (mínimo 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? 'Criando conta...' : 'Criar Conta Inicial e Entrar'}
              </button>
            </form>
          )}

          {authView === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <p className="text-sm text-[#436157]">
                {smtpConfigured
                  ? 'Informe seu e-mail cadastrado para receber um link de uso único válido por 30 minutos.'
                  : 'Informe seu e-mail abaixo. Como o envio automático por e-mail não está ativado neste servidor, peça ao suporte técnico o link temporário de recuperação.'}
              </p>
              <div>
                <label className="block text-sm font-medium mb-1">E-mail cadastrado</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer"
              >
                {authBusy ? 'Enviando...' : 'Solicitar recuperação'}
              </button>
              <button
                type="button"
                onClick={() => setAuthView('login')}
                className="w-full text-center text-xs text-[#436157] hover:underline cursor-pointer"
              >
                Voltar para o login
              </button>
            </form>
          )}

          {authView === 'reset' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Código / Token recebido</label>
                <input
                  type="text"
                  required
                  value={resetTokenInput}
                  onChange={(e) => setResetTokenInput(e.target.value)}
                  placeholder="Cole o código do link de recuperação"
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Nova senha (mínimo 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer"
              >
                {authBusy ? 'Salvando nova senha...' : 'Salvar nova senha'}
              </button>
              <button
                type="button"
                onClick={() => setAuthView('login')}
                className="w-full text-center text-xs text-[#436157] hover:underline cursor-pointer"
              >
                Voltar para o login
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ---- AUTHENTICATED PANEL TABS (2-LEVEL SEPARATION) ----
  const navTabs: Array<{ id: AdminTabId; label: string; icon: typeof Sun; show: boolean }> = [
    { id: 'today', label: 'Hoje', icon: Sun, show: true },
    { id: 'content', label: 'Conteúdo', icon: Newspaper, show: true },
    { id: 'participation', label: 'Participação', icon: Mail, show: true },
    { id: 'media', label: 'Arquivos', icon: FolderOpen, show: true },
    { id: 'appearance', label: 'Aparência', icon: Sliders, show: canManageAppearanceAndAudit },
    { id: 'history', label: 'Histórico & Versões', icon: History, show: true },
    { id: 'account', label: 'Minha Conta', icon: User, show: true },
    { id: 'provider', label: 'Painel Técnico', icon: Wrench, show: isProvider },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Painel do Site"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#F7FBF9] border border-[#CBE2DE] w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden text-[#10241D] shadow-2xl">
        {/* Top Bar */}
        <div className="bg-white border-b border-[#CBE2DE] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold px-2 py-0.5 bg-[#0284C7] text-white">
                {activeSiteTitle}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
                {isProvider
                  ? 'Administrador Técnico'
                  : adminLevel === 'content_editor'
                  ? 'Editor de Conteúdo'
                  : 'Painel do Site'}
              </span>
              {isProvider && activeSupportReason && (
                <span className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5">
                  Suporte ativo: {activeSupportReason}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-display font-semibold text-[#10241D] mt-1">
              Olá, {currentUser.displayName}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenVisualEditor}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Editar Página</span>
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#CBE2DE] bg-white hover:bg-[#FFF7ED] text-[#9A3412] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="p-2 text-[#436157] hover:text-[#10241D] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Bar */}
        <div className="bg-white border-b border-[#CBE2DE] px-4 sm:px-6 flex items-center gap-1 overflow-x-auto">
          {navTabs
            .filter((t) => t.show)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#0284C7] text-[#0284C7] bg-[#F0F9FF]/60'
                      : 'border-transparent text-[#436157] hover:text-[#10241D]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>

        {/* Live Feedback Strip */}
        {feedback && (
          <div className="px-6 py-2.5 bg-[#0C4A6E] text-white text-sm font-medium flex items-center justify-between">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback('')}
              className="text-white/80 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loadingBundle && !bundle && activeTab !== 'provider' && (
            <p className="text-sm text-[#436157] py-4">Carregando dados do site...</p>
          )}

          {/* TAB: HOJE */}
          {activeTab === 'today' && (
            <AdminTodayTab
              bundle={bundle}
              municipalityNames={municipalities}
              defaultAuthor={currentUser.displayName}
              hasVisualDraft={hasVisualDraft}
              onRefresh={async () => {
                await refreshStaffBundle();
                await onPortalDataChanged();
              }}
              onStartVisualEditor={onOpenVisualEditor}
              onOpenDraftPreview={() => {
                onClose();
                onOpenDraftPreview();
              }}
              onNavigateTab={(t) => setActiveTab(t as AdminTabId)}
              onFeedback={notify}
            />
          )}

          {/* TAB: CONTEÚDO COMPLETO (100% POSTGRESQL) */}
          {activeTab === 'content' && (
            <div className="space-y-5 text-sm">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'articles', label: `Notícias (${bundle?.articles.length ?? 0})` },
                  { id: 'works', label: `Obras (${bundle?.works.length ?? 0})` },
                  { id: 'proposals', label: `Palestras/Pautas (${bundle?.proposals.length ?? 0})` },
                  { id: 'amendments', label: `Recursos (${bundle?.amendments.length ?? 0})` },
                  { id: 'documents', label: `Documentos (${bundle?.documents.length ?? 0})` },
                  { id: 'alerts', label: `Avisos (${bundle?.alerts.length ?? 0})` },
                  { id: 'newsletter', label: `Boletim (${bundle?.newsletterEditions.length ?? 0})` },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setContentSection(s.id as typeof contentSection)}
                    className={`px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
                      contentSection === s.id
                        ? 'bg-[#15803D] text-white border-[#15803D]'
                        : 'bg-white text-[#436157] border-[#CBE2DE]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Articles CRUD */}
              {contentSection === 'articles' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await createArticle({
                          title: artTitle.trim(),
                          subtitle: artSubtitle.trim() || artBody.trim().slice(0, 120),
                          category: artCategory,
                          municipality: artMunicipality,
                          neighborhood: 'Geral',
                          author: currentUser.displayName,
                          readTimeMinutes: 3,
                          imageUrl: artImageUrl || undefined,
                          featured: false,
                          status: 'published',
                          body: artBody.trim(),
                          publishedAt: new Date().toISOString().slice(0, 10),
                        });
                        setArtTitle('');
                        setArtSubtitle('');
                        setArtBody('');
                        setArtImageUrl('');
                        await refreshStaffBundle();
                        await onPortalDataChanged();
                        notify('Notícia publicada!');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Erro ao publicar.');
                      }
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 space-y-3"
                  >
                    <h4 className="font-semibold text-[#10241D]">Nova notícia</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Título"
                        value={artTitle}
                        onChange={(e) => setArtTitle(e.target.value)}
                        className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                      />
                      <input
                        type="text"
                        placeholder="Subtítulo / resumo"
                        value={artSubtitle}
                        onChange={(e) => setArtSubtitle(e.target.value)}
                        className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                      />
                      <select
                        value={artCategory}
                        onChange={(e) => setArtCategory(e.target.value as ArticleCategory)}
                        className="border border-[#CBE2DE] px-3 py-2 text-sm"
                      >
                        {[
                          'Comunidade',
                          'Infraestrutura',
                          'Economia Local',
                          'Saúde',
                          'Educação',
                          'Meio Ambiente',
                          'Segurança',
                        ].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        value={artMunicipality}
                        onChange={(e) => setArtMunicipality(e.target.value)}
                        className="border border-[#CBE2DE] px-3 py-2 text-sm"
                      >
                        {municipalities.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={3}
                        required
                        placeholder="Texto da notícia"
                        value={artBody}
                        onChange={(e) => setArtBody(e.target.value)}
                        className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                      />
                      <div className="md:col-span-2 flex flex-wrap items-center gap-3">
                        <label className="px-3.5 py-2 bg-[#0284C7] text-white text-xs font-semibold cursor-pointer">
                          {artUploading ? 'Enviando foto...' : 'Anexar foto'}
                          <input
                            type="file"
                            accept="image/*,.heic,.heif"
                            disabled={artUploading}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setArtUploading(true);
                              try {
                                const prep = await prepareImageForUpload(file);
                                const up = await uploadMediaFileApi({
                                  dataUrl: prep.dataUrl,
                                  filename: prep.filename,
                                });
                                setArtImageUrl(up.url);
                                notify('Foto anexada!');
                              } catch (err) {
                                notify(err instanceof Error ? err.message : 'Erro ao enviar foto.');
                              } finally {
                                setArtUploading(false);
                                e.target.value = '';
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                        {artImageUrl && (
                          <span className="text-xs text-[#15803D] font-medium">Foto pronta</span>
                        )}
                        <button
                          type="submit"
                          className="ml-auto px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Publicar notícia
                        </button>
                      </div>
                    </div>
                  </form>

                  <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                    {(bundle?.articles || []).map((a) => (
                      <div
                        key={a.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 ${
                                a.status === 'draft'
                                  ? 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
                                  : 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                              }`}
                            >
                              {a.status === 'draft' ? 'Rascunho' : 'Publicada'}
                            </span>
                            <span className="font-semibold text-[#10241D]">{a.title}</span>
                          </div>
                          <p className="text-xs text-[#436157] mt-0.5">
                            {a.municipality} · {a.category} · {a.publishedAt}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateArticleStatus(
                                a.id,
                                a.status === 'draft' ? 'published' : 'draft'
                              );
                              await refreshStaffBundle();
                              await onPortalDataChanged();
                              notify('Situação da notícia atualizada.');
                            }}
                            className="px-2.5 py-1.5 border border-[#CBE2DE] text-xs font-semibold cursor-pointer"
                          >
                            {a.status === 'draft' ? 'Publicar' : 'Mover p/ rascunho'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await removeDocument('articles', a.id);
                              await refreshStaffBundle();
                              await onPortalDataChanged();
                              notify('Notícia removida.');
                            }}
                            className="p-1.5 text-[#9A3412] hover:bg-[#FFF7ED] cursor-pointer"
                            aria-label="Excluir notícia"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Works CRUD */}
              {contentSection === 'works' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await createPublicWork({
                          title: workTitle.trim(),
                          municipality: workMunicipality,
                          neighborhood: workNeighborhood.trim() || 'Centro',
                          interventionType: workType,
                          status: workStatus,
                          progressPercent: workProgress,
                          budget: workBudget,
                          description: workDesc.trim(),
                          lat: -27.4986,
                          lng: -54.1011,
                        });
                        setWorkTitle('');
                        setWorkDesc('');
                        await refreshStaffBundle();
                        await onPortalDataChanged();
                        notify('Obra cadastrada no mapa!');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Erro ao cadastrar obra.');
                      }
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                  >
                    <h4 className="font-semibold text-[#10241D] md:col-span-2 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#0284C7]" />
                      Cadastrar nova obra
                    </h4>
                    <input
                      type="text"
                      required
                      placeholder="Nome da obra"
                      value={workTitle}
                      onChange={(e) => setWorkTitle(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <select
                      value={workMunicipality}
                      onChange={(e) => setWorkMunicipality(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {municipalities.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Bairro / Localidade"
                      value={workNeighborhood}
                      onChange={(e) => setWorkNeighborhood(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <select
                      value={workType}
                      onChange={(e) => setWorkType(e.target.value as InterventionType)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {['Pavimentação', 'Saúde', 'Educação', 'Saneamento', 'Mobilidade', 'Iluminação'].map(
                        (t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      value={workStatus}
                      onChange={(e) => setWorkStatus(e.target.value as WorkStatus)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      <option value="Planejada">Planejada</option>
                      <option value="Licitação">Licitação</option>
                      <option value="Em Execução">Em Execução</option>
                      <option value="Concluída">Concluída</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="% Andamento"
                      value={workProgress}
                      onChange={(e) => setWorkProgress(Number(e.target.value))}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Investimento (R$)"
                      value={workBudget}
                      onChange={(e) => setWorkBudget(Number(e.target.value))}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={2}
                      required
                      placeholder="Descrição da obra"
                      value={workDesc}
                      onChange={(e) => setWorkDesc(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                      >
                        Salvar Obra
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                    {(bundle?.works || []).map((w) => (
                      <div key={w.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#10241D]">
                            {w.title} ({w.progressPercent}%)
                          </p>
                          <p className="text-xs text-[#436157]">
                            {w.municipality} · {w.status} · {w.interventionType}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('publicWorks', w.id);
                            await refreshStaffBundle();
                            await onPortalDataChanged();
                            notify('Obra removida.');
                          }}
                          className="p-1.5 text-[#9A3412] cursor-pointer"
                          aria-label="Excluir obra"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Proposals / Lectures */}
              {contentSection === 'proposals' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await createProposal({
                        code: propCode.trim(),
                        title: propTitle.trim(),
                        axis: propAxis,
                        status: propStatus,
                        municipalityScope: 'Região Celeiro / RS',
                        summary: propSummary.trim(),
                        impactMetric: propImpact.trim() || 'Acompanhamento regional',
                      });
                      setPropTitle('');
                      setPropSummary('');
                      setPropImpact('');
                      await refreshStaffBundle();
                      await onPortalDataChanged();
                      notify('Tema / pauta cadastrado!');
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Código (ex: PAL-2026-04)"
                      value={propCode}
                      onChange={(e) => setPropCode(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <select
                      value={propAxis}
                      onChange={(e) => setPropAxis(e.target.value as ProposalAxis)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {[
                        'Desenvolvimento Regional',
                        'Infraestrutura e Mobilidade',
                        'Saúde Pública',
                        'Educação e Juventude',
                        'Transparência e Gestão',
                      ].map((ax) => (
                        <option key={ax} value={ax}>
                          {ax}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Título da palestra ou proposta"
                      value={propTitle}
                      onChange={(e) => setPropTitle(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <select
                      value={propStatus}
                      onChange={(e) => setPropStatus(e.target.value as ProposalStatus)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      <option value="Em Tramitação">Em Tramitação</option>
                      <option value="Aprovado">Aprovado</option>
                      <option value="Em Execução">Em Execução</option>
                      <option value="Entregue">Entregue</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Resultado / alcance"
                      value={propImpact}
                      onChange={(e) => setPropImpact(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={2}
                      required
                      placeholder="Resumo"
                      value={propSummary}
                      onChange={(e) => setPropSummary(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                      >
                        Adicionar
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                    {(bundle?.proposals || []).map((p) => (
                      <div key={p.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#10241D]">
                            {p.code} — {p.title}
                          </p>
                          <p className="text-xs text-[#436157]">
                            {p.axis} · {p.status}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('proposals', p.id);
                            await refreshStaffBundle();
                            await onPortalDataChanged();
                            notify('Registro removido.');
                          }}
                          className="p-1.5 text-[#9A3412] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Amendments */}
              {contentSection === 'amendments' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await createAmendment({
                        number: amNumber.trim(),
                        title: amTitle.trim(),
                        municipality: amMunicipality,
                        area: amArea,
                        year: 2026,
                        allocatedValue: amAllocated,
                        paidValue: amPaid,
                        status: amStatus,
                      });
                      setAmTitle('');
                      await refreshStaffBundle();
                      await onPortalDataChanged();
                      notify('Recurso / convênio cadastrado!');
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Número"
                      value={amNumber}
                      onChange={(e) => setAmNumber(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Descrição do recurso"
                      value={amTitle}
                      onChange={(e) => setAmTitle(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <select
                      value={amMunicipality}
                      onChange={(e) => setAmMunicipality(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {municipalities.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <select
                      value={amArea}
                      onChange={(e) => setAmArea(e.target.value as AmendmentArea)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {['Saúde', 'Educação', 'Infraestrutura', 'Assistência Social', 'Segurança', 'Cultura e Esporte'].map(
                        (a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      value={amStatus}
                      onChange={(e) => setAmStatus(e.target.value as AmendmentStatus)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      <option value="Empenhada">Empenhada</option>
                      <option value="Em Execução">Em Execução</option>
                      <option value="Liquidada">Liquidada</option>
                      <option value="Paga">Paga</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      placeholder="Valor previsto (R$)"
                      value={amAllocated}
                      onChange={(e) => setAmAllocated(Number(e.target.value))}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Valor pago (R$)"
                      value={amPaid}
                      onChange={(e) => setAmPaid(Number(e.target.value))}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Salvar Recurso
                    </button>
                  </form>

                  <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                    {(bundle?.amendments || []).map((am) => (
                      <div key={am.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#10241D]">
                            {am.number} — {am.title}
                          </p>
                          <p className="text-xs text-[#436157]">
                            {am.municipality} · {am.area} · R${' '}
                            {am.allocatedValue.toLocaleString('pt-BR')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('amendments', am.id);
                            await refreshStaffBundle();
                            await onPortalDataChanged();
                            notify('Recurso removido.');
                          }}
                          className="p-1.5 text-[#9A3412] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Documents */}
              {contentSection === 'documents' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await createPublicDocument({
                        code: docCode.trim(),
                        title: docTitle.trim(),
                        category: docCategory,
                        year: 2026,
                        summary: docSummary.trim(),
                        fileUrl: docFileUrl.trim() || undefined,
                      });
                      setDocTitle('');
                      setDocSummary('');
                      setDocFileUrl('');
                      await refreshStaffBundle();
                      await onPortalDataChanged();
                      notify('Documento publicado no acervo!');
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Código (ex: DOC-2026-01)"
                      value={docCode}
                      onChange={(e) => setDocCode(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <select
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {[
                        'Prestação de Contas',
                        'Declaração Pública',
                        'Ofício e Requerimento',
                        'Relatório de Mandato',
                        'Emenda Orçamentária',
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Título do documento"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Link do PDF (copie da aba Arquivos)"
                      value={docFileUrl}
                      onChange={(e) => setDocFileUrl(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <textarea
                      rows={2}
                      required
                      placeholder="Resumo do documento"
                      value={docSummary}
                      onChange={(e) => setDocSummary(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                      >
                        Publicar Documento
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                    {(bundle?.documents || []).map((doc) => (
                      <div key={doc.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <FileText className="w-4 h-4 text-[#0284C7] mt-0.5 shrink-0" />
                          <div>
                            <p className="font-semibold text-[#10241D]">
                              {doc.code} — {doc.title}
                            </p>
                            <p className="text-xs text-[#436157]">{doc.category}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('publicDocuments', doc.id);
                            await refreshStaffBundle();
                            await onPortalDataChanged();
                            notify('Documento removido.');
                          }}
                          className="p-1.5 text-[#9A3412] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Alerts */}
              {contentSection === 'alerts' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await createServiceAlert({
                        title: alertTitle.trim(),
                        municipality: alertMunicipality,
                        severity: alertSeverity,
                        category: 'Audiência Pública',
                        message: alertMessage.trim(),
                        active: true,
                      });
                      setAlertTitle('');
                      setAlertMessage('');
                      await refreshStaffBundle();
                      await onPortalDataChanged();
                      notify('Aviso publicado!');
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Título do aviso"
                      value={alertTitle}
                      onChange={(e) => setAlertTitle(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <select
                      value={alertMunicipality}
                      onChange={(e) => setAlertMunicipality(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      {municipalities.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <select
                      value={alertSeverity}
                      onChange={(e) => setAlertSeverity(e.target.value as typeof alertSeverity)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm"
                    >
                      <option value="Informativo">Informativo</option>
                      <option value="Atenção">Atenção</option>
                      <option value="Urgente">Urgente</option>
                    </select>
                    <textarea
                      rows={2}
                      required
                      placeholder="Mensagem do aviso"
                      value={alertMessage}
                      onChange={(e) => setAlertMessage(e.target.value)}
                      className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
                    />
                    <div className="md:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                      >
                        Publicar Aviso
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
                    {(bundle?.alerts || []).map((al) => (
                      <div key={al.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#10241D]">
                            [{al.severity}] {al.title}
                          </p>
                          <p className="text-xs text-[#436157]">{al.message}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('serviceAlerts', al.id);
                            await refreshStaffBundle();
                            await onPortalDataChanged();
                            notify('Aviso removido.');
                          }}
                          className="p-1.5 text-[#9A3412] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Newsletter */}
              {contentSection === 'newsletter' && (
                <div className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await publishNewsletterEdition({
                        editionNumber: (bundle?.newsletterEditions.length || 0) + 1,
                        subject: nlSubject.trim(),
                        highlights: nlHighlights.trim(),
                        recipientCount: bundle?.subscribers.length || 0,
                        sentByEmail: currentUser.email,
                      });
                      setNlSubject('');
                      setNlHighlights('');
                      await refreshStaffBundle();
                      await onPortalDataChanged();
                      notify('Nova edição do boletim publicada!');
                    }}
                    className="bg-white border border-[#CBE2DE] p-4 space-y-3"
                  >
                    <p className="text-xs text-[#436157]">
                      Inscritos ativos: <strong>{bundle?.subscribers.length || 0}</strong>
                    </p>
                    <input
                      type="text"
                      required
                      placeholder="Assunto do boletim"
                      value={nlSubject}
                      onChange={(e) => setNlSubject(e.target.value)}
                      className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={3}
                      required
                      placeholder="Principais destaques desta edição"
                      value={nlHighlights}
                      onChange={(e) => setNlHighlights(e.target.value)}
                      className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Publicar Edição
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* TAB: PARTICIPAÇÃO & ATENDIMENTOS */}
          {activeTab === 'participation' && (
            <div className="space-y-6 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-[#CBE2DE] p-4">
                  <span className="text-xs text-[#436157]">Protocolos recebidos</span>
                  <p className="text-2xl font-mono-tabular font-semibold text-[#0284C7] mt-1">
                    {bundle?.citizenRequests.length || 0}
                  </p>
                </div>
                <div className="bg-white border border-[#CBE2DE] p-4">
                  <span className="text-xs text-[#436157]">Mensagens de contato</span>
                  <p className="text-2xl font-mono-tabular font-semibold text-[#15803D] mt-1">
                    {bundle?.contactMessages.length || 0}
                  </p>
                </div>
                <div className="bg-white border border-[#CBE2DE] p-4">
                  <span className="text-xs text-[#436157]">Inscritos no boletim</span>
                  <p className="text-2xl font-mono-tabular font-semibold text-[#10241D] mt-1">
                    {bundle?.subscribers.length || 0}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#CBE2DE] p-5 space-y-3">
                <h4 className="font-semibold text-[#10241D]">Solicitações e Protocolos</h4>
                {(bundle?.citizenRequests || []).length === 0 ? (
                  <p className="text-sm text-[#436157]">Nenhuma solicitação registrada ainda.</p>
                ) : (
                  (bundle?.citizenRequests || []).map((req) => (
                    <div
                      key={req.protocolCode}
                      className="border border-[#CBE2DE] bg-[#F7FBF9] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                          <span className="font-mono-tabular text-[#0284C7] mr-2">
                            {req.protocolCode}
                          </span>
                          {req.citizenName} ({req.citizenContact}) — {req.municipality}
                        </span>
                        <span className="text-xs font-semibold text-[#15803D]">
                          {REQUEST_STATUS_LABELS[req.status]}
                        </span>
                      </div>
                      <p className="text-sm text-[#436157]">{req.description}</p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={reqStatusMap[req.protocolCode] || req.status}
                          onChange={(e) =>
                            setReqStatusMap((prev) => ({
                              ...prev,
                              [req.protocolCode]: e.target.value as RequestStatus,
                            }))
                          }
                          className="border border-[#CBE2DE] bg-white px-3 py-1.5 text-xs"
                        >
                          <option value="recebido">Recebido</option>
                          <option value="em_analise">Em análise</option>
                          <option value="encaminhado">Encaminhado</option>
                          <option value="em_execucao">Em execução</option>
                          <option value="concluido">Concluído</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Resposta visível no acompanhamento público..."
                          value={reqNotes[req.protocolCode] ?? req.managerNotes ?? ''}
                          onChange={(e) =>
                            setReqNotes((prev) => ({
                              ...prev,
                              [req.protocolCode]: e.target.value,
                            }))
                          }
                          className="flex-1 border border-[#CBE2DE] bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await updateCitizenRequestStatus(req.protocolCode, {
                              status: reqStatusMap[req.protocolCode] || req.status,
                              assignedDepartment: 'Atendimento do Portal',
                              managerNotes:
                                reqNotes[req.protocolCode] ?? req.managerNotes ?? 'Em atendimento.',
                            });
                            await refreshStaffBundle();
                            notify(`Protocolo ${req.protocolCode} atualizado!`);
                          }}
                          className="px-4 py-1.5 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white border border-[#CBE2DE] p-5 space-y-3">
                <h4 className="font-semibold text-[#10241D]">Mensagens de Contato</h4>
                {(bundle?.contactMessages || []).length === 0 ? (
                  <p className="text-sm text-[#436157]">Nenhuma mensagem recebida.</p>
                ) : (
                  (bundle?.contactMessages || []).map((msg) => (
                    <div
                      key={msg.id}
                      className="border border-[#CBE2DE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold">
                          {msg.senderName} ({msg.senderEmail}) — {msg.subject}
                        </p>
                        <p className="text-sm text-[#436157] mt-1">{msg.message}</p>
                      </div>
                      {msg.status === 'novo' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await markContactMessageReplied(msg.id);
                            await refreshStaffBundle();
                            notify('Mensagem marcada como respondida.');
                          }}
                          className="px-3.5 py-2 bg-[#0284C7] text-white text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          Marcar respondida
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-[#15803D] shrink-0">
                          Respondida
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: ARQUIVOS / BIBLIOTECA */}
          {activeTab === 'media' && <AdminMediaLibraryTab onFeedback={notify} />}

          {/* TAB: APARÊNCIA */}
          {activeTab === 'appearance' && canManageAppearanceAndAudit && (
            <div className="bg-white border border-[#CBE2DE] p-5 space-y-5 text-sm">
              <div>
                <h3 className="text-base font-semibold text-[#10241D]">
                  Contraste e transparência das fotos de capa
                </h3>
                <p className="text-xs text-[#436157] mt-1">
                  Ajuste para deixar os textos sempre fáceis de ler sobre as imagens.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { key: 'heroOverlayOpacity', label: 'Sombra principal da capa (%)' },
                  { key: 'heroSideOverlayOpacity', label: 'Sombra lateral da capa (%)' },
                  { key: 'heroImageOpacity', label: 'Nitidez da foto da capa (%)' },
                  { key: 'heroBadgeOpacity', label: 'Fundo do selo da capa (%)' },
                  { key: 'headerOpacity', label: 'Fundo do topo do site (%)' },
                  { key: 'mediaOverlayOpacity', label: 'Contraste nos cartões de foto (%)' },
                ].map((ctrl) => {
                  const val = appearanceDraft[ctrl.key as keyof SiteAppearanceSettings] as number;
                  return (
                    <div key={ctrl.key} className="bg-[#F7FBF9] border border-[#CBE2DE] p-3.5">
                      <div className="flex justify-between text-xs font-semibold mb-2">
                        <span>{ctrl.label}</span>
                        <span>{val}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={val}
                        onChange={(e) => {
                          const next = clampAppearanceSettings({
                            ...appearanceDraft,
                            [ctrl.key]: Number(e.target.value),
                          });
                          setAppearanceDraft(next);
                          onPreviewAppearance(next);
                        }}
                        className="w-full accent-[#0284C7]"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#CBE2DE]">
                <button
                  type="button"
                  onClick={() => {
                    setAppearanceDraft(DEFAULT_APPEARANCE_SETTINGS);
                    onPreviewAppearance(DEFAULT_APPEARANCE_SETTINGS);
                  }}
                  className="px-4 py-2 border border-[#CBE2DE] text-xs font-semibold cursor-pointer"
                >
                  Voltar ao padrão
                </button>
                <button
                  type="button"
                  disabled={savingAppearance}
                  onClick={() => void handleSaveAppearance()}
                  className="px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                >
                  {savingAppearance ? 'Salvando...' : 'Salvar Aparência'}
                </button>
              </div>
            </div>
          )}

          {/* TAB: HISTÓRICO & SUPORTE */}
          {activeTab === 'history' && (
            <AdminSupportHistoryTab
              canViewAudit={canManageAppearanceAndAudit}
              onRestoredSetting={onPortalDataChanged}
              onFeedback={notify}
            />
          )}

          {/* TAB: MINHA CONTA (TROCAR SENHA & SESSÕES) */}
          {activeTab === 'account' && (
            <div className="space-y-6 text-sm">
              <form
                onSubmit={handleChangePassword}
                className="bg-white border border-[#CBE2DE] p-5 space-y-4 max-w-xl"
              >
                <div className="flex items-center gap-2 font-semibold text-[#10241D]">
                  <KeyRound className="w-5 h-5 text-[#0284C7]" />
                  <span>Trocar minha senha</span>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Senha atual</label>
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Nova senha (mínimo 8 caracteres)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Confirmar nova senha</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="w-full border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={changingPw}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{changingPw ? 'Atualizando...' : 'Atualizar senha'}</span>
                </button>
              </form>

              <div className="bg-white border border-[#CBE2DE] p-5 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-[#10241D]">
                  <MonitorSmartphone className="w-5 h-5 text-[#0284C7]" />
                  <span>Dispositivos conectados na minha conta ({mySessions.length})</span>
                </div>
                <div className="divide-y divide-[#CBE2DE]">
                  {mySessions.map((s) => (
                    <div
                      key={s.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-medium text-[#10241D]">
                          {s.isCurrent ? 'Este navegador (sessão atual)' : 'Outro acesso ativo'}
                        </p>
                        <p className="text-xs text-[#436157]">
                          IP {s.ipAddress || 'n/d'} · Último uso{' '}
                          {new Date(s.lastSeenAt).toLocaleString('pt-BR', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </p>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeMySession(s.id)}
                          className="px-3 py-1.5 border border-[#FED7AA] text-[#9A3412] text-xs font-semibold cursor-pointer"
                        >
                          Desconectar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: PAINEL TÉCNICO DO PROVEDOR (EXCLUSIVO provider_admin) */}
          {activeTab === 'provider' && isProvider && (
            <AdminProviderTab
              activeSiteId={activeSiteId}
              activeSupportReason={activeSupportReason}
              onSwitchSite={onSwitchSite}
              onFeedback={notify}
            />
          )}
        </div>
      </div>
    </div>
  );
}
