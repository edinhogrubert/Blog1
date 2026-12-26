import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ClipboardCheck,
  Eye,
  MapPin,
  Menu,
  MessageSquare,
  Monitor,
  Newspaper,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboardModal, type AdminTabId } from './components/AdminDashboardModal';
import { AdvancedSearchModal } from './components/AdvancedSearchModal';
import { CitizenEngagementSection } from './components/CitizenEngagementSection';
import { CustomPageSection } from './components/CustomPageSection';
import { NewspaperAndMediaSection } from './components/NewspaperAndMediaSection';
import { PublicWorksMapSection } from './components/PublicWorksMapSection';
import { SenatorAboutAndDocsSection } from './components/SenatorAboutAndDocsSection';
import { TransparencyAndFederalSection } from './components/TransparencyAndFederalSection';
import { VisualEditorOverlay } from './components/VisualEditorOverlay';
import {
  EditableImage,
  EditableSectionFrame,
  EditableSubBlock,
  EditableText,
} from './components/VisualEditorPrimitives';
import { WeatherAndAlertsStrip } from './components/WeatherAndAlertsStrip';
import { VisualEditorProvider, useVisualEditor } from './contexts/VisualEditorContext';
import {
  HOME_COMMUNITY_LISTEN_URL,
  HOME_RADIO_FIELD_URL,
  INITIAL_ALERTS,
  INITIAL_AMENDMENTS,
  INITIAL_ARTICLES,
  INITIAL_COMMENTS,
  INITIAL_DOCUMENTS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_MUNICIPALITIES,
  INITIAL_NEWSLETTER_EDITIONS,
  INITIAL_PROPOSALS,
  INITIAL_PUBLIC_WORKS,
  INITIAL_RATINGS,
  SENATOR_PORTRAIT_URL,
} from './data/seedData';
import {
  clampAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  getHeaderBgClass,
  getHeroBadgeBgClass,
  getOpacityClass,
} from './lib/appearance';
import { DEFAULT_VISUAL_BUILDER_CONFIG, normalizeVisualBuilderConfig } from './lib/visualBuilder';
import {
  buildApiHeaders,
  fetchPublicPortalBundle,
  setApiClientContext,
  submitComment,
  subscribePortalLiveEvents,
} from './services/portalService';
import type {
  Amendment,
  Article,
  CommentItem,
  MediaItem,
  Municipality,
  NewsletterEdition,
  PageSectionItem,
  PortalPage,
  Proposal,
  PublicDocument,
  PublicWork,
  SatisfactionRating,
  ServiceAlert,
  SiteAppearanceSettings,
  UserProfile,
  VisualBuilderConfig,
} from './types/portal';

const PAGE_ITEMS: Array<{ id: PortalPage; label: string; shortLabel: string }> = [
  { id: 'inicio', label: 'Início', shortLabel: 'Início' },
  { id: 'jornal', label: 'Jornal & Mídia', shortLabel: 'Jornal' },
  { id: 'palestras', label: 'Palestras, Livro & Recursos', shortLabel: 'Palestras & Coop' },
  { id: 'obras', label: 'Mapa de Obras', shortLabel: 'Mapa de Obras' },
  { id: 'sobre', label: 'Sobre & Acervo', shortLabel: 'Sobre & Docs' },
  { id: 'participar', label: 'Participação & Protocolo', shortLabel: 'Participar' },
];

function resolvePageFromHash(hash: string): PortalPage {
  const clean = hash.replace(/^#/, '').toLowerCase();
  switch (clean) {
    case 'jornal':
    case 'galeria-midia':
      return 'jornal';
    case 'palestras':
    case 'propostas-emendas':
    case 'transparencia':
      return 'palestras';
    case 'obras':
    case 'mapa-obras':
      return 'obras';
    case 'sobre':
    case 'sobre-gabinete':
    case 'documentos-publicos':
    case 'contato-gabinete':
      return 'sobre';
    case 'participar':
    case 'participacao-cidada':
    case 'newsletter':
      return 'participar';
    default:
      return 'inicio';
  }
}

export default function App() {
  const [municipalities, setMunicipalities] = useState<Municipality[]>(INITIAL_MUNICIPALITIES);
  const [articles, setArticles] = useState<Article[]>(INITIAL_ARTICLES);
  const [proposals, setProposals] = useState<Proposal[]>(INITIAL_PROPOSALS);
  const [amendments, setAmendments] = useState<Amendment[]>(INITIAL_AMENDMENTS);
  const [works, setWorks] = useState<PublicWork[]>(INITIAL_PUBLIC_WORKS);
  const [documents, setDocuments] = useState<PublicDocument[]>(INITIAL_DOCUMENTS);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>(INITIAL_MEDIA_ITEMS);
  const [alerts, setAlerts] = useState<ServiceAlert[]>(INITIAL_ALERTS);
  const [comments, setComments] = useState<CommentItem[]>(INITIAL_COMMENTS);
  const [ratings, setRatings] = useState<SatisfactionRating[]>(INITIAL_RATINGS);
  const [newsletterEditions, setNewsletterEditions] = useState<NewsletterEdition[]>(
    INITIAL_NEWSLETTER_EDITIONS
  );

  const [activePage, setActivePage] = useState<PortalPage>(() =>
    typeof window !== 'undefined' ? resolvePageFromHash(window.location.hash) : 'inicio'
  );
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('Crissiumal');
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [selectedProposal, setSelectedProposal] = useState<Proposal | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTabId>('today');
  const [resetTokenFromUrl, setResetTokenFromUrl] = useState<string>(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('reset_token') || ''
      : ''
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [localToken, setLocalToken] = useState<string | null>(null);
  const [localUser, setLocalUser] = useState<UserProfile | null>(null);
  const [activeSiteId, setActiveSiteId] = useState<number>(1);
  const [activeSiteTitle, setActiveSiteTitle] = useState<string>('Portal Walter Luiz Heck');
  const [activeSupportReason, setActiveSupportReason] = useState<string>('');
  const [pendingVisualEdit, setPendingVisualEdit] = useState(false);
  const [autoEnterEditNonce, setAutoEnterEditNonce] = useState(0);
  const [pgAppearance, setPgAppearance] = useState<SiteAppearanceSettings | null>(null);
  const [previewAppearance, setPreviewAppearance] = useState<SiteAppearanceSettings | null>(null);
  const [pgVisualConfig, setPgVisualConfig] = useState<VisualBuilderConfig | null>(null);
  const [draftVisualConfig, setDraftVisualConfig] = useState<VisualBuilderConfig | null>(null);
  const [draftVersion, setDraftVersion] = useState<number>(0);
  const [hasDraft, setHasDraft] = useState(false);
  const [draftPreviewActive, setDraftPreviewActive] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('preview') === 'draft'
  );
  const [previewCompareMode, setPreviewCompareMode] = useState<'after' | 'before'>('after');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [draftActionBusy, setDraftActionBusy] = useState(false);
  const [draftFeedback, setDraftFeedback] = useState('');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Proposal comment form state
  const [propAuthor, setPropAuthor] = useState('');
  const [propMun, setPropMun] = useState('Crissiumal');
  const [propContent, setPropContent] = useState('');
  const [propCommentSaved, setPropCommentSaved] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Open password reset modal automatically when visiting /?reset_token=...
  useEffect(() => {
    if (resetTokenFromUrl) {
      setAdminOpen(true);
    }
  }, [resetTokenFromUrl]);

  const handleClearResetToken = useCallback(() => {
    setResetTokenFromUrl('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('reset_token');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  // Keep API client headers synced with auth token, siteId and support reason
  useEffect(() => {
    setApiClientContext({
      token: localToken,
      siteId: activeSiteId,
      supportReason: activeSupportReason,
    });
  }, [localToken, activeSiteId, activeSupportReason]);

  // Restore local PostgreSQL session automatically on F5 / page reload via HttpOnly cookie
  useEffect(() => {
    fetch('/api/auth/session', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; user?: UserProfile } | null) => {
        if (data?.authenticated && data.user) {
          setLocalUser(data.user);
          if (data.user.siteId && data.user.siteId > 0) {
            setActiveSiteId(data.user.siteId);
          }
        }
      })
      .catch(() => {
        // Not logged in
      });
  }, []);

  const openPage = useCallback((page: PortalPage) => {
    setActivePage(page);
    setMobileNavOpen(false);
    if (typeof window !== 'undefined') {
      if (window.location.hash !== `#${page}`) {
        window.history.pushState(null, '', `#${page}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActivePage(resolvePageFromHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Resolve subdomain & tenant context from PostgreSQL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const subParam = params.get('sub');
    const url = subParam
      ? `/api/site-context?sub=${encodeURIComponent(subParam)}`
      : '/api/site-context';

    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.siteId === 'number' && data.siteId > 0) {
          setActiveSiteId((prev) => (prev === 1 ? data.siteId : prev));
        }
        const activeSub = data?.activeSubdomain;
        if (!activeSub || window.location.hash) return;
        if (activeSub.targetType === 'portal_page' && typeof activeSub.targetValue === 'string') {
          setActivePage(resolvePageFromHash(activeSub.targetValue));
        } else if (
          activeSub.targetType === 'redirect' &&
          typeof activeSub.targetValue === 'string' &&
          /^https?:\/\//i.test(activeSub.targetValue)
        ) {
          window.location.assign(activeSub.targetValue);
        }
      })
      .catch(() => {
        // Ignore if offline
      });
  }, []);

  const loadSiteSettings = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (activeSiteId > 0) qs.set('siteId', String(activeSiteId));
      if (draftPreviewActive) qs.set('preview', 'draft');
      const res = await fetch(`/api/site-settings?${qs.toString()}`, {
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.visualBuilder && typeof data.visualBuilder === 'object') {
        setPgVisualConfig(normalizeVisualBuilderConfig(data.visualBuilder));
      } else {
        setPgVisualConfig(null);
      }
      if (data?.appearance && typeof data.appearance === 'object') {
        setPgAppearance(
          clampAppearanceSettings(data.appearance as Partial<SiteAppearanceSettings>)
        );
      } else {
        setPgAppearance(null);
      }
      if (typeof data?.hasDraft === 'boolean') {
        setHasDraft(data.hasDraft);
      }
      if (typeof data?.draftVersion === 'number') {
        setDraftVersion(data.draftVersion);
      }
      if (data?.draftVisualBuilder && typeof data.draftVisualBuilder === 'object') {
        setDraftVisualConfig(normalizeVisualBuilderConfig(data.draftVisualBuilder));
      } else if (!data?.hasDraft) {
        setDraftVisualConfig(null);
      }
    } catch {
      // Keep current visual state on transient network error
    }
  }, [activeSiteId, draftPreviewActive]);

  const loadPublicCms = useCallback(async () => {
    try {
      const bundle = await fetchPublicPortalBundle(activeSiteId);
      if (bundle.municipalities.length > 0) setMunicipalities(bundle.municipalities);
      setArticles(bundle.articles);
      setProposals(bundle.proposals);
      setAmendments(bundle.amendments);
      setWorks(bundle.works);
      setDocuments(bundle.documents);
      if (bundle.mediaItems.length > 0) setMediaItems(bundle.mediaItems);
      setAlerts(bundle.alerts);
      setComments(bundle.comments);
      setRatings(bundle.ratings);
      setNewsletterEditions(bundle.newsletterEditions);
    } catch {
      // Keep seed data fallback if database is unreachable
    }
  }, [activeSiteId]);

  const refreshAllPortalData = useCallback(async () => {
    await Promise.all([loadPublicCms(), loadSiteSettings()]);
  }, [loadPublicCms, loadSiteSettings]);

  useEffect(() => {
    void loadSiteSettings();
  }, [loadSiteSettings]);

  useEffect(() => {
    void loadPublicCms();
    const unsub = subscribePortalLiveEvents((evt) => {
      if (evt.type === 'cms_updated' || evt.type === 'poll_refresh') {
        void loadPublicCms();
      }
      if (evt.type === 'settings_updated' || evt.type === 'poll_refresh') {
        void loadSiteSettings();
      }
    });
    return () => unsub();
  }, [loadPublicCms, loadSiteSettings]);

  const municipalityNames = municipalities.map((m) => m.name);

  const navigateToSection = useCallback(
    (sectionId: string) => {
      openPage(resolvePageFromHash(sectionId));
    },
    [openPage]
  );

  const handleOpenArticleFromSearch = useCallback(
    (article: Article) => {
      openPage('jornal');
      setSelectedArticle(article);
    },
    [openPage]
  );

  const handleProposalCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProposal || propAuthor.trim().length < 2 || propContent.trim().length < 5) return;
    await submitComment({
      targetId: selectedProposal.id,
      targetType: 'proposal',
      authorName: propAuthor,
      municipality: propMun,
      content: propContent,
    });
    setPropAuthor('');
    setPropContent('');
    setPropCommentSaved(true);
  };

  const proposalComments = selectedProposal
    ? comments.filter((c) => c.targetId === selectedProposal.id)
    : [];

  const totalAmendmentsAllocated = amendments.reduce((acc, a) => acc + a.allocatedValue, 0);
  const currentPageMeta = PAGE_ITEMS.find((p) => p.id === activePage) || PAGE_ITEMS[0];
  const savedAppearance = pgAppearance ?? DEFAULT_APPEARANCE_SETTINGS;
  const liveVisualConfig = pgVisualConfig ?? DEFAULT_VISUAL_BUILDER_CONFIG;
  const savedVisualConfig =
    draftPreviewActive && previewCompareMode === 'after' && draftVisualConfig
      ? draftVisualConfig
      : liveVisualConfig;
  const effectiveAppearance = previewAppearance ?? savedAppearance;
  const effectiveUserProfile = localUser;
  const canEditVisual = Boolean(
    effectiveUserProfile &&
      (effectiveUserProfile.role === 'admin' || effectiveUserProfile.role === 'gestor')
  );

  const handleSavedDraft = useCallback((cfg: VisualBuilderConfig, version?: number) => {
    setDraftVisualConfig(cfg);
    setHasDraft(true);
    if (typeof version === 'number') setDraftVersion(version);
  }, []);

  const handleOpenDraftPreview = useCallback(() => {
    setPreviewCompareMode('after');
    setDraftFeedback('');
    setDraftPreviewActive(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('preview', 'draft');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  const handleExitDraftPreview = useCallback(() => {
    setDraftPreviewActive(false);
    setPreviewViewport('desktop');
    setDraftFeedback('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('preview');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  const handlePublishDraft = useCallback(async () => {
    if (!canEditVisual) {
      setDraftFeedback('Faça login no Painel do Site para publicar o rascunho.');
      return;
    }
    setDraftActionBusy(true);
    setDraftFeedback('');
    try {
      const res = await fetch('/api/site-settings/visual-builder/publish-draft', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        visualBuilder?: Record<string, unknown>;
      };
      if (!res.ok || !data.visualBuilder) {
        throw new Error(data.error || 'Não foi possível publicar o rascunho.');
      }
      setPgVisualConfig(normalizeVisualBuilderConfig(data.visualBuilder));
      setDraftVisualConfig(null);
      setHasDraft(false);
      setDraftVersion(0);
      handleExitDraftPreview();
    } catch (err) {
      setDraftFeedback(err instanceof Error ? err.message : 'Erro ao publicar rascunho.');
    } finally {
      setDraftActionBusy(false);
    }
  }, [canEditVisual, handleExitDraftPreview]);

  const handleDiscardDraft = useCallback(async () => {
    if (!canEditVisual) {
      setDraftFeedback('Faça login no Painel do Site para descartar o rascunho.');
      return;
    }
    setDraftActionBusy(true);
    setDraftFeedback('');
    try {
      const res = await fetch('/api/site-settings/visual-builder/draft', {
        method: 'DELETE',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      if (!res.ok) {
        throw new Error('Não foi possível descartar o rascunho.');
      }
      setDraftVisualConfig(null);
      setHasDraft(false);
      setDraftVersion(0);
      handleExitDraftPreview();
    } catch (err) {
      setDraftFeedback(err instanceof Error ? err.message : 'Erro ao descartar rascunho.');
    } finally {
      setDraftActionBusy(false);
    }
  }, [canEditVisual, handleExitDraftPreview]);

  // If the user clicked "Editar Site" while logged out, switch straight into Visual Edit Mode once authenticated
  useEffect(() => {
    if (pendingVisualEdit && canEditVisual) {
      setPendingVisualEdit(false);
      setAdminOpen(false);
      setAutoEnterEditNonce((n) => n + 1);
    }
  }, [pendingVisualEdit, canEditVisual]);

  const handleOpenAdminModal = useCallback((tab: AdminTabId = 'today') => {
    setPendingVisualEdit(false);
    setAdminInitialTab(tab);
    setAdminOpen(true);
  }, []);

  const handleCloseAdminModal = useCallback(() => {
    setPendingVisualEdit(false);
    setAdminOpen(false);
  }, []);

  const handleLocalAuthSuccess = useCallback((token: string, user: UserProfile) => {
    setLocalToken(token);
    setLocalUser(user);
    if (user.siteId && user.siteId > 0) {
      setActiveSiteId(user.siteId);
    }
  }, []);

  const handleLocalLogout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
    } catch {
      // Clear local state regardless
    }
    setLocalToken(null);
    setLocalUser(null);
    setActiveSupportReason('');
  }, []);

  const handleSwitchSite = useCallback((siteId: number, siteTitle: string, reason: string) => {
    setActiveSiteId(siteId);
    setActiveSiteTitle(siteTitle);
    setActiveSupportReason(reason);
  }, []);

  const handleOpenVisualEditorFromAdmin = useCallback(() => {
    setPendingVisualEdit(false);
    setAdminOpen(false);
    setDraftPreviewActive(false);
    setAutoEnterEditNonce((n) => n + 1);
  }, []);

  return (
    <>
      {draftPreviewActive && (
        <div className="sticky top-0 z-50 bg-[#0F172A] text-white border-b-2 border-[#F59E0B] shadow-md">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#D97706] text-white font-bold uppercase tracking-wider text-[10px]">
                <Eye className="w-3.5 h-3.5" />
                Prévia Segura
              </span>
              <div className="inline-flex border border-white/25 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPreviewCompareMode('after')}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    previewCompareMode === 'after'
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  Depois (Rascunho)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCompareMode('before')}
                  className={`px-2.5 py-1 font-semibold border-l border-white/25 cursor-pointer ${
                    previewCompareMode === 'before'
                      ? 'bg-[#15803D] text-white'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  Antes (No Ar)
                </button>
              </div>
              <div className="hidden md:inline-flex border border-white/25 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`inline-flex items-center gap-1 px-2 py-1 font-medium cursor-pointer ${
                    previewViewport === 'desktop'
                      ? 'bg-white text-[#0F172A]'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Computador
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`inline-flex items-center gap-1 px-2 py-1 font-medium border-l border-white/25 cursor-pointer ${
                    previewViewport === 'mobile'
                      ? 'bg-white text-[#0F172A]'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Celular
                </button>
              </div>
              {!draftVisualConfig && (
                <span className="text-[#FDE68A]">
                  Nenhum rascunho pendente — exibindo versão atual no ar.
                </span>
              )}
              {draftFeedback && <span className="text-[#FCA5A5]">{draftFeedback}</span>}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canEditVisual && draftVisualConfig && (
                <>
                  <button
                    type="button"
                    disabled={draftActionBusy}
                    onClick={() => void handlePublishDraft()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {draftActionBusy ? 'Publicando...' : 'Publicar no Site'}
                  </button>
                  <button
                    type="button"
                    disabled={draftActionBusy}
                    onClick={() => void handleDiscardDraft()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#9A3412] hover:bg-[#7C2D12] text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Descartar
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleExitDraftPreview}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/15 hover:bg-white/25 border border-white/30 text-white font-semibold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Sair da Prévia
              </button>
            </div>
          </div>
        </div>
      )}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <VisualEditorProvider
        savedConfig={savedVisualConfig}
        hasDraft={hasDraft}
        draftVersion={draftVersion}
        siteId={activeSiteId}
        userEmail={effectiveUserProfile?.email || ''}
        canEdit={canEditVisual}
        localToken={localToken}
        activePage={activePage}
        autoEnterNonce={autoEnterEditNonce}
        onSavedConfig={setPgVisualConfig}
        onSavedDraft={handleSavedDraft}
        onOpenDraftPreview={handleOpenDraftPreview}
        onOpenVersionHistory={() => handleOpenAdminModal('history')}
        onRequestAuth={() => {
          setPendingVisualEdit(true);
          setAdminOpen(true);
        }}
      >
        <div
          className={
            draftPreviewActive && previewViewport === 'mobile'
              ? 'max-w-[430px] mx-auto shadow-2xl border-x border-[#CBE2DE] bg-[#F7FBF9]'
              : ''
          }
        >
        <PortalAppShell
          activePage={activePage}
          openPage={openPage}
          currentPageMeta={currentPageMeta}
          effectiveAppearance={effectiveAppearance}
          savedAppearance={savedAppearance}
          setPreviewAppearance={setPreviewAppearance}
          municipalities={municipalities}
          municipalityNames={municipalityNames}
          selectedMunicipality={selectedMunicipality}
          setSelectedMunicipality={setSelectedMunicipality}
          articles={articles}
          proposals={proposals}
          amendments={amendments}
          works={works}
          documents={documents}
          mediaItems={mediaItems}
          alerts={alerts}
          comments={comments}
          ratings={ratings}
          newsletterEditions={newsletterEditions}
          totalAmendmentsAllocated={totalAmendmentsAllocated}
          selectedArticle={selectedArticle}
          setSelectedArticle={setSelectedArticle}
          selectedProposal={selectedProposal}
          setSelectedProposal={setSelectedProposal}
          propAuthor={propAuthor}
          setPropAuthor={setPropAuthor}
          propMun={propMun}
          setPropMun={setPropMun}
          propContent={propContent}
          setPropContent={setPropContent}
          propCommentSaved={propCommentSaved}
          setPropCommentSaved={setPropCommentSaved}
          proposalComments={proposalComments}
          handleProposalCommentSubmit={handleProposalCommentSubmit}
          searchOpen={searchOpen}
          setSearchOpen={setSearchOpen}
          adminOpen={adminOpen}
          adminInitialTab={adminInitialTab}
          resetTokenFromUrl={resetTokenFromUrl}
          onClearResetToken={handleClearResetToken}
          onOpenAdmin={() => handleOpenAdminModal('today')}
          onCloseAdmin={handleCloseAdminModal}
          mobileNavOpen={mobileNavOpen}
          setMobileNavOpen={setMobileNavOpen}
          effectiveUserProfile={effectiveUserProfile}
          activeSiteId={activeSiteId}
          activeSiteTitle={activeSiteTitle}
          activeSupportReason={activeSupportReason}
          hasVisualDraft={hasDraft}
          onLocalAuthSuccess={handleLocalAuthSuccess}
          onLocalLogout={handleLocalLogout}
          onSwitchSite={handleSwitchSite}
          onSavedAppearance={setPgAppearance}
          onOpenVisualEditorFromAdmin={handleOpenVisualEditorFromAdmin}
          onOpenDraftPreview={handleOpenDraftPreview}
          onPortalDataChanged={refreshAllPortalData}
          handleOpenArticleFromSearch={handleOpenArticleFromSearch}
          navigateToSection={navigateToSection}
        />
        </div>
        <VisualEditorOverlay />
      </VisualEditorProvider>
    </>
  );
}

interface PortalAppShellProps {
  activePage: PortalPage;
  openPage: (page: PortalPage) => void;
  currentPageMeta: { id: PortalPage; label: string; shortLabel: string };
  effectiveAppearance: SiteAppearanceSettings;
  savedAppearance: SiteAppearanceSettings;
  setPreviewAppearance: (val: SiteAppearanceSettings | null) => void;
  municipalities: Municipality[];
  municipalityNames: string[];
  selectedMunicipality: string;
  setSelectedMunicipality: (m: string) => void;
  articles: Article[];
  proposals: Proposal[];
  amendments: Amendment[];
  works: PublicWork[];
  documents: PublicDocument[];
  mediaItems: MediaItem[];
  alerts: ServiceAlert[];
  comments: CommentItem[];
  ratings: SatisfactionRating[];
  newsletterEditions: NewsletterEdition[];
  totalAmendmentsAllocated: number;
  selectedArticle: Article | null;
  setSelectedArticle: (a: Article | null) => void;
  selectedProposal: Proposal | null;
  setSelectedProposal: (p: Proposal | null) => void;
  propAuthor: string;
  setPropAuthor: (s: string) => void;
  propMun: string;
  setPropMun: (s: string) => void;
  propContent: string;
  setPropContent: (s: string) => void;
  propCommentSaved: boolean;
  setPropCommentSaved: (b: boolean) => void;
  proposalComments: CommentItem[];
  handleProposalCommentSubmit: (e: React.FormEvent) => Promise<void>;
  searchOpen: boolean;
  setSearchOpen: (b: boolean) => void;
  adminOpen: boolean;
  adminInitialTab: AdminTabId;
  resetTokenFromUrl: string;
  onClearResetToken: () => void;
  onOpenAdmin: () => void;
  onCloseAdmin: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  effectiveUserProfile: UserProfile | null;
  activeSiteId: number;
  activeSiteTitle: string;
  activeSupportReason: string;
  hasVisualDraft: boolean;
  onLocalAuthSuccess: (token: string, user: UserProfile) => void;
  onLocalLogout: () => Promise<void>;
  onSwitchSite: (siteId: number, siteTitle: string, reason: string) => void;
  onSavedAppearance: (settings: SiteAppearanceSettings) => void;
  onOpenVisualEditorFromAdmin: () => void;
  onOpenDraftPreview: () => void;
  onPortalDataChanged: () => Promise<void>;
  handleOpenArticleFromSearch: (article: Article) => void;
  navigateToSection: (sectionId: string) => void;
}

function PortalAppShell({
  activePage,
  openPage,
  currentPageMeta,
  effectiveAppearance,
  savedAppearance,
  setPreviewAppearance,
  municipalities,
  municipalityNames,
  selectedMunicipality,
  setSelectedMunicipality,
  articles,
  proposals,
  amendments,
  works,
  documents,
  mediaItems,
  alerts,
  comments,
  ratings,
  newsletterEditions,
  totalAmendmentsAllocated,
  selectedArticle,
  setSelectedArticle,
  selectedProposal,
  setSelectedProposal,
  propAuthor,
  setPropAuthor,
  propMun,
  setPropMun,
  propContent,
  setPropContent,
  propCommentSaved,
  setPropCommentSaved,
  proposalComments,
  handleProposalCommentSubmit,
  searchOpen,
  setSearchOpen,
  adminOpen,
  adminInitialTab,
  resetTokenFromUrl,
  onClearResetToken,
  onOpenAdmin,
  onCloseAdmin,
  mobileNavOpen,
  setMobileNavOpen,
  effectiveUserProfile,
  activeSiteId,
  activeSiteTitle,
  activeSupportReason,
  hasVisualDraft,
  onLocalAuthSuccess,
  onLocalLogout,
  onSwitchSite,
  onSavedAppearance,
  onOpenVisualEditorFromAdmin,
  onOpenDraftPreview,
  onPortalDataChanged,
  handleOpenArticleFromSearch,
  navigateToSection,
}: PortalAppShellProps) {
  const { isEditMode, toggleEditMode, config, openAddSectionModal, resetToDefault } =
    useVisualEditor();
  const pageSections = config.pages[activePage] || [];

  const renderBuiltinSection = (section: PageSectionItem) => {
    switch (section.builtinKey) {
      case 'home_hero':
        return (
          <section className="relative overflow-hidden bg-[#064E3B] text-white border-b border-[#0E7490]">
            {/* Full-bleed editable background image across 100% of the Hero section */}
            <EditableImage
              alias="foto_capa_walter"
              label="Foto Principal da Capa (Hero)"
              src={SENATOR_PORTRAIT_URL}
              alt="Walter Luiz Heck em palestra com bandeiras e cenário do agronegócio cooperativo"
              overlayPosition="top-right"
              className={`absolute inset-0 w-full h-full object-cover object-[56%_14%] sm:object-[58%_16%] lg:object-[58%_18%] transition-opacity duration-200 ${getOpacityClass(
                effectiveAppearance.heroImageOpacity
              )}`}
            />
            {/* Measured directional scrims controlled by Admin transparency settings */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-[#064E3B] via-[#0369A1]/55 to-[#0369A1]/40 transition-opacity duration-200 ${getOpacityClass(
                effectiveAppearance.heroOverlayOpacity
              )}`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none hidden lg:block absolute inset-0 bg-gradient-to-r from-[#075985] via-[#0369A1]/45 to-transparent transition-opacity duration-200 ${getOpacityClass(
                effectiveAppearance.heroSideOverlayOpacity
              )}`}
            />

            {/* Foreground Editorial Content (~100% viewport height) */}
            <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 lg:py-10 min-h-[calc(100svh-4rem)] lg:max-h-[940px] flex flex-col justify-between">
              <EditableSubBlock alias="faixa_topo_capa" label="Faixa Superior da Capa">
                <div className="border-y border-white/35 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4 text-[10px] sm:text-xs tracking-wider uppercase text-white/95">
                  <span>
                    Crissiumal – RS · Palestrante &amp; Assessor do Dep. Federal Danrlei de Deus
                  </span>
                  <span className="font-mono-tabular text-[#E0F2FE]">
                    +1.000 Palestras · Gestão Municipal &amp; Cooperativismo
                  </span>
                </div>
              </EditableSubBlock>

              {/* Bottom-left editorial block on all viewports */}
              <div className="pt-52 sm:pt-64 lg:pt-20 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
                <div className="max-w-xl xl:max-w-2xl space-y-3.5 sm:space-y-4">
                  <EditableText
                    alias="titulo_capa"
                    as="h1"
                    multiline
                    defaultText="“O que realmente faz uma cidade prosperar é unir gestão pública responsável, associativismo rural e lideranças comprometidas com o futuro do município.”"
                    className="text-xl sm:text-3xl lg:text-[2.35rem] xl:text-[2.65rem] font-display font-medium text-white leading-[1.2] tracking-wide [text-wrap:balance] drop-shadow-xs"
                  />
                  <EditableText
                    alias="texto_capa"
                    as="p"
                    multiline
                    defaultText="Portal de Walter Luiz Heck — técnico em agropecuária, 3x prefeito de Crissiumal, autor do livro em finalização “Por que minha cidade encolheu” e assessor parlamentar na Região Celeiro (RS)."
                    className="text-xs sm:text-base text-[#E0F2FE] leading-relaxed max-w-xl"
                  />

                  <EditableSubBlock alias="botoes_capa" label="Botões da Capa">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1 sm:pt-2">
                      <button
                        type="button"
                        onClick={() => openPage('participar')}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] border border-white/30 transition-colors whitespace-nowrap shadow-sm cursor-pointer"
                      >
                        Convidar Palestra ou Demanda
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openPage('palestras')}
                        className={`inline-flex items-center justify-center gap-2 px-5 py-3 border border-white/50 ${getHeroBadgeBgClass(
                          effectiveAppearance.heroBadgeOpacity
                        )} backdrop-blur-xs text-sm font-semibold text-white hover:bg-[#0C4A6E]/80 transition-colors whitespace-nowrap cursor-pointer`}
                      >
                        Palestras &amp; Cooperativismo
                      </button>
                    </div>
                  </EditableSubBlock>
                </div>

                <EditableSubBlock
                  alias="selo_capa"
                  label="Selo Inferior Direito"
                  className="self-start lg:self-auto shrink-0"
                >
                  <div
                    className={`${getHeroBadgeBgClass(
                      effectiveAppearance.heroBadgeOpacity
                    )} backdrop-blur-xs px-3.5 py-2 text-[11px] sm:text-xs text-white/95 border border-white/25 max-w-full sm:whitespace-nowrap transition-colors duration-200`}
                  >
                    Walter Luiz Heck · Crissiumal/RS · Palestrante e Desenvolvimento Regional
                  </div>
                </EditableSubBlock>
              </div>
            </div>
          </section>
        );

      case 'home_highlights_kpi':
        return (
          <section className="bg-white border-b border-[#CBE2DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
              <EditableSubBlock alias="cards_conceitos_inicio" label="3 Cards de Conceitos">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {proposals.slice(0, 3).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openPage('palestras')}
                      className="text-left bg-[#F0F9FF] border border-[#BAE6FD] hover:border-[#0284C7] p-4 transition-colors block cursor-pointer"
                    >
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#0284C7] block mb-1">
                        {p.code} · {p.axis}
                      </span>
                      <h2 className="text-sm font-display font-semibold text-[#10241D] leading-snug">
                        {p.title}
                      </h2>
                    </button>
                  ))}
                </div>
              </EditableSubBlock>

              <EditableSubBlock alias="painel_numeros_inicio" label="Painel de 4 Números">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-[#CBE2DE]">
                  <div className="bg-[#F0FDF4] border border-[#BBF7D0] p-4">
                    <span className="text-xs text-[#436157] block">
                      Convênios &amp; Recursos Locais
                    </span>
                    <span className="font-mono-tabular text-2xl font-semibold text-[#15803D] mt-1 block">
                      {totalAmendmentsAllocated.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  </div>
                  <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-4">
                    <span className="text-xs text-[#436157] block">Municípios em Rede</span>
                    <span className="font-mono-tabular text-2xl font-semibold text-[#0284C7] mt-1 block">
                      {municipalities.length} cidades
                    </span>
                  </div>
                  <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-4">
                    <span className="text-xs text-[#436157] block">Obras Georreferenciadas</span>
                    <span className="font-mono-tabular text-2xl font-semibold text-[#0369A1] mt-1 block">
                      {works.length} intervenções
                    </span>
                  </div>
                  <div className="bg-[#F0FDF4] border border-[#BBF7D0] p-4">
                    <span className="text-xs text-[#436157] block">Cadernos &amp; Histórias</span>
                    <span className="font-mono-tabular text-2xl font-semibold text-[#15803D] mt-1 block">
                      {documents.length} dossiês abertos
                    </span>
                  </div>
                </div>
              </EditableSubBlock>
            </div>
          </section>
        );

      case 'home_field_press':
        return (
          <section className="py-10 sm:py-12 bg-white border-b border-[#CBE2DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-4 border-b border-[#CBE2DE]">
                <div>
                  <p className="text-xs uppercase tracking-widest font-semibold text-[#15803D] mb-1">
                    Agenda em Campo · Região Celeiro e Comunidades
                  </p>
                  <EditableText
                    alias="titulo_campo"
                    as="h2"
                    defaultText="Escuta Direta nos Encontros Comunitários & Imprensa Regional"
                    className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]"
                  />
                </div>
                <EditableText
                  alias="texto_campo"
                  as="p"
                  multiline
                  defaultText="Diálogo próximo com moradores, jovens produtores rurais e emissoras locais sobre infraestrutura, empregos e desenvolvimento dos municípios."
                  className="text-xs sm:text-sm text-[#436157] max-w-md"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <EditableSubBlock
                  alias="bloco_roda_escuta"
                  label="Bloco Roda de Escuta"
                  className="lg:col-span-7 flex flex-col"
                >
                  <figure className="flex-1 bg-[#F7FBF9] border border-[#CBE2DE] flex flex-col justify-between">
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F0F9FF]">
                      <EditableImage
                        alias="foto_roda_escuta"
                        label="Foto Roda de Escuta Comunitária"
                        src={HOME_COMMUNITY_LISTEN_URL}
                        alt="Walter Luiz Heck ouvindo moradores e lideranças durante encontro comunitário"
                        className="w-full h-full object-cover object-center"
                      />
                    </div>
                    <figcaption className="p-4 sm:p-5 border-t border-[#CBE2DE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5 flex-1">
                        <EditableText
                          alias="titulo_roda_escuta"
                          as="p"
                          defaultText="Roda de Escuta com Produtores e Juventude Rural"
                          className="text-sm font-display font-semibold text-[#10241D]"
                        />
                        <EditableText
                          alias="texto_roda_escuta"
                          as="p"
                          multiline
                          defaultText="Demandas locais levadas diretamente para a articulação regional e palestras."
                          className="text-xs text-[#436157]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => openPage('participar')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Enviar demanda <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </figcaption>
                  </figure>
                </EditableSubBlock>

                <EditableSubBlock
                  alias="bloco_radio_campo"
                  label="Bloco Entrevista Rádio 89.5 FM"
                  className="lg:col-span-5 flex flex-col"
                >
                  <figure className="flex-1 bg-[#F0F9FF] border border-[#BAE6FD] flex flex-col justify-between">
                    <div className="relative aspect-[4/3] sm:aspect-[5/4] lg:flex-1 lg:min-h-[340px] w-full overflow-hidden bg-[#E0F2FE]">
                      <EditableImage
                        alias="foto_radio_campo"
                        label="Foto Entrevista à Rádio 89.5 FM"
                        src={HOME_RADIO_FIELD_URL}
                        alt="Walter Luiz Heck concedendo entrevista à Rádio 89.5 FM durante encontro comunitário"
                        className="w-full h-full object-cover object-[center_14%]"
                      />
                    </div>
                    <figcaption className="p-4 sm:p-5 border-t border-[#BAE6FD] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                      <div className="space-y-0.5 flex-1">
                        <EditableText
                          alias="titulo_radio_campo"
                          as="p"
                          defaultText="Entrevista à Rádio 89.5 FM em Campo"
                          className="text-sm font-display font-semibold text-[#10241D]"
                        />
                        <EditableText
                          alias="texto_radio_campo"
                          as="p"
                          multiline
                          defaultText="Prestação de contas à comunidade sobre obras e cooperativismo."
                          className="text-xs text-[#436157]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => openPage('jornal')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Ver Jornal <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </figcaption>
                  </figure>
                </EditableSubBlock>
              </div>
            </div>
          </section>
        );

      case 'home_directory':
        return (
          <section className="py-10 sm:py-12 bg-[#F7FBF9] border-b border-[#CBE2DE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="mb-6">
                <p className="text-xs uppercase tracking-widest font-semibold text-[#0284C7] mb-1">
                  Navegação por Páginas Dedicadas
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]">
                  Explore as Áreas do Portal
                </h2>
              </div>

              <EditableSubBlock alias="grade_areas_portal" label="Grade de Áreas do Portal">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <button
                    type="button"
                    onClick={() => openPage('jornal')}
                    className="text-left bg-white border border-[#CBE2DE] hover:border-[#0284C7] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#0284C7] font-semibold mb-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Newspaper className="w-4 h-4" />
                          Jornal &amp; Mídia
                        </span>
                        <span className="font-mono-tabular">{articles.length} matérias</span>
                      </div>
                      <h3 className="text-lg font-display font-semibold text-[#10241D] group-hover:text-[#0284C7] mb-1">
                        Diário Agro &amp; Cidades
                      </h3>
                      <p className="text-xs text-[#436157] leading-relaxed">
                        Reportagens da Região Celeiro, cobertura de encontros, galeria fotográfica e
                        relatos de moradores.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                      Abrir página <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPage('palestras')}
                    className="text-left bg-white border border-[#CBE2DE] hover:border-[#0284C7] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#15803D] font-semibold mb-2">
                        <span className="inline-flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4" />
                          Palestras &amp; Cooperativismo
                        </span>
                        <span className="font-mono-tabular">{proposals.length} eixos</span>
                      </div>
                      <h3 className="text-lg font-display font-semibold text-[#10241D] group-hover:text-[#0284C7] mb-1">
                        Gestão Local, Livro &amp; Recursos
                      </h3>
                      <p className="text-xs text-[#436157] leading-relaxed">
                        Conceitos do livro “Por que minha cidade encolheu”, casos do cooperativismo,
                        emendas e dados abertos.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                      Abrir página <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPage('obras')}
                    className="text-left bg-white border border-[#CBE2DE] hover:border-[#0284C7] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#0284C7] font-semibold mb-2">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-4 h-4" />
                          Infraestrutura Regional
                        </span>
                        <span className="font-mono-tabular">{works.length} obras</span>
                      </div>
                      <h3 className="text-lg font-display font-semibold text-[#10241D] group-hover:text-[#0284C7] mb-1">
                        Mapa Interativo de Obras
                      </h3>
                      <p className="text-xs text-[#436157] leading-relaxed">
                        Acompanhe pavimentação da ERS-305, investimentos em Crissiumal e projetos nos
                        municípios vizinhos.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                      Abrir página <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPage('sobre')}
                    className="text-left bg-white border border-[#CBE2DE] hover:border-[#0284C7] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#15803D] font-semibold mb-2">
                        <span className="inline-flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4" />
                          Biografia &amp; Contatos
                        </span>
                        <span className="font-mono-tabular">{documents.length} cadernos</span>
                      </div>
                      <h3 className="text-lg font-display font-semibold text-[#10241D] group-hover:text-[#0284C7] mb-1">
                        Trajetória, Acervo &amp; Convites
                      </h3>
                      <p className="text-xs text-[#436157] leading-relaxed">
                        Histórico em Crissiumal, assessoria ao deputado Danrlei de Deus, acervo de
                        palestras e contato direto.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                      Abrir página <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPage('participar')}
                    className="text-left bg-[#F0FDF4] border border-[#BBF7D0] hover:border-[#15803D] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer group sm:col-span-2 lg:col-span-2"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#15803D] font-semibold mb-2">
                        <span className="inline-flex items-center gap-1.5">
                          <ClipboardCheck className="w-4 h-4" />
                          Escuta sem Login
                        </span>
                        <span className="font-mono-tabular">Protocolo em tempo real</span>
                      </div>
                      <h3 className="text-lg font-display font-semibold text-[#10241D] group-hover:text-[#15803D] mb-1">
                        Solicitações Comunitárias, Protocolo &amp; Newsletter Semanal
                      </h3>
                      <p className="text-xs text-[#436157] leading-relaxed max-w-2xl">
                        Registre demandas da sua cidade ou cooperativa sem precisar criar conta,
                        acompanhe seu número de protocolo ao vivo, avalie serviços e assine o boletim
                        semanal.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                      Abrir página de participação <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </div>
              </EditableSubBlock>
            </div>
          </section>
        );

      case 'home_weather':
        return (
          <WeatherAndAlertsStrip
            municipalities={municipalities}
            selectedMunicipality={selectedMunicipality}
            onSelectMunicipality={setSelectedMunicipality}
            alerts={alerts}
            onOpenSearch={() => setSearchOpen(true)}
          />
        );

      case 'jornal_main':
        return (
          <NewspaperAndMediaSection
            articles={articles}
            comments={comments}
            mediaItems={mediaItems}
            municipalities={municipalityNames}
            selectedArticle={selectedArticle}
            onSelectArticle={setSelectedArticle}
            mediaOverlayOpacity={effectiveAppearance.mediaOverlayOpacity}
          />
        );

      case 'obras_main':
        return (
          <PublicWorksMapSection
            works={works}
            municipalities={municipalityNames}
            selectedMunicipalityFilter={selectedMunicipality}
          />
        );

      case 'palestras_main':
        return (
          <TransparencyAndFederalSection
            proposals={proposals}
            amendments={amendments}
            onSelectProposalForComment={(prop) => {
              setSelectedProposal(prop);
              setPropCommentSaved(false);
            }}
          />
        );

      case 'sobre_main':
        return (
          <SenatorAboutAndDocsSection
            documents={documents}
            municipalities={municipalityNames}
          />
        );

      case 'participar_main':
        return (
          <CitizenEngagementSection
            municipalities={municipalityNames}
            ratings={ratings}
            newsletterEditions={newsletterEditions}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FBF9] text-[#10241D]">
      {/* Clean 3-Zone Responsive Header */}
      <header
        className={`sticky top-0 z-40 ${getHeaderBgClass(
          effectiveAppearance.headerOpacity
        )} backdrop-blur-xs border-b border-[#CBE2DE] transition-colors duration-200`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => openPage('inicio')}
            className="font-display text-base sm:text-xl font-bold tracking-tight text-[#10241D] hover:text-[#0284C7] transition-colors whitespace-nowrap shrink-0 cursor-pointer text-left"
          >
            Walter Luiz Heck
          </button>

          {/* Zone 2: Desktop Multi-Page Navigation */}
          <nav aria-label="Navegação principal" className="hidden lg:flex items-center gap-5 text-sm font-medium">
            {PAGE_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openPage(item.id)}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-[#0284C7] border-[#0284C7] font-semibold'
                      : 'text-[#436157] border-transparent hover:text-[#0284C7]'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search, Visual Edit Mode, Admin & Mobile Menu */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Busca Avançada"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 border border-[#BAE6FD] bg-[#F0F9FF] text-xs font-medium text-[#0369A1] hover:border-[#0284C7] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Buscar</span>
            </button>

            <button
              type="button"
              onClick={toggleEditMode}
              title="Ativar Modo Gestor Visual para editar fotos, textos, seções e aliases direto no site"
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                isEditMode
                  ? 'bg-[#0C4A6E] text-[#7DD3FC] border-[#38BDF8] shadow-xs'
                  : 'bg-[#0284C7] hover:bg-[#0369A1] text-white border-[#0284C7]'
              }`}
            >
              {isEditMode ? (
                <>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Sair Edição</span>
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Editar Site</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {effectiveUserProfile ? 'Painel Gestor' : 'Painel Editorial'}
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileNavOpen}
              className="lg:hidden p-2 text-[#10241D] border border-[#CBE2DE] bg-white hover:border-[#0284C7] cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Navigation Drawer */}
        {mobileNavOpen && (
          <nav
            aria-label="Menu móvel"
            className="lg:hidden border-t border-[#CBE2DE] bg-white px-4 py-3 flex flex-col gap-1 text-sm font-medium shadow-md"
          >
            {PAGE_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openPage(item.id)}
                  className={`text-left px-3 py-2.5 transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-[#F0F9FF] text-[#0284C7] border-[#BAE6FD] font-semibold'
                      : 'border-transparent text-[#10241D] hover:bg-[#F7FBF9]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                toggleEditMode();
              }}
              className="mt-1 text-left px-3 py-2.5 bg-[#0284C7] text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
              {isEditMode ? 'Sair do Modo Gestor Visual' : 'Editar Site (Modo Gestor Visual)'}
            </button>
          </nav>
        )}
      </header>

      {/* Subpage Breadcrumb & Quick Switcher when viewing an internal page */}
      {activePage !== 'inicio' && (
        <div className="bg-[#F0F9FF] border-b border-[#BAE6FD]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => openPage('inicio')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#0284C7] hover:text-[#0369A1] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar ao Início
              </button>
              <span className="text-[#94A3B8]" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#10241D]">{currentPageMeta.label}</span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {PAGE_ITEMS.filter((p) => p.id !== 'inicio').map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openPage(item.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    activePage === item.id
                      ? 'bg-[#0284C7] text-white border-[#0284C7]'
                      : 'bg-white text-[#436157] border-[#BAE6FD] hover:border-[#0284C7]'
                  }`}
                >
                  {item.shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <main id="inicio" className={`flex-1 ${isEditMode ? 'pb-24' : ''}`}>
        {pageSections.map((section, idx) => (
          <EditableSectionFrame
            key={section.id}
            page={activePage}
            section={section}
            index={idx}
            total={pageSections.length}
          >
            {section.kind === 'custom' ? (
              <CustomPageSection page={activePage} section={section} onNavigatePage={openPage} />
            ) : (
              renderBuiltinSection(section)
            )}
          </EditableSectionFrame>
        ))}

        {isEditMode && pageSections.length === 0 && (
          <div className="max-w-3xl mx-auto my-12 p-8 bg-white border-2 border-dashed border-[#0284C7] text-center space-y-4">
            <h2 className="text-xl font-display font-semibold text-[#10241D]">
              Esta página está sem seções no momento
            </h2>
            <p className="text-sm text-[#436157]">
              Adicione um novo bloco personalizado (imagem + 2 textos, carrossel, 2 colunas ou
              comunicado) ou restaure o layout padrão do portal.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openAddSectionModal(activePage)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Adicionar Seção
              </button>
              <button
                type="button"
                onClick={resetToDefault}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1] text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restaurar Layout Padrão
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Clean Institutional Footer in Deep Agro Green */}
      <footer className="bg-[#0F3D21] text-[#F7FBF9] py-10 sm:py-12 border-t-4 border-[#0EA5E9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5">
            <h2 className="font-display text-2xl font-semibold mb-2">Walter Luiz Heck</h2>
            <p className="text-sm text-[#D1FAE5] leading-relaxed max-w-md">
              Palestrante (+1.000 palestras), técnico em agropecuária, ex-prefeito de Crissiumal
              (RS) por três mandatos e assessor parlamentar do deputado federal Danrlei de Deus
              Hinterholz.
            </p>
          </div>
          <div className="md:col-span-4 text-sm space-y-2 text-[#E0F2FE]">
            <p className="font-semibold text-white">Páginas do Portal</p>
            <div className="grid grid-cols-2 gap-2 text-left">
              <button
                type="button"
                onClick={() => openPage('inicio')}
                className="text-left hover:text-white cursor-pointer"
              >
                Início &amp; Clima
              </button>
              <button
                type="button"
                onClick={() => openPage('jornal')}
                className="text-left hover:text-white cursor-pointer"
              >
                Jornal Agro &amp; Cidades
              </button>
              <button
                type="button"
                onClick={() => openPage('palestras')}
                className="text-left hover:text-white cursor-pointer"
              >
                Palestras &amp; Livro
              </button>
              <button
                type="button"
                onClick={() => openPage('obras')}
                className="text-left hover:text-white cursor-pointer"
              >
                Mapa de Obras
              </button>
              <button
                type="button"
                onClick={() => openPage('sobre')}
                className="text-left hover:text-white cursor-pointer"
              >
                Trajetória &amp; Docs
              </button>
              <button
                type="button"
                onClick={() => openPage('participar')}
                className="text-left hover:text-white cursor-pointer"
              >
                Protocolo Cidadão
              </button>
            </div>
          </div>
          <div className="md:col-span-3 text-sm text-[#E0F2FE] space-y-1.5">
            <p className="font-semibold text-white">Palestras &amp; Assessoria Regional</p>
            <p>Crissiumal – RS · Região Celeiro / Noroeste</p>
            <p className="font-mono-tabular text-xs break-all">
              (55) 9 9157-2132 · heckmotivacional@gmail.com
            </p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-2 underline text-xs text-white hover:text-[#7DD3FC] cursor-pointer"
            >
              Acesso Editorial &amp; Gestores
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-white/20 flex flex-col sm:flex-row justify-between gap-2 text-xs text-[#BAE6FD]">
          <span>
            © 2026 Walter Luiz Heck — Crissiumal/RS · Desenvolvimento Regional e Agrocooperativismo.
          </span>
          <span>Escuta Comunitária sem Login · Protocolo em Tempo Real</span>
        </div>
      </footer>

      {/* Proposal Citizen Suggestions Modal */}
      {selectedProposal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sugestões cidadãs para proposta"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#DFD9CE] max-w-xl w-full p-5 sm:p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#DFD9CE]">
              <span className="font-mono-tabular text-xs font-semibold text-[#15803D]">
                {selectedProposal.code} · {selectedProposal.status}
              </span>
              <button
                type="button"
                onClick={() => setSelectedProposal(null)}
                aria-label="Fechar sugestões"
                className="p-1 text-[#57534E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <h3 className="text-xl font-display font-semibold text-[#10241D] mb-2">
              {selectedProposal.title}
            </h3>
            <p className="text-sm text-[#436157] mb-5">{selectedProposal.summary}</p>

            <form
              onSubmit={handleProposalCommentSubmit}
              className="bg-[#F0F9FF] border border-[#BAE6FD] p-4 space-y-3 mb-5"
            >
              <p className="text-xs font-semibold text-[#10241D] inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#0284C7]" />
                Deixar sugestão para esta pauta
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Seu nome"
                  value={propAuthor}
                  onChange={(e) => setPropAuthor(e.target.value)}
                  className="bg-white border border-[#CBE2DE] px-3 py-2 text-xs"
                />
                <select
                  value={propMun}
                  onChange={(e) => setPropMun(e.target.value)}
                  className="bg-white border border-[#CBE2DE] px-3 py-2 text-xs"
                >
                  {municipalityNames.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                required
                minLength={5}
                rows={3}
                placeholder="Como esta pauta ou relato pode contribuir para sua cidade?"
                value={propContent}
                onChange={(e) => setPropContent(e.target.value)}
                className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-xs"
              />
              <div className="flex items-center justify-between">
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Enviar Sugestão
                </button>
                {propCommentSaved && (
                  <span className="text-xs text-[#15803D] font-medium">
                    Sugestão publicada!
                  </span>
                )}
              </div>
            </form>

            <div className="space-y-2.5">
              {proposalComments.map((c) => (
                <div key={c.id} className="border border-[#CBE2DE] p-3 text-xs">
                  <p className="text-[#436157] mb-1">
                    <strong className="text-[#10241D]">{c.authorName}</strong> · {c.municipality}
                  </p>
                  <p className="text-[#10241D]">{c.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Advanced Global Search Modal */}
      <AdvancedSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        articles={articles}
        proposals={proposals}
        works={works}
        amendments={amendments}
        documents={documents}
        municipalities={municipalityNames}
        onOpenArticle={handleOpenArticleFromSearch}
        onNavigateSection={navigateToSection}
      />

      {/* Centralized Self-Service & Provider Admin Portal */}
      <AdminDashboardModal
        open={adminOpen}
        initialTab={adminInitialTab}
        initialResetToken={resetTokenFromUrl}
        onClearResetToken={onClearResetToken}
        onClose={onCloseAdmin}
        currentUser={effectiveUserProfile}
        activeSiteId={activeSiteId}
        activeSiteTitle={activeSiteTitle}
        activeSupportReason={activeSupportReason}
        hasVisualDraft={hasVisualDraft}
        municipalities={municipalityNames}
        appearance={savedAppearance}
        onPreviewAppearance={setPreviewAppearance}
        onSavedAppearance={onSavedAppearance}
        onAuthSuccess={onLocalAuthSuccess}
        onLogout={onLocalLogout}
        onSwitchSite={onSwitchSite}
        onOpenVisualEditor={onOpenVisualEditorFromAdmin}
        onOpenDraftPreview={onOpenDraftPreview}
        onPortalDataChanged={onPortalDataChanged}
      />
    </div>
  );
}
