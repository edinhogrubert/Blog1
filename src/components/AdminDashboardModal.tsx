import { signInWithPopup, signOut } from 'firebase/auth';
import {
  BarChart3,
  BellPlus,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Database,
  FilePlus2,
  History,
  LogIn,
  LogOut,
  Mail,
  Pencil,
  RotateCcw,
  Server,
  Shield,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminInfrastructureTab } from './AdminInfrastructureTab';
import { SENATOR_PORTRAIT_URL } from '../data/seedData';
import {
  clampAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  getHeaderBgClass,
  getHeroBadgeBgClass,
  getOpacityClass,
} from '../lib/appearance';
import { auth, BOOTSTRAP_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import { normalizeVisualBuilderConfig } from '../lib/visualBuilder';
import {
  createAmendment,
  createArticle,
  createProposal,
  createPublicDocument,
  createPublicWork,
  createServiceAlert,
  markContactMessageReplied,
  publishNewsletterEdition,
  removeDocument,
  saveSiteAppearance,
  seedInitialDatabaseIfEmpty,
  subscribeStaffCollection,
  subscribeUserProfiles,
  updateAmendment,
  updateCitizenRequestStatus,
  updateProposal,
  updateUserRole,
} from '../services/portalService';
import type {
  Amendment,
  AmendmentArea,
  AmendmentStatus,
  Article,
  ArticleCategory,
  CitizenRequest,
  CommentItem,
  ContactMessage,
  EngagementEvent,
  InterventionType,
  NewsletterEdition,
  NewsletterSubscriber,
  Proposal,
  ProposalAxis,
  ProposalStatus,
  PublicDocument,
  PublicWork,
  RequestStatus,
  SatisfactionRating,
  ServiceAlert,
  SiteAppearanceSettings,
  UserProfile,
  VisualBuilderConfig,
} from '../types/portal';

interface SettingRevisionItem {
  id: number;
  settingKey: string;
  summary: string;
  actorEmail: string;
  createdAt: string;
}

interface PgMetricsSnapshot {
  views: number;
  shares: number;
  searches: number;
  totalEvents: number;
  recentEvents: Array<{
    id: number;
    eventType: string;
    targetId: string;
    channel: string;
    municipality: string;
    createdAt: string;
  }>;
}

const PLAIN_REQUEST_TEMPLATES = [
  { label: 'Trocar foto da capa', text: 'Trocar a foto do 01 (Foto principal da capa) por esta foto que enviei.' },
  { label: 'Alterar frase principal', text: 'Trocar o texto do 02 (Título principal da capa) por: "..."' },
  { label: 'Esconder / mostrar bloco', text: 'Esconder o 06 (Selo inferior direito da capa) e mostrar prévia antes de publicar.' },
  { label: 'Nova foto comunitária', text: 'Trocar a foto do 10 (Foto da roda de escuta) e atualizar o texto do 11.' },
];

interface AdminDashboardModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  localToken: string | null;
  localUser: UserProfile | null;
  onLocalAuthSuccess: (token: string, user: UserProfile) => void;
  onLocalLogout: () => void;
  onSavedAppearance: (settings: SiteAppearanceSettings) => void;
  onRestoredVisualConfig?: (config: VisualBuilderConfig) => void;
  onOpenVisualEditor?: () => void;
  articles: Article[];
  proposals: Proposal[];
  amendments: Amendment[];
  works: PublicWork[];
  documents: PublicDocument[];
  comments: CommentItem[];
  ratings: SatisfactionRating[];
  alerts: ServiceAlert[];
  newsletterEditions: NewsletterEdition[];
  municipalities: string[];
  appearance: SiteAppearanceSettings;
  onPreviewAppearance: (settings: SiteAppearanceSettings | null) => void;
}

type AdminTab =
  | 'metrics'
  | 'history'
  | 'appearance'
  | 'requests'
  | 'cms'
  | 'alerts_newsletter'
  | 'team'
  | 'infrastructure';

export function AdminDashboardModal({
  open,
  onClose,
  userProfile,
  localToken,
  localUser,
  onLocalAuthSuccess,
  onLocalLogout,
  onSavedAppearance,
  onRestoredVisualConfig,
  onOpenVisualEditor,
  articles,
  proposals,
  amendments,
  works,
  documents,
  comments,
  ratings,
  alerts,
  newsletterEditions,
  municipalities,
  appearance,
  onPreviewAppearance,
}: AdminDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('metrics');
  const [authError, setAuthError] = useState('');
  const [seedingMsg, setSeedingMsg] = useState('');

  // Local PostgreSQL password auth form state (token & user are lifted to App.tsx)
  const [localStatus, setLocalStatus] = useState<{
    initialized: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);
  const [localEmail, setLocalEmail] = useState('');
  const [localName, setLocalName] = useState('');
  const [localPassword, setLocalPassword] = useState('');
  const [localBusy, setLocalBusy] = useState(false);

  // Appearance / Transparency draft state
  const [draftAppearance, setDraftAppearance] = useState<SiteAppearanceSettings>(appearance);
  const [savingAppearance, setSavingAppearance] = useState(false);

  // Live PostgreSQL metrics & History/Undo revisions
  const [pgMetrics, setPgMetrics] = useState<PgMetricsSnapshot | null>(null);
  const [revisions, setRevisions] = useState<SettingRevisionItem[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<number | null>(null);
  const [copiedTemplateIdx, setCopiedTemplateIdx] = useState<number | null>(null);

  // Staff-only realtime collections
  const [citizenRequests, setCitizenRequests] = useState<CitizenRequest[]>([]);
  const [engagementEvents, setEngagementEvents] = useState<EngagementEvent[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [portalUsers, setPortalUsers] = useState<UserProfile[]>([]);

  // Request editor state
  const [reqFilterStatus, setReqFilterStatus] = useState<string>('todos');
  const [editingRequest, setEditingRequest] = useState<CitizenRequest | null>(null);
  const [editStatus, setEditStatus] = useState<RequestStatus>('em_analise');
  const [editDept, setEditDept] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // CMS quick forms
  const [cmsSection, setCmsSection] = useState<'article' | 'work' | 'proposal' | 'amendment' | 'document'>('article');
  const [artTitle, setArtTitle] = useState('');
  const [artSub, setArtSub] = useState('');
  const [artCat, setArtCat] = useState<ArticleCategory>('Comunidade');
  const [artMun, setArtMun] = useState(municipalities[0] || 'Crissiumal');
  const [artNeighborhood, setArtNeighborhood] = useState('');
  const [artBody, setArtBody] = useState('');

  const [workTitle, setWorkTitle] = useState('');
  const [workMun, setWorkMun] = useState(municipalities[0] || 'Crissiumal');
  const [workNeighborhood, setWorkNeighborhood] = useState('');
  const [workType, setWorkType] = useState<InterventionType>('Pavimentação');
  const [workBudget, setWorkBudget] = useState('1200000');
  const [workProgress, setWorkProgress] = useState('35');
  const [workLat, setWorkLat] = useState('-27.4986');
  const [workLng, setWorkLng] = useState('-54.1011');
  const [workDesc, setWorkDesc] = useState('');

  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [propCode, setPropCode] = useState('');
  const [propTitle, setPropTitle] = useState('');
  const [propAxis, setPropAxis] = useState<ProposalAxis>('Desenvolvimento Regional');
  const [propStatus, setPropStatus] = useState<ProposalStatus>('Em Tramitação');
  const [propScope, setPropScope] = useState('Municípios Atendidos');
  const [propSummary, setPropSummary] = useState('');
  const [propMetric, setPropMetric] = useState('');

  const [editingAmendmentId, setEditingAmendmentId] = useState<string | null>(null);
  const [amNumber, setAmNumber] = useState('');
  const [amTitle, setAmTitle] = useState('');
  const [amMun, setAmMun] = useState(municipalities[0] || 'Crissiumal');
  const [amArea, setAmArea] = useState<AmendmentArea>('Infraestrutura');
  const [amYear, setAmYear] = useState('2026');
  const [amValue, setAmValue] = useState('1500000');
  const [amPaidValue, setAmPaidValue] = useState('0');
  const [amStatus, setAmStatus] = useState<AmendmentStatus>('Empenhada');
  const [amSourceCode, setAmSourceCode] = useState('SICONV-2026');

  const [docCode, setDocCode] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docSummary, setDocSummary] = useState('');

  // Alert & Newsletter form state
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMun, setAlertMun] = useState(municipalities[0] || 'Crissiumal');
  const [alertSeverity, setAlertSeverity] = useState<ServiceAlert['severity']>('Atenção');
  const [alertCategory, setAlertCategory] = useState<ServiceAlert['category']>('Defesa Civil e Chuvas');
  const [alertMsg, setAlertMsg] = useState('');

  const [nlSubject, setNlSubject] = useState('');
  const [nlHighlights, setNlHighlights] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState('');

  const effectiveUser = userProfile || localUser;

  const isAdmin =
    effectiveUser?.role === 'admin' ||
    effectiveUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  const isGestor = effectiveUser?.role === 'gestor';
  const isStaff = isAdmin || isGestor;

  useEffect(() => {
    if (open) {
      setDraftAppearance(appearance);
      if (!effectiveUser) {
        fetch('/api/auth/local/status')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && typeof d.initialized === 'boolean') {
              setLocalStatus(d);
            }
          })
          .catch(() => {
            // Optional fallback when offline
          });
      }
    }
  }, [open, appearance, effectiveUser]);

  const getStaffAuthHeader = useCallback(async (): Promise<string | null> => {
    if (localToken) return `Bearer ${localToken}`;
    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        return `Bearer ${token}`;
      } catch {
        return null;
      }
    }
    return null;
  }, [localToken]);

  // Prevent gestor accounts from ever landing on an admin-only blank tab
  useEffect(() => {
    if (open && isStaff && !isAdmin && !['metrics', 'requests', 'history'].includes(activeTab)) {
      setActiveTab('metrics');
    }
  }, [open, isStaff, isAdmin, activeTab]);

  // Fetch live PostgreSQL metrics (100% free on self-hosted VM)
  useEffect(() => {
    if (!open || !isStaff) return;
    let cancelled = false;
    (async () => {
      const authHeader = await getStaffAuthHeader();
      if (!authHeader || cancelled) return;
      try {
        const res = await fetch('/api/admin/metrics', {
          headers: { Authorization: authHeader },
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as PgMetricsSnapshot;
          setPgMetrics(data);
        }
      } catch {
        // Ignore transient network failures
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, isStaff, activeTab, getStaffAuthHeader]);

  // Fetch recent history snapshots for 1-click Undo
  const loadRevisions = useCallback(async () => {
    const authHeader = await getStaffAuthHeader();
    if (!authHeader) return;
    setLoadingRevisions(true);
    try {
      const res = await fetch('/api/site-settings/history', {
        headers: { Authorization: authHeader },
      });
      if (res.ok) {
        const data = (await res.json()) as { revisions?: SettingRevisionItem[] };
        setRevisions(Array.isArray(data.revisions) ? data.revisions : []);
      }
    } catch {
      // Ignore transient network failures
    } finally {
      setLoadingRevisions(false);
    }
  }, [getStaffAuthHeader]);

  useEffect(() => {
    if (open && isStaff && activeTab === 'history') {
      void loadRevisions();
    }
  }, [open, isStaff, activeTab, loadRevisions]);

  useEffect(() => {
    if (!open || !isStaff || !userProfile) return;

    const unsubs = [
      subscribeStaffCollection<CitizenRequest>('citizenRequests', setCitizenRequests),
      subscribeStaffCollection<EngagementEvent>('engagementEvents', setEngagementEvents),
    ];

    if (isAdmin) {
      unsubs.push(
        subscribeStaffCollection<NewsletterSubscriber>('newsletterSubscribers', setSubscribers),
        subscribeStaffCollection<ContactMessage>('contactMessages', setContactMessages),
        subscribeUserProfiles(setPortalUsers)
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [open, isStaff, isAdmin, userProfile]);

  const metrics = useMemo(() => {
    const fsViews = engagementEvents.filter((e) => e.eventType === 'article_view').length;
    const fsShares = engagementEvents.filter((e) => e.eventType === 'social_share').length;
    const fsSearches = engagementEvents.filter((e) => e.eventType === 'search_query').length;
    const views = Math.max(fsViews, pgMetrics?.views ?? 0);
    const shares = Math.max(fsShares, pgMetrics?.shares ?? 0);
    const searches = Math.max(fsSearches, pgMetrics?.searches ?? 0);
    const avgSatisfaction =
      ratings.length > 0
        ? (ratings.reduce((acc, r) => acc + r.score, 0) / ratings.length).toFixed(2)
        : '—';
    const openRequests = citizenRequests.filter((r) => r.status !== 'concluido').length;
    const closedRequests = citizenRequests.filter((r) => r.status === 'concluido').length;

    return {
      views,
      shares,
      searches,
      avgSatisfaction,
      openRequests,
      closedRequests,
      totalSubscribers: subscribers.length,
    };
  }, [engagementEvents, pgMetrics, ratings, citizenRequests, subscribers]);

  const displayEngagementEvents = useMemo(() => {
    if (engagementEvents.length > 0) {
      return engagementEvents.slice(0, 12).map((evt) => ({
        key: evt.id,
        eventType: evt.eventType,
        targetId: evt.targetId,
        meta: evt.channel || evt.municipality || 'Portal',
      }));
    }
    return (pgMetrics?.recentEvents || []).slice(0, 12).map((evt) => ({
      key: String(evt.id),
      eventType: evt.eventType,
      targetId: evt.targetId,
      meta: evt.channel || evt.municipality || 'Portal',
    }));
  }, [engagementEvents, pgMetrics]);

  const scopedRequests = useMemo(() => {
    return citizenRequests.filter((r) => {
      if (
        isGestor &&
        !isAdmin &&
        effectiveUser?.municipality &&
        municipalities.includes(effectiveUser.municipality) &&
        r.municipality !== effectiveUser.municipality
      ) {
        return false;
      }
      if (reqFilterStatus !== 'todos' && r.status !== reqFilterStatus) return false;
      return true;
    });
  }, [citizenRequests, isGestor, isAdmin, effectiveUser, municipalities, reqFilterStatus]);

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Não foi possível concluir o login com Google.'
      );
    }
  };

  const handleLocalAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLocalBusy(true);
    try {
      const isSetupMode = localStatus !== null && !localStatus.initialized;
      const endpoint = isSetupMode ? '/api/auth/local/setup' : '/api/auth/local/login';
      const payload = isSetupMode
        ? { email: localEmail, displayName: localName || 'Administrador', password: localPassword }
        : { email: localEmail, password: localPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Falha na autenticação.');
      }
      onLocalAuthSuccess(data.token, data.user);
      setLocalPassword('');
      setActiveTab('metrics');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setLocalBusy(false);
    }
  };

  const handleRollbackRevision = async (rev: SettingRevisionItem) => {
    const authHeader = await getStaffAuthHeader();
    if (!authHeader) return;
    setRollingBackId(rev.id);
    try {
      const res = await fetch(`/api/site-settings/rollback/${rev.id}`, {
        method: 'POST',
        headers: { Authorization: authHeader },
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        settingKey?: string;
        value?: Record<string, unknown>;
      };
      if (!res.ok || !data.value) {
        throw new Error(data.error || 'Não foi possível restaurar esta versão.');
      }

      if (data.settingKey === 'visual_builder') {
        onRestoredVisualConfig?.(normalizeVisualBuilderConfig(data.value));
      } else if (data.settingKey === 'appearance') {
        onSavedAppearance(clampAppearanceSettings(data.value as Partial<SiteAppearanceSettings>));
      }

      setFeedbackBanner('Versão restaurada com sucesso! O site já foi atualizado.');
      void loadRevisions();
    } catch (err) {
      setFeedbackBanner(err instanceof Error ? err.message : 'Erro ao restaurar versão.');
    } finally {
      setRollingBackId(null);
    }
  };

  const handleSeedDatabase = async () => {
    const inserted = await seedInitialDatabaseIfEmpty();
    setSeedingMsg(
      inserted > 0
        ? `${inserted} registros iniciais gravados no Firestore.`
        : 'O banco Firestore já possui conteúdo publicado.'
    );
  };

  const handleUpdateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRequest) return;
    await updateCitizenRequestStatus(editingRequest.protocolCode, {
      status: editStatus,
      assignedDepartment: editDept,
      managerNotes: editNotes,
    });
    setEditingRequest(null);
    setFeedbackBanner(`Protocolo ${editingRequest.protocolCode} atualizado em tempo real.`);
  };

  const handleCreateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    await createArticle({
      title: artTitle,
      subtitle: artSub,
      category: artCat,
      municipality: artMun,
      neighborhood: artNeighborhood || 'Centro',
      author: userProfile?.displayName || 'Redação Agro & Cidades',
      readTimeMinutes: Math.max(2, Math.ceil(artBody.split(/\s+/).length / 180)),
      featured: false,
      body: artBody,
      publishedAt: new Date().toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    });
    setArtTitle('');
    setArtSub('');
    setArtNeighborhood('');
    setArtBody('');
    setFeedbackBanner('Reportagem publicada imediatamente no jornal.');
  };

  const handleCreateWork = async (e: React.FormEvent) => {
    e.preventDefault();
    await createPublicWork({
      title: workTitle,
      municipality: workMun,
      neighborhood: workNeighborhood,
      interventionType: workType,
      status: 'Em Execução',
      progressPercent: Number(workProgress) || 0,
      budget: Number(workBudget) || 0,
      amendmentRef: 'EM-2026-4101',
      contractor: 'Secretaria Municipal de Obras',
      expectedCompletion: '2027',
      description: workDesc,
      lat: Number(workLat) || -25.44,
      lng: Number(workLng) || -49.27,
    });
    setWorkTitle('');
    setWorkNeighborhood('');
    setWorkDesc('');
    setFeedbackBanner('Obra adicionada ao mapa interativo.');
  };

  const handleCloseModal = () => {
    onPreviewAppearance(null);
    onClose();
  };

  const updateDraftAppearance = (patch: Partial<SiteAppearanceSettings>) => {
    const next = { ...draftAppearance, ...patch };
    setDraftAppearance(next);
    onPreviewAppearance(next);
  };

  const applyAppearancePreset = (preset: SiteAppearanceSettings) => {
    setDraftAppearance(preset);
    onPreviewAppearance(preset);
  };

  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAppearance(true);
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        await saveSiteAppearance(draftAppearance);
        try {
          const idToken = await currentUser.getIdToken();
          await fetch('/api/site-settings/appearance', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ appearance: draftAppearance }),
          });
        } catch {
          // Firestore persistence already succeeded
        }
      } else if (localToken) {
        const res = await fetch('/api/site-settings/appearance', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localToken}`,
          },
          body: JSON.stringify({ appearance: draftAppearance }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao salvar transparências no servidor.');
        }
      } else {
        throw new Error('Faça login como administrador para salvar as transparências.');
      }

      onSavedAppearance(draftAppearance);
      onPreviewAppearance(null);
      setFeedbackBanner('Transparências e aparência do portal salvas e aplicadas em tempo real.');
    } catch (err) {
      setFeedbackBanner(err instanceof Error ? err.message : 'Erro ao salvar aparência.');
    } finally {
      setSavingAppearance(false);
    }
  };

  const resetProposalForm = () => {
    setEditingProposalId(null);
    setPropCode('');
    setPropTitle('');
    setPropAxis('Desenvolvimento Regional');
    setPropStatus('Em Tramitação');
    setPropScope('Municípios Atendidos');
    setPropSummary('');
    setPropMetric('');
  };

  const handleSaveProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProposalId) {
      await updateProposal(editingProposalId, {
        code: propCode,
        title: propTitle,
        axis: propAxis,
        status: propStatus,
        municipalityScope: propScope || 'Municípios Atendidos',
        summary: propSummary,
        impactMetric: propMetric || 'Em acompanhamento regional',
      });
      resetProposalForm();
      setFeedbackBanner('Palestra/proposta atualizada em tempo real.');
      return;
    }
    await createProposal({
      code: propCode,
      title: propTitle,
      axis: propAxis,
      status: propStatus,
      municipalityScope: propScope || 'Municípios Atendidos',
      summary: propSummary,
      impactMetric: propMetric || 'Em acompanhamento regional',
    });
    resetProposalForm();
    setFeedbackBanner('Proposta adicionada ao portfólio.');
  };

  const resetAmendmentForm = () => {
    setEditingAmendmentId(null);
    setAmNumber('');
    setAmTitle('');
    setAmMun(municipalities[0] || 'Crissiumal');
    setAmArea('Infraestrutura');
    setAmYear('2026');
    setAmValue('1500000');
    setAmPaidValue('0');
    setAmStatus('Empenhada');
    setAmSourceCode('SICONV-2026');
  };

  const handleSaveAmendment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAmendmentId) {
      await updateAmendment(editingAmendmentId, {
        number: amNumber,
        title: amTitle,
        municipality: amMun,
        area: amArea,
        year: Number(amYear) || 2026,
        allocatedValue: Number(amValue) || 0,
        paidValue: Number(amPaidValue) || 0,
        status: amStatus,
        federalSourceCode: amSourceCode,
      });
      resetAmendmentForm();
      setFeedbackBanner('Emenda atualizada no painel de transparência.');
      return;
    }
    await createAmendment({
      number: amNumber,
      title: amTitle,
      municipality: amMun,
      area: amArea,
      year: Number(amYear) || 2026,
      allocatedValue: Number(amValue) || 0,
      paidValue: Number(amPaidValue) || 0,
      status: amStatus,
      federalSourceCode: amSourceCode || 'SICONV-2026',
    });
    resetAmendmentForm();
    setFeedbackBanner('Emenda registrada no painel de transparência.');
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await createPublicDocument({
      code: docCode,
      title: docTitle,
      category: 'Prestação de Contas',
      year: 2026,
      summary: docSummary,
      fileUrl: 'https://www12.senado.leg.br/transparencia',
    });
    setDocCode('');
    setDocTitle('');
    setDocSummary('');
    setFeedbackBanner('Documento publicado no acervo oficial.');
  };

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    await createServiceAlert({
      title: alertTitle,
      municipality: alertMun,
      severity: alertSeverity,
      category: alertCategory,
      message: alertMsg,
      active: true,
    });
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(`${alertSeverity} · ${alertMun}`, {
        body: `${alertTitle}: ${alertMsg}`,
      });
    }
    setAlertTitle('');
    setAlertMsg('');
    setFeedbackBanner('Alerta de serviço público publicado em tempo real.');
  };

  const handleSendNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    await publishNewsletterEdition({
      editionNumber: (newsletterEditions[0]?.editionNumber ?? 42) + 1,
      subject: nlSubject,
      highlights: nlHighlights,
      recipientCount: subscribers.filter((s) => s.active).length,
      sentByEmail: effectiveUser?.email || BOOTSTRAP_ADMIN_EMAIL,
    });
    setNlSubject('');
    setNlHighlights('');
    setFeedbackBanner('Edição semanal da newsletter registrada e disparada.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Painel Administrativo e de Gestores Municipais"
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#FBF9F5] border border-[#DFD9CE] w-full max-w-6xl min-h-[82vh] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="bg-white border-b border-[#DFD9CE] px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-[#14532D]" />
            <div>
              <h2 className="text-lg font-display font-semibold text-[#1C1917]">
                Painel Administrativo &amp; Gestores Municipais
              </h2>
              {effectiveUser && (
                <p className="text-xs text-[#57534E]">
                  {effectiveUser.displayName} ({effectiveUser.email}) · Perfil:{' '}
                  <strong className="uppercase">{effectiveUser.role}</strong>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isStaff && onOpenVisualEditor && (
              <button
                type="button"
                onClick={() => {
                  onPreviewAppearance(null);
                  onOpenVisualEditor();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Editar Site Visualmente</span>
                <span className="sm:hidden">Editar Site</span>
              </button>
            )}
            {effectiveUser && (
              <button
                type="button"
                onClick={() => {
                  onLocalLogout();
                  if (userProfile) {
                    void signOut(auth);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DFD9CE] text-xs font-medium text-[#1C1917] hover:border-[#9A3412] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Fechar painel"
              className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {!effectiveUser ? (
          <div className="flex-1 flex items-center justify-center p-6 sm:p-8 overflow-y-auto">
            <div className="max-w-md w-full bg-white border border-[#CBE2DE] p-6 sm:p-8 space-y-5">
              <div className="text-center">
                <Shield className="w-8 h-8 text-[#0284C7] mx-auto mb-3" />
                <h3 className="text-2xl font-display font-semibold text-[#10241D] mb-2">
                  Acesso Restrito à Coordenação &amp; Gestores
                </h3>
                <p className="text-sm text-[#436157] leading-relaxed">
                  Entre com sua conta Google institucional ou utilize sua senha protegida no
                  PostgreSQL para gerenciar o portal.
                </p>
              </div>

              {authError && (
                <p className="text-xs text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-center">
                  {authError}
                </p>
              )}

              <button
                type="button"
                onClick={handleGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Entrar com Google
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#CBE2DE]" />
                <span className="shrink-0 mx-3 text-[11px] uppercase tracking-wider text-[#436157]">
                  {localStatus && !localStatus.initialized
                    ? 'Criar Senha Inicial (PostgreSQL)'
                    : 'Ou entrar com E-mail e Senha'}
                </span>
                <div className="flex-grow border-t border-[#CBE2DE]" />
              </div>

              <form onSubmit={handleLocalAuthSubmit} className="space-y-3 text-left">
                {localStatus && !localStatus.initialized && (
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Seu nome completo"
                    value={localName}
                    onChange={(e) => setLocalName(e.target.value)}
                    className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
                  />
                )}
                <input
                  type="email"
                  required
                  placeholder="E-mail do gestor ou administrador"
                  value={localEmail}
                  onChange={(e) => setLocalEmail(e.target.value)}
                  className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder={
                    localStatus && !localStatus.initialized
                      ? 'Defina a senha forte (mín. 8 caracteres)'
                      : 'Sua senha'
                  }
                  value={localPassword}
                  onChange={(e) => setLocalPassword(e.target.value)}
                  className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={localBusy}
                  className="w-full px-4 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {localBusy
                    ? 'Validando...'
                    : localStatus && !localStatus.initialized
                    ? 'Definir Primeira Senha de Administrador'
                    : 'Entrar com E-mail e Senha'}
                </button>
              </form>
            </div>
          </div>
        ) : !isStaff ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-md w-full bg-white border border-[#CBE2DE] p-8 text-center">
              <h3 className="text-xl font-display font-semibold text-[#10241D] mb-2">
                Conta Autenticada como Cidadão
              </h3>
              <p className="text-sm text-[#436157] leading-relaxed mb-4">
                Seu e-mail (<strong>{effectiveUser.email}</strong>) ainda não possui permissão de
                Administrador ou Gestor Municipal. Solicite à coordenação do portal a liberação do
                seu perfil na aba Equipe.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold cursor-pointer"
              >
                Voltar ao Portal Público
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
            {/* Sidebar Navigation */}
            <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#DFD9CE] p-4 flex lg:flex-col gap-1 overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('metrics')}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  activeTab === 'metrics'
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#1C1917] hover:bg-[#F3EFE8]'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                Métricas em Tempo Real
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  activeTab === 'requests'
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#1C1917] hover:bg-[#F3EFE8]'
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                Atendimentos ({scopedRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[#1C1917] hover:bg-[#F0F9FF]'
                }`}
              >
                <History className="w-4 h-4" />
                Histórico &amp; Desfazer
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('appearance')}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      activeTab === 'appearance'
                        ? 'bg-[#0284C7] text-white'
                        : 'text-[#1C1917] hover:bg-[#F0F9FF]'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    Transparências &amp; Visual
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('cms')}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      activeTab === 'cms'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#1C1917] hover:bg-[#F3EFE8]'
                    }`}
                  >
                    <FilePlus2 className="w-4 h-4" />
                    Conteúdo &amp; Obras
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('alerts_newsletter')}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      activeTab === 'alerts_newsletter'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#1C1917] hover:bg-[#F3EFE8]'
                    }`}
                  >
                    <BellPlus className="w-4 h-4" />
                    Alertas, Newsletter &amp; Inbox
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('team')}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      activeTab === 'team'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#1C1917] hover:bg-[#F3EFE8]'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Gestores &amp; Permissões
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('infrastructure')}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      activeTab === 'infrastructure'
                        ? 'bg-[#0284C7] text-white'
                        : 'text-[#1C1917] hover:bg-[#F0F9FF]'
                    }`}
                  >
                    <Server className="w-4 h-4" />
                    Senhas, Subdomínios &amp; Deploy
                  </button>
                </>
              )}

              {isAdmin && (
                <div className="lg:mt-auto pt-3 lg:border-t border-[#DFD9CE]">
                  <button
                    type="button"
                    onClick={handleSeedDatabase}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#F3EFE8] border border-[#DFD9CE] text-xs font-medium text-[#1C1917] hover:border-[#14532D] cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Sincronizar Base Inicial
                  </button>
                  {seedingMsg && <p className="text-[11px] text-[#14532D] mt-2">{seedingMsg}</p>}
                </div>
              )}
            </aside>

            {/* Main Viewport */}
            <div className="flex-1 p-6 overflow-y-auto space-y-6">
              {feedbackBanner && (
                <div className="p-3 bg-white border border-[#14532D] text-xs text-[#14532D] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    {feedbackBanner}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFeedbackBanner('')}
                    className="underline cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              )}

              {/* Tab 1: Real-time Metrics */}
              {activeTab === 'metrics' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-2xl font-display font-semibold text-[#1C1917]">
                      Relatórios de Engajamento em Tempo Real
                    </h3>
                    <p className="text-xs text-[#57534E]">
                      Indicadores consolidados ao vivo a partir das leituras, compartilhamentos e
                      buscas no portal.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-[#DFD9CE] p-4">
                      <span className="text-xs text-[#57534E]">Leituras de Pautas</span>
                      <p className="font-mono-tabular text-2xl font-semibold text-[#1C1917] mt-1">
                        {metrics.views}
                      </p>
                    </div>
                    <div className="bg-white border border-[#DFD9CE] p-4">
                      <span className="text-xs text-[#57534E]">Compartilhamentos Sociais</span>
                      <p className="font-mono-tabular text-2xl font-semibold text-[#14532D] mt-1">
                        {metrics.shares}
                      </p>
                    </div>
                    <div className="bg-white border border-[#DFD9CE] p-4">
                      <span className="text-xs text-[#57534E]">Satisfação Média</span>
                      <p className="font-mono-tabular text-2xl font-semibold text-[#14532D] mt-1">
                        {metrics.avgSatisfaction} / 5
                      </p>
                    </div>
                    <div className="bg-white border border-[#DFD9CE] p-4">
                      <span className="text-xs text-[#57534E]">Buscas / Chamados Abertos</span>
                      <p className="font-mono-tabular text-2xl font-semibold text-[#1C1917] mt-1">
                        {metrics.searches} / {metrics.openRequests}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white border border-[#DFD9CE] p-5">
                      <h4 className="text-sm font-semibold text-[#1C1917] mb-3">
                        Inventário Publicado no Portal (Sincronizado com o Site Público)
                      </h4>
                      <dl className="space-y-2 text-xs font-mono-tabular">
                        <div className="flex justify-between py-1 border-b border-[#DFD9CE]">
                          <dt className="font-sans text-[#57534E]">Notícias no Jornal</dt>
                          <dd className="font-semibold">{articles.length}</dd>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#DFD9CE]">
                          <dt className="font-sans text-[#57534E]">Eixos / Palestras</dt>
                          <dd className="font-semibold">{proposals.length}</dd>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#DFD9CE]">
                          <dt className="font-sans text-[#57534E]">Obras no Mapa</dt>
                          <dd className="font-semibold">{works.length}</dd>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#DFD9CE]">
                          <dt className="font-sans text-[#57534E]">Emendas cadastradas</dt>
                          <dd className="font-semibold">{amendments.length}</dd>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#DFD9CE]">
                          <dt className="font-sans text-[#57534E]">Cadernos &amp; Documentos</dt>
                          <dd className="font-semibold">{documents.length}</dd>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#DFD9CE]">
                          <dt className="font-sans text-[#57534E]">Comentários cidadãos</dt>
                          <dd className="font-semibold">{comments.length}</dd>
                        </div>
                        <div className="flex justify-between py-1">
                          <dt className="font-sans text-[#57534E]">Assinantes da Newsletter</dt>
                          <dd className="font-semibold">{metrics.totalSubscribers}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="bg-white border border-[#DFD9CE] p-5">
                      <h4 className="text-sm font-semibold text-[#1C1917] mb-3">
                        Últimos Eventos de Engajamento
                      </h4>
                      <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
                        {displayEngagementEvents.length === 0 ? (
                          <p className="text-[#57534E]">
                            Eventos de leitura, compartilhamento e busca aparecerão aqui em tempo
                            real assim que visitantes navegarem pelo portal.
                          </p>
                        ) : (
                          displayEngagementEvents.map((evt) => (
                            <div
                              key={evt.key}
                              className="flex items-center justify-between py-1 border-b border-[#DFD9CE]"
                            >
                              <span className="font-medium text-[#1C1917]">
                                {evt.eventType} · {evt.targetId}
                              </span>
                              <span className="text-[#57534E]">{evt.meta}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 1A: History & 1-Click Undo */}
              {activeTab === 'history' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h3 className="text-2xl font-display font-semibold text-[#10241D]">
                        Histórico de Mudanças &amp; Desfazer em 1 Clique
                      </h3>
                      <p className="text-xs text-[#436157] mt-1">
                        Cada alteração visual ou de transparência salva uma cópia de segurança
                        automática no PostgreSQL. Clique em “Voltar esta versão” a qualquer momento.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadRevisions()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#CBE2DE] text-xs font-semibold text-[#10241D] hover:border-[#0284C7] cursor-pointer self-start sm:self-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Atualizar Lista
                    </button>
                  </div>

                  {/* Plain-language Request Templates */}
                  <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-4 space-y-3">
                    <p className="text-xs font-semibold text-[#0369A1]">
                      Modelos de Pedido em Linguagem Simples (1 clique para copiar)
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {PLAIN_REQUEST_TEMPLATES.map((tpl, idx) => {
                        const copied = copiedTemplateIdx === idx;
                        return (
                          <div
                            key={tpl.label}
                            className="bg-white border border-[#BAE6FD] p-3 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#10241D]">{tpl.label}</p>
                              <p className="text-[11px] text-[#436157] mt-0.5">{tpl.text}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                  void navigator.clipboard.writeText(tpl.text);
                                }
                                setCopiedTemplateIdx(idx);
                                setTimeout(() => setCopiedTemplateIdx(null), 1800);
                              }}
                              className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                copied
                                  ? 'bg-[#15803D] text-white'
                                  : 'bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD] hover:bg-[#0284C7] hover:text-white'
                              }`}
                            >
                              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copied ? 'Copiado' : 'Copiar'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Saved Versions Timeline */}
                  <div className="bg-white border border-[#CBE2DE] p-5 space-y-3">
                    <h4 className="text-sm font-semibold text-[#10241D]">
                      Versões Salvas Recentemente ({revisions.length})
                    </h4>
                    {loadingRevisions ? (
                      <p className="text-xs text-[#436157] py-4">Carregando histórico...</p>
                    ) : revisions.length === 0 ? (
                      <p className="text-xs text-[#436157] py-4">
                        Nenhuma versão salva registrada ainda. Assim que você salvar alterações no
                        Modo Editar Site ou nas Transparências, elas aparecerão aqui para restauração
                        rápida.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#CBE2DE]">
                        {revisions.map((rev) => {
                          const isVisual = rev.settingKey === 'visual_builder';
                          const dateStr = new Date(rev.createdAt).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          return (
                            <div
                              key={rev.id}
                              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                      isVisual
                                        ? 'bg-[#E0F2FE] text-[#0369A1]'
                                        : 'bg-[#DCFCE7] text-[#15803D]'
                                    }`}
                                  >
                                    {isVisual ? 'Layout & Textos' : 'Transparências'}
                                  </span>
                                  <span className="font-semibold text-[#10241D]">{rev.summary}</span>
                                </div>
                                <p className="text-[11px] text-[#436157]">
                                  {dateStr} · por {rev.actorEmail}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={rollingBackId === rev.id}
                                onClick={() => void handleRollbackRevision(rev)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shrink-0 disabled:opacity-50 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                {rollingBackId === rev.id ? 'Restaurando...' : 'Voltar esta versão'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 1B: Visual Transparency & First-Section Overlay Controls */}
              {activeTab === 'appearance' && isAdmin && (
                <form onSubmit={handleSaveAppearance} className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h3 className="text-2xl font-display font-semibold text-[#10241D]">
                        Controle de Transparências &amp; Visual do Portal
                      </h3>
                      <p className="text-xs text-[#436157] mt-1">
                        Ajuste em tempo real a opacidade das camadas sobre a foto da primeira seção
                        (capa principal) e demais filtros visuais do site.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyAppearancePreset(DEFAULT_APPEARANCE_SETTINGS)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#CBE2DE] text-xs font-medium text-[#10241D] hover:border-[#0284C7] cursor-pointer self-start sm:self-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurar Padrão
                    </button>
                  </div>

                  {/* Live Preview of First Section (Hero) */}
                  <div className="bg-white border border-[#CBE2DE] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
                        Pré-visualização ao Vivo — Primeira Seção (Capa Principal)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          {
                            label: 'Sem Filtro (0%)',
                            preset: {
                              ...draftAppearance,
                              heroOverlayOpacity: 0,
                              heroSideOverlayOpacity: 0,
                              heroImageOpacity: 100,
                              heroBadgeOpacity: 40,
                            },
                          },
                          {
                            label: 'Suave (Foto Clara)',
                            preset: {
                              ...draftAppearance,
                              heroOverlayOpacity: 35,
                              heroSideOverlayOpacity: 35,
                              heroImageOpacity: 100,
                              heroBadgeOpacity: 50,
                            },
                          },
                          {
                            label: 'Equilibrado',
                            preset: DEFAULT_APPEARANCE_SETTINGS,
                          },
                          {
                            label: 'Alto Contraste',
                            preset: {
                              ...draftAppearance,
                              heroOverlayOpacity: 95,
                              heroSideOverlayOpacity: 95,
                              heroImageOpacity: 90,
                              heroBadgeOpacity: 90,
                            },
                          },
                        ].map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => applyAppearancePreset(item.preset)}
                            className="px-2.5 py-1 text-[11px] font-medium bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] hover:bg-[#0284C7] hover:text-white transition-colors cursor-pointer"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Simulated Header + First Section Hero */}
                    <div className="border border-[#CBE2DE] overflow-hidden">
                      <div
                        className={`px-4 py-2 border-b border-[#CBE2DE] flex items-center justify-between text-[11px] font-semibold text-[#10241D] ${getHeaderBgClass(
                          draftAppearance.headerOpacity
                        )}`}
                      >
                        <span className="font-display">Walter Luiz Heck</span>
                        <span className="text-[#436157] font-mono-tabular">
                          Menu Superior ({draftAppearance.headerOpacity}%)
                        </span>
                      </div>

                      <div className="relative h-56 sm:h-64 bg-[#064E3B] overflow-hidden text-white">
                        <img
                          src={SENATOR_PORTRAIT_URL}
                          alt="Prévia da capa principal"
                          referrerPolicy="no-referrer"
                          className={`absolute inset-0 w-full h-full object-cover object-[56%_16%] transition-opacity duration-200 ${getOpacityClass(
                            draftAppearance.heroImageOpacity
                          )}`}
                        />
                        <div
                          aria-hidden="true"
                          className={`absolute inset-0 bg-gradient-to-t from-[#064E3B] via-[#0369A1]/55 to-[#0369A1]/40 transition-opacity duration-200 ${getOpacityClass(
                            draftAppearance.heroOverlayOpacity
                          )}`}
                        />
                        <div
                          aria-hidden="true"
                          className={`absolute inset-0 bg-gradient-to-r from-[#075985] via-[#0369A1]/45 to-transparent transition-opacity duration-200 ${getOpacityClass(
                            draftAppearance.heroSideOverlayOpacity
                          )}`}
                        />
                        <div className="relative z-10 h-full p-4 sm:p-5 flex flex-col justify-between">
                          <div className="border-y border-white/35 py-1 flex justify-between text-[9px] uppercase tracking-wider text-white/95">
                            <span>Crissiumal – RS · Palestrante</span>
                            <span>+1.000 Palestras</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                            <div className="max-w-md space-y-2">
                              <p className="font-display text-sm sm:text-base font-medium leading-snug">
                                “O que realmente faz uma cidade prosperar é unir gestão pública responsável e cooperativismo.”
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <span className="px-2.5 py-1 bg-[#15803D] text-[10px] font-semibold border border-white/30">
                                  Convidar Palestra
                                </span>
                                <span
                                  className={`px-2.5 py-1 text-[10px] font-semibold border border-white/50 backdrop-blur-xs ${getHeroBadgeBgClass(
                                    draftAppearance.heroBadgeOpacity
                                  )}`}
                                >
                                  Palestras &amp; Cooperativismo
                                </span>
                              </div>
                            </div>
                            <span
                              className={`self-start sm:self-auto px-2.5 py-1 text-[10px] border border-white/25 backdrop-blur-xs ${getHeroBadgeBgClass(
                                draftAppearance.heroBadgeOpacity
                              )}`}
                            >
                              Walter Luiz Heck · Crissiumal/RS
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sliders Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Group 1: First Section (Hero) */}
                    <div className="bg-white border border-[#CBE2DE] p-5 space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold text-[#10241D]">
                          Primeira Seção (Foto Principal / Capa)
                        </h4>
                        <p className="text-xs text-[#436157]">
                          0% deixa a foto totalmente limpa; 100% aplica filtro máximo para destacar o texto.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="slider-hero-overlay" className="font-medium text-[#10241D]">
                            Camada Principal (Gradiente Vertical)
                          </label>
                          <span className="font-mono-tabular font-semibold text-[#0284C7]">
                            {draftAppearance.heroOverlayOpacity}%
                          </span>
                        </div>
                        <input
                          id="slider-hero-overlay"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={draftAppearance.heroOverlayOpacity}
                          onChange={(e) =>
                            updateDraftAppearance({ heroOverlayOpacity: Number(e.target.value) })
                          }
                          className="w-full accent-[#0284C7] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="slider-hero-side" className="font-medium text-[#10241D]">
                            Camada Lateral Esquerda (Atrás do Título)
                          </label>
                          <span className="font-mono-tabular font-semibold text-[#0284C7]">
                            {draftAppearance.heroSideOverlayOpacity}%
                          </span>
                        </div>
                        <input
                          id="slider-hero-side"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={draftAppearance.heroSideOverlayOpacity}
                          onChange={(e) =>
                            updateDraftAppearance({ heroSideOverlayOpacity: Number(e.target.value) })
                          }
                          className="w-full accent-[#0284C7] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="slider-hero-img" className="font-medium text-[#10241D]">
                            Opacidade da Foto de Fundo
                          </label>
                          <span className="font-mono-tabular font-semibold text-[#15803D]">
                            {draftAppearance.heroImageOpacity}%
                          </span>
                        </div>
                        <input
                          id="slider-hero-img"
                          type="range"
                          min={20}
                          max={100}
                          step={5}
                          value={draftAppearance.heroImageOpacity}
                          onChange={(e) =>
                            updateDraftAppearance({ heroImageOpacity: Number(e.target.value) })
                          }
                          className="w-full accent-[#15803D] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="slider-hero-badge" className="font-medium text-[#10241D]">
                            Fundo dos Botões e Selo sobre a Foto
                          </label>
                          <span className="font-mono-tabular font-semibold text-[#0284C7]">
                            {draftAppearance.heroBadgeOpacity}%
                          </span>
                        </div>
                        <input
                          id="slider-hero-badge"
                          type="range"
                          min={0}
                          max={100}
                          step={10}
                          value={draftAppearance.heroBadgeOpacity}
                          onChange={(e) =>
                            updateDraftAppearance({ heroBadgeOpacity: Number(e.target.value) })
                          }
                          className="w-full accent-[#0284C7] cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Group 2: Header & Other Sections */}
                    <div className="bg-white border border-[#CBE2DE] p-5 flex flex-col justify-between gap-5">
                      <div className="space-y-4">
                        <div>
                          <h4 className="text-sm font-semibold text-[#10241D]">
                            Demais Seções do Portal
                          </h4>
                          <p className="text-xs text-[#436157]">
                            Controle a transparência do menu fixo superior e das camadas sobre vídeos na página Jornal &amp; Mídia.
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <label htmlFor="slider-header-op" className="font-medium text-[#10241D]">
                              Opacidade do Cabeçalho Fixo (Menu Superior)
                            </label>
                            <span className="font-mono-tabular font-semibold text-[#0284C7]">
                              {draftAppearance.headerOpacity}%
                            </span>
                          </div>
                          <input
                            id="slider-header-op"
                            type="range"
                            min={50}
                            max={100}
                            step={5}
                            value={draftAppearance.headerOpacity}
                            onChange={(e) =>
                              updateDraftAppearance({ headerOpacity: Number(e.target.value) })
                            }
                            className="w-full accent-[#0284C7] cursor-pointer"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <label htmlFor="slider-media-op" className="font-medium text-[#10241D]">
                              Camada Escura nos Vídeos (Jornal &amp; Mídia)
                            </label>
                            <span className="font-mono-tabular font-semibold text-[#15803D]">
                              {draftAppearance.mediaOverlayOpacity}%
                            </span>
                          </div>
                          <input
                            id="slider-media-op"
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={draftAppearance.mediaOverlayOpacity}
                            onChange={(e) =>
                              updateDraftAppearance({ mediaOverlayOpacity: Number(e.target.value) })
                            }
                            className="w-full accent-[#15803D] cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#CBE2DE] flex flex-wrap items-center justify-between gap-3">
                        <p className="text-[11px] text-[#436157]">
                          As alterações salvas ficam visíveis para todos os visitantes imediatamente.
                        </p>
                        <button
                          type="submit"
                          disabled={savingAppearance}
                          className="px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {savingAppearance ? 'Salvando...' : 'Salvar Transparências no Portal'}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}

              {/* Tab 2: Citizen Requests Queue (Admin & Municipal Managers) */}
              {activeTab === 'requests' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-2xl font-display font-semibold text-[#1C1917]">
                        Fila de Solicitações Cidadãs
                      </h3>
                      <p className="text-xs text-[#57534E]">
                        {isAdmin
                          ? 'Visão consolidada de todos os municípios.'
                          : `Escopo municipal: ${effectiveUser.municipality}`}
                      </p>
                    </div>

                    <select
                      aria-label="Filtrar status"
                      value={reqFilterStatus}
                      onChange={(e) => setReqFilterStatus(e.target.value)}
                      className="bg-white border border-[#DFD9CE] px-3 py-2 text-xs font-medium"
                    >
                      <option value="todos">Todos os status</option>
                      <option value="recebido">Recebido</option>
                      <option value="em_analise">Em Análise</option>
                      <option value="encaminhado">Encaminhado</option>
                      <option value="em_execucao">Em Execução</option>
                      <option value="concluido">Concluído</option>
                    </select>
                  </div>

                  {editingRequest && (
                    <form
                      onSubmit={handleUpdateRequest}
                      className="bg-white border border-[#14532D] p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tabular text-sm font-semibold text-[#14532D]">
                          Atualizar {editingRequest.protocolCode} · {editingRequest.municipality}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingRequest(null)}
                          className="text-xs underline cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                      <p className="text-xs text-[#57534E]">{editingRequest.description}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1">Novo Status</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as RequestStatus)}
                            className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                          >
                            <option value="recebido">Recebido</option>
                            <option value="em_analise">Em Análise</option>
                            <option value="encaminhado">Encaminhado ao Município</option>
                            <option value="em_execucao">Em Execução</option>
                            <option value="concluido">Concluído</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Secretaria / Setor Responsável
                          </label>
                          <input
                            type="text"
                            required
                            value={editDept}
                            onChange={(e) => setEditDept(e.target.value)}
                            className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Parecer Público (visível no protocolo do cidadão)
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer"
                      >
                        Salvar Atualização em Tempo Real
                      </button>
                    </form>
                  )}

                  <div className="bg-white border border-[#DFD9CE] overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F3EFE8] border-b border-[#DFD9CE] text-[#57534E]">
                          <th className="p-3 font-semibold">Protocolo</th>
                          <th className="p-3 font-semibold">Cidadão / Bairro</th>
                          <th className="p-3 font-semibold">Categoria</th>
                          <th className="p-3 font-semibold">Status</th>
                          <th className="p-3 font-semibold">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DFD9CE]">
                        {scopedRequests.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-[#57534E]">
                              Nenhum pedido cadastrado ou compatível com o filtro atual.
                            </td>
                          </tr>
                        ) : (
                          scopedRequests.map((req) => (
                            <tr key={req.protocolCode} className="hover:bg-[#FBF9F5]">
                              <td className="p-3 font-mono-tabular font-semibold text-[#14532D]">
                                {req.protocolCode}
                              </td>
                              <td className="p-3">
                                <span className="font-medium text-[#1C1917] block">
                                  {req.citizenName || 'Cidadão'} ({req.citizenContact || '—'})
                                </span>
                                <span className="text-[#57534E]">
                                  {req.municipality} · {req.neighborhood}
                                </span>
                              </td>
                              <td className="p-3">{req.category}</td>
                              <td className="p-3 font-semibold">{req.status}</td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRequest(req);
                                    setEditStatus(req.status);
                                    setEditDept(req.assignedDepartment || 'Secretaria Municipal');
                                    setEditNotes(req.managerNotes || '');
                                  }}
                                  className="text-[#14532D] font-semibold hover:underline cursor-pointer"
                                >
                                  Atualizar Status
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 3: Centralized Content Management */}
              {activeTab === 'cms' && isAdmin && (
                <div className="space-y-6">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'article', label: 'Nova Reportagem' },
                      { id: 'work', label: 'Nova Obra no Mapa' },
                      { id: 'proposal', label: 'Nova Proposta' },
                      { id: 'amendment', label: 'Nova Emenda' },
                      { id: 'document', label: 'Novo Documento' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCmsSection(item.id as typeof cmsSection)}
                        className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                          cmsSection === item.id
                            ? 'bg-[#14532D] text-white border-[#14532D]'
                            : 'bg-white text-[#1C1917] border-[#DFD9CE]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {cmsSection === 'article' && (
                    <form onSubmit={handleCreateArticle} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                      <h4 className="text-lg font-display font-semibold">Publicar Reportagem no Jornal</h4>
                      <input
                        type="text"
                        required
                        minLength={5}
                        placeholder="Manchete da notícia"
                        value={artTitle}
                        onChange={(e) => setArtTitle(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        required
                        minLength={5}
                        placeholder="Subtítulo / Linha fina"
                        value={artSub}
                        onChange={(e) => setArtSub(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={artCat}
                          onChange={(e) => setArtCat(e.target.value as ArticleCategory)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        >
                          <option value="Comunidade">Comunidade</option>
                          <option value="Infraestrutura">Infraestrutura</option>
                          <option value="Saúde">Saúde</option>
                          <option value="Educação">Educação</option>
                          <option value="Meio Ambiente">Meio Ambiente</option>
                        </select>
                        <select
                          value={artMun}
                          onChange={(e) => setArtMun(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        >
                          {municipalities.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          placeholder="Bairro"
                          value={artNeighborhood}
                          onChange={(e) => setArtNeighborhood(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        required
                        minLength={20}
                        rows={4}
                        placeholder="Texto completo da matéria..."
                        value={artBody}
                        onChange={(e) => setArtBody(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer">
                        Publicar Matéria
                      </button>
                    </form>
                  )}

                  {cmsSection === 'work' && (
                    <form onSubmit={handleCreateWork} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                      <h4 className="text-lg font-display font-semibold">Cadastrar Obra no Mapa Interativo</h4>
                      <input
                        type="text"
                        required
                        minLength={5}
                        placeholder="Título da obra pública"
                        value={workTitle}
                        onChange={(e) => setWorkTitle(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={workMun}
                          onChange={(e) => setWorkMun(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        >
                          {municipalities.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          placeholder="Bairro"
                          value={workNeighborhood}
                          onChange={(e) => setWorkNeighborhood(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                        <select
                          value={workType}
                          onChange={(e) => setWorkType(e.target.value as InterventionType)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        >
                          <option value="Pavimentação">Pavimentação</option>
                          <option value="Saúde">Saúde</option>
                          <option value="Educação">Educação</option>
                          <option value="Saneamento">Saneamento</option>
                          <option value="Mobilidade">Mobilidade</option>
                          <option value="Iluminação">Iluminação</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <input
                          type="number"
                          placeholder="Orçamento (R$)"
                          value={workBudget}
                          onChange={(e) => setWorkBudget(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="% Execução"
                          value={workProgress}
                          onChange={(e) => setWorkProgress(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Latitude"
                          value={workLat}
                          onChange={(e) => setWorkLat(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Longitude"
                          value={workLng}
                          onChange={(e) => setWorkLng(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        required
                        minLength={10}
                        rows={2}
                        placeholder="Descrição técnica da intervenção..."
                        value={workDesc}
                        onChange={(e) => setWorkDesc(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer">
                        Adicionar Obra ao Mapa
                      </button>
                    </form>
                  )}

                  {cmsSection === 'proposal' && (
                    <div className="space-y-5">
                      <form onSubmit={handleSaveProposal} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-lg font-display font-semibold">
                            {editingProposalId ? 'Editar Palestra / Proposta' : 'Nova Proposta ou Conceito de Palestra'}
                          </h4>
                          {editingProposalId && (
                            <button
                              type="button"
                              onClick={resetProposalForm}
                              className="text-xs underline text-[#57534E] cursor-pointer"
                            >
                              Cancelar edição
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            minLength={3}
                            placeholder="Código (ex: PAL-05)"
                            value={propCode}
                            onChange={(e) => setPropCode(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                          <input
                            type="text"
                            required
                            minLength={5}
                            placeholder="Título da palestra ou proposta"
                            value={propTitle}
                            onChange={(e) => setPropTitle(e.target.value)}
                            className="sm:col-span-2 border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <select
                            value={propAxis}
                            onChange={(e) => setPropAxis(e.target.value as ProposalAxis)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          >
                            <option value="Desenvolvimento Regional">Desenvolvimento Regional</option>
                            <option value="Transparência e Gestão">Transparência e Gestão</option>
                            <option value="Infraestrutura e Mobilidade">Infraestrutura e Mobilidade</option>
                            <option value="Educação e Juventude">Educação e Juventude</option>
                            <option value="Saúde Pública">Saúde Pública</option>
                          </select>
                          <select
                            value={propStatus}
                            onChange={(e) => setPropStatus(e.target.value as ProposalStatus)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          >
                            <option value="Em Tramitação">Em Tramitação</option>
                            <option value="Aprovado">Aprovado</option>
                            <option value="Em Execução">Em Execução</option>
                            <option value="Entregue">Entregue</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Métrica de impacto"
                            value={propMetric}
                            onChange={(e) => setPropMetric(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                        </div>
                        <textarea
                          required
                          minLength={10}
                          rows={3}
                          placeholder="Resumo da palestra ou proposta..."
                          value={propSummary}
                          onChange={(e) => setPropSummary(e.target.value)}
                          className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                        <button type="submit" className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer">
                          {editingProposalId ? 'Salvar Alterações' : 'Publicar Proposta'}
                        </button>
                      </form>

                      <div className="bg-white border border-[#DFD9CE] p-5">
                        <h4 className="text-sm font-semibold text-[#1C1917] mb-3">
                          Palestras &amp; Propostas Publicadas ({proposals.length})
                        </h4>
                        <div className="divide-y divide-[#DFD9CE] text-xs">
                          {proposals.map((prop) => (
                            <div key={prop.id} className="py-2.5 flex items-center justify-between gap-3">
                              <div>
                                <span className="font-semibold text-[#1C1917]">
                                  {prop.code} · {prop.title}
                                </span>
                                <span className="block text-[#57534E]">
                                  {prop.axis} · {prop.status}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProposalId(prop.id);
                                    setPropCode(prop.code);
                                    setPropTitle(prop.title);
                                    setPropAxis(prop.axis);
                                    setPropStatus(prop.status);
                                    setPropScope(prop.municipalityScope);
                                    setPropSummary(prop.summary);
                                    setPropMetric(prop.impactMetric);
                                  }}
                                  aria-label="Editar proposta"
                                  className="p-1.5 text-[#0284C7] hover:bg-[#F0F9FF] cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeDocument('proposals', prop.id)}
                                  aria-label="Excluir proposta"
                                  className="p-1.5 text-[#9A3412] hover:bg-[#F3EFE8] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {cmsSection === 'amendment' && (
                    <div className="space-y-5">
                      <form onSubmit={handleSaveAmendment} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-lg font-display font-semibold">
                            {editingAmendmentId
                              ? 'Editar Emenda / Transparência Orçamentária'
                              : 'Registrar Emenda / Recurso na Transparência'}
                          </h4>
                          {editingAmendmentId && (
                            <button
                              type="button"
                              onClick={resetAmendmentForm}
                              className="text-xs underline text-[#57534E] cursor-pointer"
                            >
                              Cancelar edição
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            minLength={4}
                            placeholder="Número (ex: EM-2026-4190)"
                            value={amNumber}
                            onChange={(e) => setAmNumber(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                          <select
                            value={amMun}
                            onChange={(e) => setAmMun(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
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
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          >
                            <option value="Infraestrutura">Infraestrutura</option>
                            <option value="Saúde">Saúde</option>
                            <option value="Educação">Educação</option>
                            <option value="Assistência Social">Assistência Social</option>
                            <option value="Segurança">Segurança</option>
                            <option value="Cultura e Esporte">Cultura e Esporte</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <input
                            type="number"
                            required
                            min={0}
                            placeholder="Valor Destinado (R$)"
                            value={amValue}
                            onChange={(e) => setAmValue(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                          <input
                            type="number"
                            min={0}
                            placeholder="Valor Pago (R$)"
                            value={amPaidValue}
                            onChange={(e) => setAmPaidValue(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                          <select
                            value={amStatus}
                            onChange={(e) => setAmStatus(e.target.value as AmendmentStatus)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          >
                            <option value="Empenhada">Empenhada</option>
                            <option value="Em Execução">Em Execução</option>
                            <option value="Liquidada">Liquidada</option>
                            <option value="Paga">Paga</option>
                          </select>
                          <input
                            type="number"
                            min={2018}
                            max={2030}
                            placeholder="Ano"
                            value={amYear}
                            onChange={(e) => setAmYear(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            minLength={5}
                            placeholder="Objeto da emenda ou convênio"
                            value={amTitle}
                            onChange={(e) => setAmTitle(e.target.value)}
                            className="sm:col-span-2 border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                          <input
                            type="text"
                            placeholder="Código fonte (ex: SICONV-2026)"
                            value={amSourceCode}
                            onChange={(e) => setAmSourceCode(e.target.value)}
                            className="border border-[#DFD9CE] px-3 py-2 text-sm"
                          />
                        </div>
                        <button type="submit" className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer">
                          {editingAmendmentId ? 'Salvar Alterações na Emenda' : 'Salvar Emenda'}
                        </button>
                      </form>

                      <div className="bg-white border border-[#DFD9CE] p-5">
                        <h4 className="text-sm font-semibold text-[#1C1917] mb-3">
                          Gerenciar Emendas &amp; Transparência Orçamentária ({amendments.length})
                        </h4>
                        <div className="divide-y divide-[#DFD9CE] text-xs">
                          {amendments.map((am) => (
                            <div key={am.id} className="py-2.5 flex items-center justify-between gap-3">
                              <div>
                                <span className="font-semibold text-[#1C1917]">
                                  {am.number} · {am.title}
                                </span>
                                <span className="block text-[#57534E]">
                                  {am.municipality} · {am.area} · {am.status} · Destinado:{' '}
                                  {am.allocatedValue.toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL',
                                    maximumFractionDigits: 0,
                                  })}{' '}
                                  · Pago:{' '}
                                  {am.paidValue.toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL',
                                    maximumFractionDigits: 0,
                                  })}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAmendmentId(am.id);
                                    setAmNumber(am.number);
                                    setAmTitle(am.title);
                                    setAmMun(am.municipality);
                                    setAmArea(am.area);
                                    setAmYear(String(am.year));
                                    setAmValue(String(am.allocatedValue));
                                    setAmPaidValue(String(am.paidValue));
                                    setAmStatus(am.status);
                                    setAmSourceCode(am.federalSourceCode || 'SICONV-2026');
                                  }}
                                  aria-label="Editar emenda"
                                  className="p-1.5 text-[#0284C7] hover:bg-[#F0F9FF] cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeDocument('amendments', am.id)}
                                  aria-label="Excluir emenda"
                                  className="p-1.5 text-[#9A3412] hover:bg-[#F3EFE8] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {cmsSection === 'document' && (
                    <form onSubmit={handleCreateDoc} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                      <h4 className="text-lg font-display font-semibold">Publicar Documento Oficial</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Código (ex: DOC-2026/09)"
                          value={docCode}
                          onChange={(e) => setDocCode(e.target.value)}
                          className="border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Título do documento"
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                          className="sm:col-span-2 border border-[#DFD9CE] px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        required
                        minLength={10}
                        rows={3}
                        placeholder="Resumo executivo..."
                        value={docSummary}
                        onChange={(e) => setDocSummary(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer">
                        Publicar Documento
                      </button>
                    </form>
                  )}

                  {/* Quick Content Management List */}
                  <div className="bg-white border border-[#DFD9CE] p-5">
                    <h4 className="text-sm font-semibold text-[#1C1917] mb-3">
                      Gerenciar Reportagens Recentes ({articles.length})
                    </h4>
                    <div className="divide-y divide-[#DFD9CE] text-xs">
                      {articles.map((art) => (
                        <div key={art.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <span className="font-semibold text-[#1C1917]">{art.title}</span>
                            <span className="block text-[#57534E]">
                              {art.municipality} · {art.category}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeDocument('articles', art.id)}
                            aria-label="Excluir reportagem"
                            className="p-1.5 text-[#9A3412] hover:bg-[#F3EFE8] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Push Alerts, Weekly Newsletter & Contact Inbox */}
              {activeTab === 'alerts_newsletter' && isAdmin && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <form onSubmit={handlePublishAlert} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                      <h4 className="text-lg font-display font-semibold">
                        Disparar Alerta Push de Serviço Público
                      </h4>
                      <input
                        type="text"
                        required
                        minLength={5}
                        placeholder="Título do alerta"
                        value={alertTitle}
                        onChange={(e) => setAlertTitle(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={alertMun}
                          onChange={(e) => setAlertMun(e.target.value)}
                          className="border border-[#DFD9CE] px-2 py-2 text-xs"
                        >
                          {municipalities.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <select
                          value={alertSeverity}
                          onChange={(e) => setAlertSeverity(e.target.value as ServiceAlert['severity'])}
                          className="border border-[#DFD9CE] px-2 py-2 text-xs"
                        >
                          <option value="Informativo">Informativo</option>
                          <option value="Atenção">Atenção</option>
                          <option value="Urgente">Urgente</option>
                        </select>
                        <select
                          value={alertCategory}
                          onChange={(e) => setAlertCategory(e.target.value as ServiceAlert['category'])}
                          className="border border-[#DFD9CE] px-2 py-2 text-xs"
                        >
                          <option value="Defesa Civil e Chuvas">Defesa Civil e Chuvas</option>
                          <option value="Trânsito e Obras">Trânsito e Obras</option>
                          <option value="Saúde Pública">Saúde Pública</option>
                          <option value="Audiência Pública">Audiência Pública</option>
                        </select>
                      </div>
                      <textarea
                        required
                        minLength={10}
                        rows={3}
                        placeholder="Orientação detalhada à população..."
                        value={alertMsg}
                        onChange={(e) => setAlertMsg(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#9A3412] text-white text-xs font-semibold cursor-pointer">
                        Publicar &amp; Notificar Cidadãos
                      </button>
                    </form>

                    <form onSubmit={handleSendNewsletter} className="bg-white border border-[#DFD9CE] p-5 space-y-3">
                      <h4 className="text-lg font-display font-semibold">
                        Enviar Newsletter Semanal ({subscribers.length} inscritos)
                      </h4>
                      <input
                        type="text"
                        required
                        minLength={5}
                        placeholder="Assunto da edição semanal"
                        value={nlSubject}
                        onChange={(e) => setNlSubject(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <textarea
                        required
                        minLength={10}
                        rows={4}
                        placeholder="Resumo dos destaques da semana para os eleitores..."
                        value={nlHighlights}
                        onChange={(e) => setNlHighlights(e.target.value)}
                        className="w-full border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold cursor-pointer">
                        Publicar Edição Semanal
                      </button>
                    </form>
                  </div>

                  {/* Direct Cabinet Contact Messages */}
                  <div className="bg-white border border-[#DFD9CE] p-5">
                    <h4 className="text-sm font-semibold text-[#1C1917] mb-3 inline-flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#14532D]" />
                      Mensagens Recebidas pelo Formulário de Contato ({contactMessages.length})
                    </h4>
                    <div className="divide-y divide-[#DFD9CE] text-xs">
                      {contactMessages.length === 0 ? (
                        <p className="text-[#57534E] py-3">Nenhuma mensagem recebida ainda.</p>
                      ) : (
                        contactMessages.map((msg) => (
                          <div key={msg.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[#1C1917]">
                                {msg.subject} — {msg.senderName} ({msg.senderEmail})
                              </p>
                              <p className="text-[#57534E] mt-0.5">{msg.message}</p>
                            </div>
                            {msg.status === 'novo' ? (
                              <button
                                type="button"
                                onClick={() => markContactMessageReplied(msg.id)}
                                className="px-3 py-1 bg-[#14532D] text-white text-xs font-medium shrink-0 cursor-pointer"
                              >
                                Marcar Respondido
                              </button>
                            ) : (
                              <span className="text-[#14532D] font-semibold shrink-0">Respondido</span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 5: Team & Municipal Manager RBAC */}
              {activeTab === 'team' && isAdmin && (
                <div className="bg-white border border-[#DFD9CE] p-5 space-y-4">
                  <div>
                    <h4 className="text-lg font-display font-semibold text-[#1C1917]">
                      Perfis Autenticados &amp; Gestores Municipais
                    </h4>
                    <p className="text-xs text-[#57534E]">
                      Promova usuários autenticados para o papel de Gestor Municipal (com escopo na
                      cidade designada) ou Administrador do Gabinete.
                    </p>
                  </div>

                  <div className="divide-y divide-[#DFD9CE] text-xs">
                    {portalUsers.map((u) => (
                      <div key={u.uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#1C1917]">{u.displayName}</p>
                          <p className="text-[#57534E]">{u.email}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Papel de ${u.displayName}`}
                            value={u.role}
                            onChange={(e) =>
                              updateUserRole(
                                u.uid,
                                e.target.value as UserProfile['role'],
                                u.municipality || municipalities[0] || 'Crissiumal'
                              )
                            }
                            className="border border-[#DFD9CE] px-2.5 py-1.5 text-xs"
                          >
                            <option value="cidadao">Cidadão</option>
                            <option value="gestor">Gestor Municipal</option>
                            <option value="admin">Administrador</option>
                          </select>
                          <select
                            aria-label={`Município de ${u.displayName}`}
                            value={u.municipality || municipalities[0] || 'Crissiumal'}
                            onChange={(e) => updateUserRole(u.uid, u.role, e.target.value)}
                            className="border border-[#DFD9CE] px-2.5 py-1.5 text-xs"
                          >
                            {municipalities.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'infrastructure' && isAdmin && (
                <AdminInfrastructureTab
                  municipalities={municipalities}
                  localToken={localToken}
                  onFeedback={setFeedbackBanner}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
