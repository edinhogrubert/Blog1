// 100% PostgreSQL Express API Client — Zero Firebase dependencies
import type {
  Amendment,
  Article,
  CitizenRequest,
  CommentItem,
  ContactMessage,
  EngagementEvent,
  MediaFileRecord,
  MediaItem,
  Municipality,
  MuralAd,
  NewsletterEdition,
  NewsletterSubscriber,
  Proposal,
  PublicDocument,
  PublicWork,
  RequestCategory,
  RequestStatus,
  SatisfactionArea,
  SatisfactionRating,
  ServiceAlert,
  SiteAppearanceSettings,
  VisualBuilderConfig,
} from '../types/portal';

export interface PublicPortalBundle {
  siteId: number;
  municipalities: Municipality[];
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
  muralAds?: MuralAd[];
}

export interface StaffCmsBundle {
  siteId: number;
  articles: Article[];
  works: PublicWork[];
  proposals: Proposal[];
  amendments: Amendment[];
  documents: PublicDocument[];
  alerts: ServiceAlert[];
  newsletterEditions: NewsletterEdition[];
  muralAds?: MuralAd[];
  citizenRequests: CitizenRequest[];
  contactMessages: ContactMessage[];
  subscribers: NewsletterSubscriber[];
  metrics: {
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
  };
  activeVisualDrafts: Array<{
    ownerEmail: string;
    version: number;
    updatedBy: string;
    updatedAt: string;
  }>;
  staleWarnings: {
    staleWorks: Array<{ id: string; type: 'work'; title: string; updatedAt: string }>;
    noRecentNews: boolean;
  };
}

let activeApiToken: string | null = null;
let activeApiSiteId: number | null = null;
let activeSupportReason = '';

export function setApiClientContext(params: {
  token?: string | null;
  siteId?: number | null;
  supportReason?: string;
}) {
  if ('token' in params) activeApiToken = params.token ?? null;
  if ('siteId' in params) activeApiSiteId = params.siteId ?? null;
  if (typeof params.supportReason === 'string') activeSupportReason = params.supportReason;
}

export function buildApiHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(extra || {}),
  };
  if (activeApiToken) {
    headers['Authorization'] = `Bearer ${activeApiToken}`;
  }
  if (activeApiSiteId && activeApiSiteId > 0) {
    headers['X-Site-Id'] = String(activeApiSiteId);
  }
  if (activeSupportReason) {
    headers['X-Support-Reason'] = activeSupportReason;
  }
  return headers;
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...buildApiHeaders(init?.body ? { 'Content-Type': 'application/json' } : undefined),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data?.error || 'Não foi possível completar a operação no servidor.');
  }
  return data;
}

// ============================================================================
// PUBLIC DATA FETCH & LIVE SSE SUBSCRIPTION (WITH GRACEFUL POLLING FALLBACK)
// ============================================================================
export async function fetchPublicPortalBundle(siteId?: number): Promise<PublicPortalBundle> {
  const qs = siteId ? `?siteId=${siteId}` : '';
  return apiRequest<PublicPortalBundle>(`/api/cms/public${qs}`);
}

export function subscribePortalLiveEvents(
  onEvent: (evt: { type: string; resource?: string; protocolCode?: string }) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let eventSource: EventSource | null = null;
  let closed = false;

  // Periodic light fallback polling (every 60s) if SSE is blocked by a proxy
  const pollTimer = window.setInterval(() => {
    onEvent({ type: 'poll_refresh' });
  }, 60000);

  if (typeof EventSource !== 'undefined') {
    try {
      const qs = activeApiSiteId ? `?siteId=${activeApiSiteId}` : '';
      eventSource = new EventSource(`/api/events${qs}`);
      eventSource.onmessage = (e) => {
        if (closed) return;
        try {
          const parsed = JSON.parse(e.data) as {
            type: string;
            resource?: string;
            protocolCode?: string;
          };
          if (parsed.type !== 'connected') {
            onEvent(parsed);
          }
        } catch {
          // ignore malformed SSE frame
        }
      };
    } catch {
      // Fallback polling keeps data fresh cleanly
    }
  }

  return () => {
    closed = true;
    window.clearInterval(pollTimer);
    eventSource?.close();
  };
}

// ============================================================================
// CITIZEN PARTICIPATION (PUBLIC API)
// ============================================================================
export async function submitCitizenRequest(input: {
  citizenName: string;
  citizenContact: string;
  municipality: string;
  neighborhood: string;
  category: RequestCategory;
  urgency: 'Normal' | 'Prioritária' | 'Urgente';
  description: string;
}): Promise<string> {
  const res = await apiRequest<{ protocolCode: string }>('/api/public/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.protocolCode;
}

export function subscribeProtocolTracker(
  protocolCode: string,
  onData: (tracker: CitizenRequest | null) => void,
  onNotFound: () => void
): () => void {
  const cleanCode = protocolCode.trim().toUpperCase();
  let cancelled = false;

  const loadOnce = async () => {
    try {
      const res = await fetch(`/api/public/protocols/${encodeURIComponent(cleanCode)}`, {
        credentials: 'include',
      });
      if (cancelled) return;
      if (res.status === 404) {
        onData(null);
        onNotFound();
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as { tracker?: CitizenRequest };
      if (json.tracker && !cancelled) {
        onData(json.tracker);
      }
    } catch {
      // Ignore transient network failures
    }
  };

  void loadOnce();

  const unsubSse = subscribePortalLiveEvents((evt) => {
    if (
      evt.type === 'poll_refresh' ||
      (evt.type === 'protocol_updated' &&
        (!evt.protocolCode || evt.protocolCode.toUpperCase() === cleanCode))
    ) {
      void loadOnce();
    }
  });

  return () => {
    cancelled = true;
    unsubSse();
  };
}

export async function submitComment(input: {
  targetId: string;
  targetType: 'article' | 'proposal';
  authorName: string;
  municipality: string;
  content: string;
}): Promise<void> {
  await apiRequest('/api/public/comments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function submitSatisfactionRating(input: {
  area: SatisfactionArea;
  municipality: string;
  score: number;
  feedback?: string;
}): Promise<void> {
  await apiRequest('/api/public/ratings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function subscribeNewsletter(input: {
  name: string;
  email: string;
  municipality: string;
}): Promise<void> {
  await apiRequest('/api/public/newsletter', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function sendContactMessage(input: {
  senderName: string;
  senderEmail: string;
  municipality: string;
  subject: string;
  message: string;
}): Promise<void> {
  await apiRequest('/api/public/contact', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function logEngagementEvent(input: {
  eventType: EngagementEvent['eventType'];
  targetId: string;
  channel?: string;
  municipality?: string;
}): Promise<void> {
  try {
    void fetch('/api/engagement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: input.eventType,
        targetId: input.targetId,
        channel: input.channel || '',
        municipality: input.municipality || '',
      }),
    }).catch(() => {});
  } catch {
    // Non-blocking
  }
}

// ============================================================================
// STAFF CMS & OPERATIONS API (100% POSTGRESQL)
// ============================================================================
export async function fetchStaffCmsBundle(): Promise<StaffCmsBundle> {
  return apiRequest<StaffCmsBundle>('/api/cms/staff');
}

export async function createArticle(
  data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'> & { position?: number }
): Promise<{ article?: { id?: number; slugId?: string; sortOrder?: number } }> {
  return apiRequest('/api/cms/articles', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateArticle(
  idOrCode: string | number,
  updates: Partial<{
    title: string;
    subtitle: string;
    body: string;
    imageUrl: string;
    publishedAt: string;
    status: 'published' | 'draft';
    author: string;
    category: string;
    municipality: string;
  }>
): Promise<void> {
  await apiRequest(`/api/cms/articles/${encodeURIComponent(String(idOrCode))}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function moveArticlePosition(
  idOrCode: string | number,
  options: { position?: number; delta?: number }
): Promise<{ position: number; postCode: number }> {
  return apiRequest(`/api/cms/articles/${encodeURIComponent(String(idOrCode))}/position`, {
    method: 'PATCH',
    body: JSON.stringify(options),
  });
}

export async function deleteArticle(idOrCode: string | number): Promise<void> {
  await apiRequest(`/api/cms/articles/${encodeURIComponent(String(idOrCode))}`, {
    method: 'DELETE',
  });
}

export async function updateArticleStatus(
  id: string | number,
  status: 'published' | 'draft'
): Promise<void> {
  await apiRequest(`/api/cms/articles/${encodeURIComponent(String(id))}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function createMuralAd(data: {
  title: string;
  description?: string;
  imageUrl?: string;
  linkUrl?: string;
  afterPosition: number;
  active?: boolean;
}): Promise<void> {
  await apiRequest('/api/cms/mural-ads', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateMuralAd(
  id: number,
  updates: Partial<{
    title: string;
    description: string;
    imageUrl: string;
    linkUrl: string;
    afterPosition: number;
    active: boolean;
  }>
): Promise<void> {
  await apiRequest(`/api/cms/mural-ads/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function deleteMuralAd(id: number): Promise<void> {
  await apiRequest(`/api/cms/mural-ads/${id}`, {
    method: 'DELETE',
  });
}

export async function createPublicWork(
  data: Omit<PublicWork, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  await apiRequest('/api/cms/works', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updatePublicWorkProgress(
  id: string,
  updates: {
    status: PublicWork['status'];
    progressPercent: number;
    description: string;
    imageUrl?: string;
  }
): Promise<void> {
  await apiRequest(`/api/cms/works/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function createProposal(
  data: Omit<Proposal, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  await apiRequest('/api/cms/proposals', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateProposal(
  id: string,
  updates: Omit<Proposal, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  await apiRequest(`/api/cms/proposals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function createAmendment(
  data: Omit<Amendment, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  await apiRequest('/api/cms/amendments', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateAmendment(
  id: string,
  updates: Omit<Amendment, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  await apiRequest(`/api/cms/amendments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function createPublicDocument(
  data: Omit<PublicDocument, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  await apiRequest('/api/cms/documents', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function createServiceAlert(
  data: Omit<ServiceAlert, 'id' | 'createdAt'>
): Promise<void> {
  await apiRequest('/api/cms/alerts', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function removeDocument(
  collectionName:
    | 'articles'
    | 'publicWorks'
    | 'proposals'
    | 'amendments'
    | 'publicDocuments'
    | 'serviceAlerts',
  id: string
): Promise<void> {
  const map: Record<string, string> = {
    articles: 'articles',
    publicWorks: 'works',
    proposals: 'proposals',
    amendments: 'amendments',
    publicDocuments: 'documents',
    serviceAlerts: 'alerts',
  };
  const resource = map[collectionName];
  if (!resource) throw new Error('Tipo de registro inválido.');
  await apiRequest(`/api/cms/${resource}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateCitizenRequestStatus(
  protocolCode: string,
  updates: {
    status: RequestStatus;
    assignedDepartment: string;
    managerNotes: string;
  }
): Promise<void> {
  await apiRequest(`/api/cms/requests/${encodeURIComponent(protocolCode)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function markContactMessageReplied(id: string): Promise<void> {
  await apiRequest(`/api/cms/contacts/${encodeURIComponent(id)}/reply`, {
    method: 'PATCH',
  });
}

export async function publishNewsletterEdition(data: {
  editionNumber: number;
  subject: string;
  highlights: string;
  recipientCount: number;
  sentByEmail: string;
}): Promise<void> {
  await apiRequest('/api/cms/newsletter/editions', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function saveSiteAppearance(
  settings: SiteAppearanceSettings,
  summary = 'Aparência e contrastes atualizados'
): Promise<void> {
  await apiRequest('/api/site-settings/appearance', {
    method: 'PUT',
    body: JSON.stringify({ appearance: settings, summary }),
  });
}

export async function saveVisualBuilder(
  config: VisualBuilderConfig,
  summary = 'Alterações visuais publicadas no site'
): Promise<void> {
  await apiRequest('/api/site-settings/visual-builder', {
    method: 'PUT',
    body: JSON.stringify({ config, summary }),
  });
}

export async function uploadMediaFileApi(params: {
  dataUrl: string;
  filename: string;
}): Promise<{ url: string; file: MediaFileRecord }> {
  return apiRequest<{ url: string; file: MediaFileRecord }>('/api/media/upload', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function listMediaFilesApi(includeDeleted = true): Promise<MediaFileRecord[]> {
  const res = await apiRequest<{ files: MediaFileRecord[] }>(
    `/api/media?includeDeleted=${includeDeleted ? 'true' : 'false'}`
  );
  return res.files || [];
}

export async function softDeleteMediaFileApi(id: number): Promise<void> {
  await apiRequest(`/api/media/${id}`, { method: 'DELETE' });
}

export async function restoreMediaFileApi(id: number): Promise<void> {
  await apiRequest(`/api/media/${id}/restore`, { method: 'POST' });
}
