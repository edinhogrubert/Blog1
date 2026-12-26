import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  clampText,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
} from '../lib/firebase';
import { clampAppearanceSettings, DEFAULT_APPEARANCE_SETTINGS } from '../lib/appearance';
import { DEFAULT_VISUAL_BUILDER_CONFIG, normalizeVisualBuilderConfig } from '../lib/visualBuilder';
import {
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
} from '../data/seedData';
import type {
  Amendment,
  Article,
  CitizenRequest,
  CommentItem,
  ContactMessage,
  EngagementEvent,
  MediaItem,
  Municipality,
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
  UserProfile,
  VisualBuilderConfig,
} from '../types/portal';

// Subscribe to a public Firestore collection with fallback to initial seed data if empty
export function subscribeCollection<T extends { id: string }>(
  collectionName: string,
  fallbackItems: T[],
  onData: (items: T[]) => void,
  orderByField?: string
): Unsubscribe {
  const colRef = collection(db, collectionName);
  const q = orderByField ? query(colRef, orderBy(orderByField, 'desc')) : colRef;

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty && fallbackItems.length > 0) {
        onData(fallbackItems);
        return;
      }
      const docs = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<T, 'id'>),
      })) as T[];
      onData(docs);
    },
    (error) => {
      // Fall back gracefully on public collections only if offline, otherwise report structured error
      if (error.message?.includes('permission-denied')) {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      }
      onData(fallbackItems);
    }
  );
}

// Seed initial Firestore data when authenticated admin initializes empty collections
export async function seedInitialDatabaseIfEmpty(): Promise<number> {
  try {
    const isCollectionEmpty = async (colName: string): Promise<boolean> => {
      const snap = await getDocs(query(collection(db, colName), limit(1)));
      return snap.empty;
    };

    const [
      emptyMun,
      emptyArt,
      emptyProp,
      emptyAm,
      emptyWorks,
      emptyDocs,
      emptyMedia,
      emptyAlerts,
      emptyComments,
      emptyRatings,
      emptyNews,
      emptyTrackers,
    ] = await Promise.all([
      isCollectionEmpty('municipalities'),
      isCollectionEmpty('articles'),
      isCollectionEmpty('proposals'),
      isCollectionEmpty('amendments'),
      isCollectionEmpty('publicWorks'),
      isCollectionEmpty('publicDocuments'),
      isCollectionEmpty('mediaItems'),
      isCollectionEmpty('serviceAlerts'),
      isCollectionEmpty('comments'),
      isCollectionEmpty('satisfactionRatings'),
      isCollectionEmpty('newsletterEditions'),
      isCollectionEmpty('requestTrackers'),
    ]);

    const batch = writeBatch(db);
    let count = 0;

    if (emptyMun) {
      for (const item of INITIAL_MUNICIPALITIES) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'municipalities', id), rest);
        count++;
      }
    }
    if (emptyArt) {
      for (const item of INITIAL_ARTICLES) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'articles', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyProp) {
      for (const item of INITIAL_PROPOSALS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'proposals', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyAm) {
      for (const item of INITIAL_AMENDMENTS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'amendments', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyWorks) {
      for (const item of INITIAL_PUBLIC_WORKS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'publicWorks', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyDocs) {
      for (const item of INITIAL_DOCUMENTS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'publicDocuments', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyMedia) {
      for (const item of INITIAL_MEDIA_ITEMS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'mediaItems', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyAlerts) {
      for (const item of INITIAL_ALERTS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'serviceAlerts', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyComments) {
      for (const item of INITIAL_COMMENTS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'comments', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyRatings) {
      for (const item of INITIAL_RATINGS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'satisfactionRatings', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }
    if (emptyNews) {
      for (const item of INITIAL_NEWSLETTER_EDITIONS) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'newsletterEditions', id), { ...rest, createdAt: serverTimestamp() });
        count++;
      }
    }

    if (emptyTrackers) {
      const sampleRequests = [
        {
          protocolCode: 'GAB-2026-4102',
          citizenName: 'Marcos Vinícius Weber',
          citizenContact: 'marcos.weber@exemplo.br',
          municipality: 'Crissiumal',
          neighborhood: 'Cruzeiro do Lajeado',
          category: 'Pavimentação e Vias' as RequestCategory,
          urgency: 'Prioritária' as const,
          description: 'Solicitação de cascalhamento e melhoria de acesso vicinal para escoamento de leite próximo à comunidade do Cruzeiro do Lajeado.',
          status: 'em_execucao' as RequestStatus,
          assignedDepartment: 'Secretaria de Obras — Crissiumal',
          managerNotes: 'Equipe técnica realizou vistoria e incluiu o trecho no cronograma de patrulha rural desta semana.',
        },
        {
          protocolCode: 'GAB-2026-4189',
          citizenName: 'Ana Paula Schneider',
          citizenContact: '(55) 99812-4401',
          municipality: 'Horizontina',
          neighborhood: 'Centro',
          category: 'Saneamento e Drenagem' as RequestCategory,
          urgency: 'Urgente' as const,
          description: 'Limpeza preventiva de galeria pluvial obstruída após chuva forte no acesso ao distrito industrial.',
          status: 'encaminhado' as RequestStatus,
          assignedDepartment: 'Defesa Civil e Obras de Horizontina',
          managerNotes: 'Pedido protocolado e encaminhado à equipe municipal responsável.',
        },
      ];

      for (const req of sampleRequests) {
        const existingTracker = await getDoc(doc(db, 'requestTrackers', req.protocolCode));
        if (!existingTracker.exists()) {
          batch.set(doc(db, 'citizenRequests', req.protocolCode), {
            ...req,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'requestTrackers', req.protocolCode), {
            protocolCode: req.protocolCode,
            municipality: req.municipality,
            neighborhood: req.neighborhood,
            category: req.category,
            urgency: req.urgency,
            status: req.status,
            assignedDepartment: req.assignedDepartment,
            managerNotes: req.managerNotes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          count += 2;
        }
      }
    }

    if (count === 0) {
      return 0;
    }

    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialDatabase');
  }
}

// Ensure authenticated user profile exists in Firestore
export async function syncUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const email = clampText(user.email || 'usuario@portal.local', 120);
    const isOwner = email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    const newProfile: UserProfile = {
      uid: user.uid,
      email,
      displayName: clampText(user.displayName || email.split('@')[0], 100),
      role: isOwner ? 'admin' : 'cidadao',
      municipality: 'Crissiumal',
    };
    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

// Citizen: Submit a new service request atomically (citizenRequests + requestTrackers)
export async function submitCitizenRequest(input: {
  citizenName: string;
  citizenContact: string;
  municipality: string;
  neighborhood: string;
  category: RequestCategory;
  urgency: 'Normal' | 'Prioritária' | 'Urgente';
  description: string;
}): Promise<string> {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const protocolCode = `GAB-2026-${randomDigits}`;
  const batch = writeBatch(db);

  const fullPayload = {
    protocolCode,
    citizenName: clampText(input.citizenName, 100),
    citizenContact: clampText(input.citizenContact, 120),
    municipality: clampText(input.municipality, 80),
    neighborhood: clampText(input.neighborhood, 80),
    category: input.category,
    urgency: input.urgency,
    description: clampText(input.description, 1500),
    status: 'recebido' as RequestStatus,
    assignedDepartment: 'Triagem Regional — Crissiumal',
    managerNotes: 'Solicitação registrada pelo cidadão. Aguardando análise inicial da equipe municipal.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trackerPayload = {
    protocolCode,
    municipality: fullPayload.municipality,
    neighborhood: fullPayload.neighborhood,
    category: fullPayload.category,
    urgency: fullPayload.urgency,
    status: fullPayload.status,
    assignedDepartment: fullPayload.assignedDepartment,
    managerNotes: fullPayload.managerNotes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'citizenRequests', protocolCode), fullPayload);
  batch.set(doc(db, 'requestTrackers', protocolCode), trackerPayload);

  try {
    await batch.commit();
    return protocolCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `citizenRequests/${protocolCode}`);
  }
}

// Citizen: Real-time listener on a specific protocol tracker (no PII)
export function subscribeProtocolTracker(
  protocolCode: string,
  onData: (tracker: CitizenRequest | null) => void,
  onNotFound: () => void
): Unsubscribe {
  const cleanCode = protocolCode.trim().toUpperCase();
  const ref = doc(db, 'requestTrackers', cleanCode);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        onNotFound();
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<CitizenRequest, 'id'>) });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `requestTrackers/${cleanCode}`);
    }
  );
}

// Staff (Admin or Municipal Manager): Update citizen request status atomically
export async function updateCitizenRequestStatus(
  protocolCode: string,
  updates: {
    status: RequestStatus;
    assignedDepartment: string;
    managerNotes: string;
  }
): Promise<void> {
  const batch = writeBatch(db);
  const safeUpdates = {
    status: updates.status,
    assignedDepartment: clampText(updates.assignedDepartment, 100),
    managerNotes: clampText(updates.managerNotes, 1000),
    updatedAt: serverTimestamp(),
  };

  batch.update(doc(db, 'citizenRequests', protocolCode), safeUpdates);
  batch.update(doc(db, 'requestTrackers', protocolCode), safeUpdates);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `citizenRequests/${protocolCode}`);
  }
}

// Citizen: Post a suggestion comment
export async function submitComment(input: {
  targetId: string;
  targetType: 'article' | 'proposal';
  authorName: string;
  municipality: string;
  content: string;
}): Promise<void> {
  const id = sanitizeId(`com-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, 'comments', id), {
      targetId: sanitizeId(input.targetId),
      targetType: input.targetType,
      authorName: clampText(input.authorName, 80),
      municipality: clampText(input.municipality, 80),
      content: clampText(input.content, 800),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `comments/${id}`);
  }
}

// Citizen: Submit satisfaction rating
export async function submitSatisfactionRating(input: {
  area: SatisfactionArea;
  municipality: string;
  score: number;
  feedback?: string;
}): Promise<void> {
  const id = sanitizeId(`rat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const payload: Record<string, unknown> = {
    area: input.area,
    municipality: clampText(input.municipality, 80),
    score: Math.min(5, Math.max(1, Math.round(input.score))),
    createdAt: serverTimestamp(),
  };
  if (input.feedback && input.feedback.trim().length > 0) {
    payload.feedback = clampText(input.feedback, 400);
  }
  try {
    await setDoc(doc(db, 'satisfactionRatings', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `satisfactionRatings/${id}`);
  }
}

// Citizen: Subscribe to weekly newsletter
export async function subscribeNewsletter(input: {
  name: string;
  email: string;
  municipality: string;
}): Promise<void> {
  const id = sanitizeId(`sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, 'newsletterSubscribers', id), {
      name: clampText(input.name, 80),
      email: clampText(input.email, 120),
      municipality: clampText(input.municipality, 80),
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `newsletterSubscribers/${id}`);
  }
}

// Citizen: Send direct cabinet contact message
export async function sendContactMessage(input: {
  senderName: string;
  senderEmail: string;
  municipality: string;
  subject: string;
  message: string;
}): Promise<void> {
  const id = sanitizeId(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      senderName: clampText(input.senderName, 100),
      senderEmail: clampText(input.senderEmail, 120),
      municipality: clampText(input.municipality, 80),
      subject: clampText(input.subject, 140),
      message: clampText(input.message, 1500),
      status: 'novo',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contactMessages/${id}`);
  }
}

// Log engagement event (non-blocking)
export async function logEngagementEvent(input: {
  eventType: EngagementEvent['eventType'];
  targetId: string;
  channel?: string;
  municipality?: string;
}): Promise<void> {
  const id = sanitizeId(`evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const payload: Record<string, unknown> = {
    eventType: input.eventType,
    targetId: sanitizeId(input.targetId),
    createdAt: serverTimestamp(),
  };
  if (input.channel) payload.channel = clampText(input.channel, 40);
  if (input.municipality) payload.municipality = clampText(input.municipality, 80);

  // Record in PostgreSQL (works on self-hosted VM without Firebase Auth)
  try {
    void fetch('/api/engagement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: input.eventType,
        targetId: sanitizeId(input.targetId),
        channel: input.channel ? clampText(input.channel, 40) : '',
        municipality: input.municipality ? clampText(input.municipality, 80) : '',
      }),
    }).catch(() => {});
  } catch {
    // Non-blocking
  }

  try {
    await setDoc(doc(db, 'engagementEvents', id), payload);
  } catch {
    // Non-critical telemetry silently ignored if offline
  }
}

// Admin CRUD helpers
export async function createArticle(data: Omit<Article, 'id' | 'createdAt'>): Promise<void> {
  const id = sanitizeId(`art-${Date.now()}`);
  try {
    await setDoc(doc(db, 'articles', id), {
      ...data,
      title: clampText(data.title, 160),
      subtitle: clampText(data.subtitle, 280),
      body: clampText(data.body, 12000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `articles/${id}`);
  }
}

export async function removeDocument(collectionName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export async function createPublicWork(data: Omit<PublicWork, 'id' | 'createdAt'>): Promise<void> {
  const id = sanitizeId(`obra-${Date.now()}`);
  try {
    await setDoc(doc(db, 'publicWorks', id), {
      ...data,
      title: clampText(data.title, 160),
      description: clampText(data.description, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `publicWorks/${id}`);
  }
}

export async function updatePublicWorkProgress(
  id: string,
  updates: { status: PublicWork['status']; progressPercent: number; description: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'publicWorks', id), {
      status: updates.status,
      progressPercent: Math.min(100, Math.max(0, Math.round(updates.progressPercent))),
      description: clampText(updates.description, 1000),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicWorks/${id}`);
  }
}

export async function createProposal(data: Omit<Proposal, 'id' | 'createdAt'>): Promise<void> {
  const id = sanitizeId(`prop-${Date.now()}`);
  try {
    await setDoc(doc(db, 'proposals', id), {
      ...data,
      title: clampText(data.title, 160),
      summary: clampText(data.summary, 1200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `proposals/${id}`);
  }
}

export async function updateProposal(
  id: string,
  updates: {
    code: string;
    title: string;
    axis: Proposal['axis'];
    status: Proposal['status'];
    municipalityScope: string;
    summary: string;
    impactMetric: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'proposals', id), {
      code: clampText(updates.code, 40),
      title: clampText(updates.title, 160),
      axis: updates.axis,
      status: updates.status,
      municipalityScope: clampText(updates.municipalityScope, 100),
      summary: clampText(updates.summary, 1200),
      impactMetric: clampText(updates.impactMetric, 120),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `proposals/${id}`);
  }
}

export async function createAmendment(data: Omit<Amendment, 'id' | 'createdAt'>): Promise<void> {
  const id = sanitizeId(`em-${Date.now()}`);
  try {
    await setDoc(doc(db, 'amendments', id), {
      ...data,
      title: clampText(data.title, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `amendments/${id}`);
  }
}

export async function updateAmendment(
  id: string,
  updates: {
    number: string;
    title: string;
    municipality: string;
    area: Amendment['area'];
    year: number;
    allocatedValue: number;
    paidValue: number;
    status: Amendment['status'];
    federalSourceCode?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    number: clampText(updates.number, 40),
    title: clampText(updates.title, 160),
    municipality: clampText(updates.municipality, 80),
    area: updates.area,
    year: Math.min(2030, Math.max(2018, Math.round(updates.year))),
    allocatedValue: Math.max(0, Number(updates.allocatedValue) || 0),
    paidValue: Math.max(0, Number(updates.paidValue) || 0),
    status: updates.status,
  };
  if (updates.federalSourceCode && updates.federalSourceCode.trim().length > 0) {
    payload.federalSourceCode = clampText(updates.federalSourceCode, 80);
  }
  try {
    await updateDoc(doc(db, 'amendments', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `amendments/${id}`);
  }
}

export function subscribeSiteAppearance(
  onData: (settings: SiteAppearanceSettings) => void
): Unsubscribe {
  const ref = doc(db, 'siteSettings', 'appearance');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_APPEARANCE_SETTINGS);
        return;
      }
      onData(clampAppearanceSettings(snap.data() as Partial<SiteAppearanceSettings>));
    },
    (error) => {
      if (error.message?.includes('permission-denied')) {
        handleFirestoreError(error, OperationType.GET, 'siteSettings/appearance');
      }
      onData(DEFAULT_APPEARANCE_SETTINGS);
    }
  );
}

export async function saveSiteAppearance(settings: SiteAppearanceSettings): Promise<void> {
  const safe = clampAppearanceSettings(settings);
  try {
    await setDoc(doc(db, 'siteSettings', 'appearance'), {
      heroOverlayOpacity: safe.heroOverlayOpacity,
      heroSideOverlayOpacity: safe.heroSideOverlayOpacity,
      heroImageOpacity: safe.heroImageOpacity,
      heroBadgeOpacity: safe.heroBadgeOpacity,
      headerOpacity: safe.headerOpacity,
      mediaOverlayOpacity: safe.mediaOverlayOpacity,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteSettings/appearance');
  }
}

export function subscribeVisualBuilder(
  onData: (config: VisualBuilderConfig) => void
): Unsubscribe {
  const ref = doc(db, 'siteSettings', 'visualBuilder');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_VISUAL_BUILDER_CONFIG);
        return;
      }
      try {
        const rawJson = snap.data()?.configJson;
        if (typeof rawJson === 'string') {
          onData(normalizeVisualBuilderConfig(JSON.parse(rawJson)));
          return;
        }
      } catch {
        // Fallback safely to default layout if stored JSON is malformed
      }
      onData(DEFAULT_VISUAL_BUILDER_CONFIG);
    },
    (error) => {
      if (error.message?.includes('permission-denied')) {
        handleFirestoreError(error, OperationType.GET, 'siteSettings/visualBuilder');
      }
      onData(DEFAULT_VISUAL_BUILDER_CONFIG);
    }
  );
}

export async function saveVisualBuilder(config: VisualBuilderConfig): Promise<void> {
  const normalized = normalizeVisualBuilderConfig(config);
  const configJson = JSON.stringify(normalized);
  if (configJson.length > 245000) {
    throw new Error('O layout excede o limite de tamanho permitido. Use links ou biblioteca de imagens.');
  }
  try {
    await setDoc(doc(db, 'siteSettings', 'visualBuilder'), {
      configJson,
      version: 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteSettings/visualBuilder');
  }
}

export async function createPublicDocument(data: Omit<PublicDocument, 'id' | 'createdAt'>): Promise<void> {
  const id = sanitizeId(`doc-${Date.now()}`);
  try {
    await setDoc(doc(db, 'publicDocuments', id), {
      ...data,
      title: clampText(data.title, 160),
      summary: clampText(data.summary, 1200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `publicDocuments/${id}`);
  }
}

export async function createServiceAlert(data: Omit<ServiceAlert, 'id' | 'createdAt'>): Promise<void> {
  const id = sanitizeId(`alert-${Date.now()}`);
  try {
    await setDoc(doc(db, 'serviceAlerts', id), {
      ...data,
      title: clampText(data.title, 140),
      message: clampText(data.message, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `serviceAlerts/${id}`);
  }
}

export async function publishNewsletterEdition(data: {
  editionNumber: number;
  subject: string;
  highlights: string;
  recipientCount: number;
  sentByEmail: string;
}): Promise<void> {
  const id = sanitizeId(`ed-${data.editionNumber}-${Date.now()}`);
  try {
    await setDoc(doc(db, 'newsletterEditions', id), {
      editionNumber: data.editionNumber,
      subject: clampText(data.subject, 160),
      highlights: clampText(data.highlights, 2000),
      recipientCount: data.recipientCount,
      sentByEmail: clampText(data.sentByEmail, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `newsletterEditions/${id}`);
  }
}

export async function updateUserRole(
  uid: string,
  role: UserProfile['role'],
  municipality: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      municipality: clampText(municipality, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function markContactMessageReplied(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'contactMessages', id), { status: 'respondido' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contactMessages/${id}`);
  }
}

// Staff realtime subscriptions
export function subscribeStaffCollection<T extends { id: string }>(
  collectionName: string,
  onData: (items: T[]) => void
): Unsubscribe {
  const q = query(collection(db, collectionName), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) })) as T[]);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export function subscribeUserProfiles(onData: (users: UserProfile[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserProfile));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}
