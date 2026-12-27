import { and, asc, desc, eq } from 'drizzle-orm';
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
} from '../data/seedData.ts';
import type {
  Amendment,
  Article,
  CitizenRequest,
  CommentItem,
  ContactMessage,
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
} from '../types/portal.ts';
import { db } from './index.ts';
import {
  portalAmendments,
  portalArticles,
  portalCitizenRequests,
  portalComments,
  portalContactMessages,
  portalMediaItems,
  portalMunicipalities,
  portalMuralAds,
  portalNewsletterEditions,
  portalNewsletterSubscribers,
  portalProposals,
  portalPublicDocuments,
  portalPublicWorks,
  portalSatisfactionRatings,
  portalServiceAlerts,
} from './schema.ts';

const seededSiteIds = new Set<number>();

function toIso(d: Date | string | null | undefined): string {
  if (!d) return new Date().toISOString();
  return d instanceof Date ? d.toISOString() : String(d);
}

export async function ensureSiteSeedData(siteId: number): Promise<void> {
  if (seededSiteIds.has(siteId)) return;

  // Only seed initial demo data on the primary default site (siteId === 1) if completely empty
  if (siteId !== 1) {
    seededSiteIds.add(siteId);
    return;
  }

  const [existingMun, existingArt, existingWorks] = await Promise.all([
    db
      .select({ id: portalMunicipalities.id })
      .from(portalMunicipalities)
      .where(eq(portalMunicipalities.siteId, siteId))
      .limit(1),
    db
      .select({ id: portalArticles.id })
      .from(portalArticles)
      .where(eq(portalArticles.siteId, siteId))
      .limit(1),
    db
      .select({ id: portalPublicWorks.id })
      .from(portalPublicWorks)
      .where(eq(portalPublicWorks.siteId, siteId))
      .limit(1),
  ]);

  if (existingMun.length === 0) {
    for (const m of INITIAL_MUNICIPALITIES) {
      await db
        .insert(portalMunicipalities)
        .values({
          siteId,
          slugId: m.id,
          name: m.name,
          state: m.state,
          ibgeCode: m.ibgeCode,
          lat: m.lat,
          lng: m.lng,
          populationLabel: m.populationLabel || '',
        })
        .onConflictDoNothing();
    }
  }

  if (existingArt.length === 0) {
    for (const a of INITIAL_ARTICLES) {
      await db
        .insert(portalArticles)
        .values({
          siteId,
          slugId: a.id,
          title: a.title,
          subtitle: a.subtitle,
          category: a.category,
          municipality: a.municipality,
          neighborhood: a.neighborhood,
          author: a.author,
          readTimeMinutes: a.readTimeMinutes,
          imageUrl: a.imageUrl || '',
          featured: a.featured,
          status: 'published',
          body: a.body,
          publishedAt: a.publishedAt,
        })
        .onConflictDoNothing();
    }

    for (const p of INITIAL_PROPOSALS) {
      await db
        .insert(portalProposals)
        .values({
          siteId,
          slugId: p.id,
          code: p.code,
          title: p.title,
          axis: p.axis,
          status: p.status,
          municipalityScope: p.municipalityScope,
          summary: p.summary,
          impactMetric: p.impactMetric,
        })
        .onConflictDoNothing();
    }

    for (const am of INITIAL_AMENDMENTS) {
      await db
        .insert(portalAmendments)
        .values({
          siteId,
          slugId: am.id,
          number: am.number,
          title: am.title,
          municipality: am.municipality,
          area: am.area,
          year: am.year,
          allocatedValue: am.allocatedValue,
          paidValue: am.paidValue,
          status: am.status,
          federalSourceCode: am.federalSourceCode || '',
        })
        .onConflictDoNothing();
    }

    for (const d of INITIAL_DOCUMENTS) {
      await db
        .insert(portalPublicDocuments)
        .values({
          siteId,
          slugId: d.id,
          code: d.code,
          title: d.title,
          category: d.category,
          year: d.year,
          summary: d.summary,
          fileUrl: d.fileUrl || '',
        })
        .onConflictDoNothing();
    }

    for (const mi of INITIAL_MEDIA_ITEMS) {
      await db
        .insert(portalMediaItems)
        .values({
          siteId,
          slugId: mi.id,
          kind: mi.kind,
          title: mi.title,
          municipality: mi.municipality,
          neighborhood: mi.neighborhood || '',
          dateLabel: mi.dateLabel,
          caption: mi.caption,
          speakerName: mi.speakerName || '',
          speakerRole: mi.speakerRole || '',
          quote: mi.quote || '',
          mediaUrl: mi.mediaUrl,
          duration: mi.duration || '',
        })
        .onConflictDoNothing();
    }

    for (const al of INITIAL_ALERTS) {
      await db
        .insert(portalServiceAlerts)
        .values({
          siteId,
          slugId: al.id,
          title: al.title,
          municipality: al.municipality,
          severity: al.severity,
          category: al.category,
          message: al.message,
          active: al.active,
        })
        .onConflictDoNothing();
    }

    for (const c of INITIAL_COMMENTS) {
      await db
        .insert(portalComments)
        .values({
          siteId,
          slugId: c.id,
          targetId: c.targetId,
          targetType: c.targetType,
          authorName: c.authorName,
          municipality: c.municipality,
          content: c.content,
        })
        .onConflictDoNothing();
    }

    for (const r of INITIAL_RATINGS) {
      await db
        .insert(portalSatisfactionRatings)
        .values({
          siteId,
          slugId: r.id,
          area: r.area,
          municipality: r.municipality,
          score: r.score,
          feedback: r.feedback || '',
        })
        .onConflictDoNothing();
    }

    for (const ed of INITIAL_NEWSLETTER_EDITIONS) {
      await db
        .insert(portalNewsletterEditions)
        .values({
          siteId,
          slugId: ed.id,
          editionNumber: ed.editionNumber,
          subject: ed.subject,
          highlights: ed.highlights,
          recipientCount: ed.recipientCount,
          sentByEmail: ed.sentByEmail,
        })
        .onConflictDoNothing();
    }

    const sampleRequests = [
      {
        protocolCode: 'GAB-2026-4102',
        citizenName: 'Marcos Vinícius Weber',
        citizenContact: 'marcos.weber@exemplo.br',
        municipality: 'Crissiumal',
        neighborhood: 'Cruzeiro do Lajeado',
        category: 'Pavimentação e Vias',
        urgency: 'Prioritária',
        description:
          'Solicitação de cascalhamento e melhoria de acesso vicinal para escoamento de leite próximo à comunidade do Cruzeiro do Lajeado.',
        status: 'em_execucao',
        assignedDepartment: 'Secretaria de Obras — Crissiumal',
        managerNotes:
          'Equipe técnica realizou vistoria e incluiu o trecho no cronograma de patrulha rural desta semana.',
      },
      {
        protocolCode: 'GAB-2026-4189',
        citizenName: 'Ana Paula Schneider',
        citizenContact: '(55) 99812-4401',
        municipality: 'Horizontina',
        neighborhood: 'Centro',
        category: 'Saneamento e Drenagem',
        urgency: 'Urgente',
        description:
          'Limpeza preventiva de galeria pluvial obstruída após chuva forte no acesso ao distrito industrial.',
        status: 'encaminhado',
        assignedDepartment: 'Defesa Civil e Obras de Horizontina',
        managerNotes: 'Pedido protocolado e encaminhado à equipe municipal responsável.',
      },
    ];
    for (const req of sampleRequests) {
      await db
        .insert(portalCitizenRequests)
        .values({ siteId, ...req })
        .onConflictDoNothing();
    }
  }

  if (existingWorks.length === 0) {
    for (const w of INITIAL_PUBLIC_WORKS) {
      await db
        .insert(portalPublicWorks)
        .values({
          siteId,
          slugId: w.id,
          title: w.title,
          municipality: w.municipality,
          neighborhood: w.neighborhood,
          interventionType: w.interventionType,
          status: w.status,
          progressPercent: w.progressPercent,
          budget: w.budget,
          amendmentRef: w.amendmentRef || '',
          contractor: w.contractor || '',
          expectedCompletion: w.expectedCompletion || '',
          description: w.description,
          imageUrl: '',
          lat: w.lat,
          lng: w.lng,
        })
        .onConflictDoNothing();
    }
  }

  seededSiteIds.add(siteId);
}

// ============================================================================
// PUBLIC SITE BUNDLE (ALL PUBLIC DATA IN ONE FAST POSTGRESQL QUERY)
// ============================================================================
export async function getPublicPortalBundle(siteId: number, includeDraftArticles = false) {
  await ensureSiteSeedData(siteId);

  const [
    munRows,
    artRows,
    propRows,
    amRows,
    workRows,
    docRows,
    mediaRows,
    alertRows,
    commentRows,
    ratingRows,
    editionRows,
    adRows,
  ] = await Promise.all([
    db.select().from(portalMunicipalities).where(eq(portalMunicipalities.siteId, siteId)),
    includeDraftArticles
      ? db
          .select()
          .from(portalArticles)
          .where(eq(portalArticles.siteId, siteId))
          .orderBy(asc(portalArticles.sortOrder), desc(portalArticles.id))
      : db
          .select()
          .from(portalArticles)
          .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.status, 'published')))
          .orderBy(asc(portalArticles.sortOrder), desc(portalArticles.id)),
    db
      .select()
      .from(portalProposals)
      .where(eq(portalProposals.siteId, siteId))
      .orderBy(desc(portalProposals.createdAt)),
    db
      .select()
      .from(portalAmendments)
      .where(eq(portalAmendments.siteId, siteId))
      .orderBy(desc(portalAmendments.createdAt)),
    db
      .select()
      .from(portalPublicWorks)
      .where(eq(portalPublicWorks.siteId, siteId))
      .orderBy(desc(portalPublicWorks.updatedAt)),
    db
      .select()
      .from(portalPublicDocuments)
      .where(eq(portalPublicDocuments.siteId, siteId))
      .orderBy(desc(portalPublicDocuments.createdAt)),
    db
      .select()
      .from(portalMediaItems)
      .where(eq(portalMediaItems.siteId, siteId))
      .orderBy(desc(portalMediaItems.createdAt)),
    db
      .select()
      .from(portalServiceAlerts)
      .where(eq(portalServiceAlerts.siteId, siteId))
      .orderBy(desc(portalServiceAlerts.createdAt)),
    db
      .select()
      .from(portalComments)
      .where(eq(portalComments.siteId, siteId))
      .orderBy(desc(portalComments.createdAt)),
    db
      .select()
      .from(portalSatisfactionRatings)
      .where(eq(portalSatisfactionRatings.siteId, siteId))
      .orderBy(desc(portalSatisfactionRatings.createdAt)),
    db
      .select()
      .from(portalNewsletterEditions)
      .where(eq(portalNewsletterEditions.siteId, siteId))
      .orderBy(desc(portalNewsletterEditions.createdAt)),
    includeDraftArticles
      ? db
          .select()
          .from(portalMuralAds)
          .where(eq(portalMuralAds.siteId, siteId))
          .orderBy(asc(portalMuralAds.afterPosition), asc(portalMuralAds.id))
      : db
          .select()
          .from(portalMuralAds)
          .where(and(eq(portalMuralAds.siteId, siteId), eq(portalMuralAds.active, true)))
          .orderBy(asc(portalMuralAds.afterPosition), asc(portalMuralAds.id)),
  ]);

  const municipalities: Municipality[] = munRows.map((m) => ({
    id: m.slugId,
    siteId: m.siteId,
    name: m.name,
    state: m.state,
    ibgeCode: m.ibgeCode,
    lat: m.lat,
    lng: m.lng,
    populationLabel: m.populationLabel || undefined,
  }));

  const articles: Article[] = artRows.map((a, idx) => ({
    id: a.slugId,
    postCode: a.id,
    sortOrder: a.sortOrder > 0 ? a.sortOrder : idx + 1,
    siteId: a.siteId,
    title: a.title,
    subtitle: a.subtitle,
    category: a.category as Article['category'],
    municipality: a.municipality,
    neighborhood: a.neighborhood,
    author: a.author,
    readTimeMinutes: a.readTimeMinutes,
    imageUrl: a.imageUrl || undefined,
    featured: a.featured,
    status: (a.status === 'draft' ? 'draft' : 'published') as Article['status'],
    body: a.body,
    publishedAt: a.publishedAt,
    createdAt: toIso(a.createdAt),
    updatedAt: toIso(a.updatedAt),
  }));

  const proposals: Proposal[] = propRows.map((p) => ({
    id: p.slugId,
    siteId: p.siteId,
    code: p.code,
    title: p.title,
    axis: p.axis as Proposal['axis'],
    status: p.status as Proposal['status'],
    municipalityScope: p.municipalityScope,
    summary: p.summary,
    impactMetric: p.impactMetric,
    createdAt: toIso(p.createdAt),
    updatedAt: toIso(p.updatedAt),
  }));

  const amendments: Amendment[] = amRows.map((am) => ({
    id: am.slugId,
    siteId: am.siteId,
    number: am.number,
    title: am.title,
    municipality: am.municipality,
    area: am.area as Amendment['area'],
    year: am.year,
    allocatedValue: am.allocatedValue,
    paidValue: am.paidValue,
    status: am.status as Amendment['status'],
    federalSourceCode: am.federalSourceCode || undefined,
    createdAt: toIso(am.createdAt),
    updatedAt: toIso(am.updatedAt),
  }));

  const works: PublicWork[] = workRows.map((w) => ({
    id: w.slugId,
    siteId: w.siteId,
    title: w.title,
    municipality: w.municipality,
    neighborhood: w.neighborhood,
    interventionType: w.interventionType as PublicWork['interventionType'],
    status: w.status as PublicWork['status'],
    progressPercent: w.progressPercent,
    budget: w.budget,
    amendmentRef: w.amendmentRef || undefined,
    contractor: w.contractor || undefined,
    expectedCompletion: w.expectedCompletion || undefined,
    description: w.description,
    imageUrl: w.imageUrl || undefined,
    lat: w.lat,
    lng: w.lng,
    createdAt: toIso(w.createdAt),
    updatedAt: toIso(w.updatedAt),
  }));

  const documents: PublicDocument[] = docRows.map((d) => ({
    id: d.slugId,
    siteId: d.siteId,
    code: d.code,
    title: d.title,
    category: d.category as PublicDocument['category'],
    year: d.year,
    summary: d.summary,
    fileUrl: d.fileUrl || undefined,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  }));

  const mediaItems: MediaItem[] = mediaRows.map((mi) => ({
    id: mi.slugId,
    siteId: mi.siteId,
    kind: mi.kind === 'video' ? 'video' : 'photo',
    title: mi.title,
    municipality: mi.municipality,
    neighborhood: mi.neighborhood || undefined,
    dateLabel: mi.dateLabel,
    caption: mi.caption,
    speakerName: mi.speakerName || undefined,
    speakerRole: mi.speakerRole || undefined,
    quote: mi.quote || undefined,
    mediaUrl: mi.mediaUrl,
    duration: mi.duration || undefined,
    createdAt: toIso(mi.createdAt),
  }));

  const alerts: ServiceAlert[] = alertRows.map((al) => ({
    id: al.slugId,
    siteId: al.siteId,
    title: al.title,
    municipality: al.municipality,
    severity: al.severity as ServiceAlert['severity'],
    category: al.category as ServiceAlert['category'],
    message: al.message,
    active: al.active,
    createdAt: toIso(al.createdAt),
  }));

  const comments: CommentItem[] = commentRows.map((c) => ({
    id: c.slugId,
    siteId: c.siteId,
    targetId: c.targetId,
    targetType: c.targetType === 'proposal' ? 'proposal' : 'article',
    authorName: c.authorName,
    municipality: c.municipality,
    content: c.content,
    createdAt: toIso(c.createdAt),
  }));

  const ratings: SatisfactionRating[] = ratingRows.map((r) => ({
    id: r.slugId,
    siteId: r.siteId,
    area: r.area as SatisfactionArea,
    municipality: r.municipality,
    score: r.score,
    feedback: r.feedback || undefined,
    createdAt: toIso(r.createdAt),
  }));

  const newsletterEditions: NewsletterEdition[] = editionRows.map((e) => ({
    id: e.slugId,
    siteId: e.siteId,
    editionNumber: e.editionNumber,
    subject: e.subject,
    highlights: e.highlights,
    recipientCount: e.recipientCount,
    sentByEmail: e.sentByEmail,
    createdAt: toIso(e.createdAt),
  }));

  const muralAds: MuralAd[] = adRows.map((ad) => ({
    id: ad.id,
    siteId: ad.siteId,
    title: ad.title,
    description: ad.description,
    imageUrl: ad.imageUrl || undefined,
    linkUrl: ad.linkUrl || undefined,
    afterPosition: ad.afterPosition,
    active: ad.active,
    createdAt: toIso(ad.createdAt),
    updatedAt: toIso(ad.updatedAt),
  }));

  return {
    municipalities,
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
    muralAds,
  };
}

// ============================================================================
// CITIZEN PARTICIPATION (PUBLIC WRITES + PII-FREE TRACKER)
// ============================================================================
export async function createCitizenRequestPg(
  siteId: number,
  input: {
    citizenName: string;
    citizenContact: string;
    municipality: string;
    neighborhood: string;
    category: RequestCategory;
    urgency: 'Normal' | 'Prioritária' | 'Urgente';
    description: string;
  }
): Promise<string> {
  const randomDigits = Math.floor(10000 + Math.random() * 89999);
  const protocolCode = `GAB-2026-${randomDigits}`;

  await db.insert(portalCitizenRequests).values({
    siteId,
    protocolCode,
    citizenName: input.citizenName.trim().slice(0, 100),
    citizenContact: input.citizenContact.trim().slice(0, 120),
    municipality: input.municipality.trim().slice(0, 80),
    neighborhood: input.neighborhood.trim().slice(0, 80),
    category: input.category,
    urgency: input.urgency,
    description: input.description.trim().slice(0, 1500),
    status: 'recebido',
    assignedDepartment: `Triagem Regional — ${input.municipality.trim().slice(0, 40)}`,
    managerNotes:
      'Solicitação registrada pelo cidadão. Aguardando análise inicial da equipe municipal.',
  });

  return protocolCode;
}

export async function getPublicProtocolTrackerPg(siteId: number, protocolCode: string) {
  await ensureSiteSeedData(siteId);
  const clean = protocolCode.trim().toUpperCase();
  const [row] = await db
    .select({
      protocolCode: portalCitizenRequests.protocolCode,
      municipality: portalCitizenRequests.municipality,
      neighborhood: portalCitizenRequests.neighborhood,
      category: portalCitizenRequests.category,
      urgency: portalCitizenRequests.urgency,
      status: portalCitizenRequests.status,
      assignedDepartment: portalCitizenRequests.assignedDepartment,
      managerNotes: portalCitizenRequests.managerNotes,
      createdAt: portalCitizenRequests.createdAt,
      updatedAt: portalCitizenRequests.updatedAt,
    })
    .from(portalCitizenRequests)
    .where(
      and(
        eq(portalCitizenRequests.siteId, siteId),
        eq(portalCitizenRequests.protocolCode, clean)
      )
    )
    .limit(1);

  if (!row) return null;
  return {
    id: row.protocolCode,
    protocolCode: row.protocolCode,
    municipality: row.municipality,
    neighborhood: row.neighborhood,
    category: row.category as RequestCategory,
    urgency: row.urgency as CitizenRequest['urgency'],
    status: row.status as RequestStatus,
    assignedDepartment: row.assignedDepartment,
    managerNotes: row.managerNotes,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  } satisfies CitizenRequest;
}

export async function listCitizenRequestsPg(siteId: number): Promise<CitizenRequest[]> {
  await ensureSiteSeedData(siteId);
  const rows = await db
    .select()
    .from(portalCitizenRequests)
    .where(eq(portalCitizenRequests.siteId, siteId))
    .orderBy(desc(portalCitizenRequests.createdAt));

  return rows.map((r) => ({
    id: r.protocolCode,
    siteId: r.siteId,
    protocolCode: r.protocolCode,
    citizenName: r.citizenName,
    citizenContact: r.citizenContact,
    municipality: r.municipality,
    neighborhood: r.neighborhood,
    category: r.category as RequestCategory,
    urgency: r.urgency as CitizenRequest['urgency'],
    description: r.description,
    status: r.status as RequestStatus,
    assignedDepartment: r.assignedDepartment,
    managerNotes: r.managerNotes,
    createdAt: toIso(r.createdAt),
    updatedAt: toIso(r.updatedAt),
  }));
}

export async function updateCitizenRequestStatusPg(
  siteId: number,
  protocolCode: string,
  updates: {
    status: RequestStatus;
    assignedDepartment: string;
    managerNotes: string;
  }
) {
  const [row] = await db
    .update(portalCitizenRequests)
    .set({
      status: updates.status,
      assignedDepartment: updates.assignedDepartment.trim().slice(0, 120),
      managerNotes: updates.managerNotes.trim().slice(0, 1200),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(portalCitizenRequests.siteId, siteId),
        eq(portalCitizenRequests.protocolCode, protocolCode.trim().toUpperCase())
      )
    )
    .returning();
  return row ?? null;
}

export async function createCommentPg(
  siteId: number,
  input: {
    targetId: string;
    targetType: 'article' | 'proposal';
    authorName: string;
    municipality: string;
    content: string;
  }
) {
  const slugId = `com-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [row] = await db
    .insert(portalComments)
    .values({
      siteId,
      slugId,
      targetId: input.targetId.slice(0, 120),
      targetType: input.targetType === 'proposal' ? 'proposal' : 'article',
      authorName: input.authorName.trim().slice(0, 80),
      municipality: input.municipality.trim().slice(0, 80),
      content: input.content.trim().slice(0, 800),
    })
    .returning();
  return row;
}

export async function createSatisfactionRatingPg(
  siteId: number,
  input: {
    area: SatisfactionArea;
    municipality: string;
    score: number;
    feedback?: string;
  }
) {
  const slugId = `rat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [row] = await db
    .insert(portalSatisfactionRatings)
    .values({
      siteId,
      slugId,
      area: input.area,
      municipality: input.municipality.trim().slice(0, 80),
      score: Math.min(5, Math.max(1, Math.round(input.score))),
      feedback: (input.feedback || '').trim().slice(0, 400),
    })
    .returning();
  return row;
}

export async function subscribeNewsletterPg(
  siteId: number,
  input: { name: string; email: string; municipality: string }
) {
  const normalizedEmail = input.email.trim().toLowerCase().slice(0, 120);
  const [row] = await db
    .insert(portalNewsletterSubscribers)
    .values({
      siteId,
      name: input.name.trim().slice(0, 80),
      email: normalizedEmail,
      municipality: input.municipality.trim().slice(0, 80),
      active: true,
    })
    .onConflictDoUpdate({
      target: [portalNewsletterSubscribers.siteId, portalNewsletterSubscribers.email],
      set: {
        name: input.name.trim().slice(0, 80),
        municipality: input.municipality.trim().slice(0, 80),
        active: true,
      },
    })
    .returning();
  return row;
}

export async function listNewsletterSubscribersPg(
  siteId: number
): Promise<NewsletterSubscriber[]> {
  const rows = await db
    .select()
    .from(portalNewsletterSubscribers)
    .where(eq(portalNewsletterSubscribers.siteId, siteId))
    .orderBy(desc(portalNewsletterSubscribers.createdAt));

  return rows.map((r) => ({
    id: String(r.id),
    siteId: r.siteId,
    name: r.name,
    email: r.email,
    municipality: r.municipality,
    active: r.active,
    createdAt: toIso(r.createdAt),
  }));
}

export async function createContactMessagePg(
  siteId: number,
  input: {
    senderName: string;
    senderEmail: string;
    municipality: string;
    subject: string;
    message: string;
  }
) {
  const [row] = await db
    .insert(portalContactMessages)
    .values({
      siteId,
      senderName: input.senderName.trim().slice(0, 100),
      senderEmail: input.senderEmail.trim().toLowerCase().slice(0, 120),
      municipality: input.municipality.trim().slice(0, 80),
      subject: input.subject.trim().slice(0, 140),
      message: input.message.trim().slice(0, 1500),
      status: 'novo',
    })
    .returning();
  return row;
}

export async function listContactMessagesPg(siteId: number): Promise<ContactMessage[]> {
  const rows = await db
    .select()
    .from(portalContactMessages)
    .where(eq(portalContactMessages.siteId, siteId))
    .orderBy(desc(portalContactMessages.createdAt));

  return rows.map((r) => ({
    id: String(r.id),
    siteId: r.siteId,
    senderName: r.senderName,
    senderEmail: r.senderEmail,
    municipality: r.municipality,
    subject: r.subject,
    message: r.message,
    status: r.status === 'respondido' ? 'respondido' : 'novo',
    createdAt: toIso(r.createdAt),
  }));
}

export async function markContactMessageRepliedPg(siteId: number, id: number) {
  const [row] = await db
    .update(portalContactMessages)
    .set({ status: 'respondido', repliedAt: new Date() })
    .where(and(eq(portalContactMessages.id, id), eq(portalContactMessages.siteId, siteId)))
    .returning();
  return row ?? null;
}

// ============================================================================
// STAFF CMS CRUD (STRICTLY SCOPED BY siteId)
// ============================================================================
async function findArticleRowByCodeOrSlug(siteId: number, identifier: string) {
  const clean = identifier.trim();
  if (/^\d+$/.test(clean)) {
    const numericId = Number(clean);
    const [byId] = await db
      .select()
      .from(portalArticles)
      .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.id, numericId)))
      .limit(1);
    if (byId) return byId;
  }
  const [bySlug] = await db
    .select()
    .from(portalArticles)
    .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.slugId, clean)))
    .limit(1);
  return bySlug ?? null;
}

async function normalizeArticleOrderPg(siteId: number, orderedIds?: number[]) {
  let ids = orderedIds;
  if (!ids) {
    const rows = await db
      .select({ id: portalArticles.id })
      .from(portalArticles)
      .where(eq(portalArticles.siteId, siteId))
      .orderBy(asc(portalArticles.sortOrder), desc(portalArticles.id));
    ids = rows.map((r) => r.id);
  }
  for (let i = 0; i < ids.length; i++) {
    await db
      .update(portalArticles)
      .set({ sortOrder: i + 1 })
      .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.id, ids[i])));
  }
}

export async function createArticlePg(
  siteId: number,
  data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'> & { position?: number }
) {
  const slugId = `art-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await db
    .insert(portalArticles)
    .values({
      siteId,
      slugId,
      title: data.title.trim().slice(0, 180),
      subtitle: (data.subtitle || '').trim().slice(0, 300),
      category: data.category || 'Comunidade',
      municipality: data.municipality || 'Crissiumal',
      neighborhood: (data.neighborhood || 'Geral').trim().slice(0, 80),
      author: (data.author || 'Walter Luiz Heck').trim().slice(0, 100),
      readTimeMinutes: Math.max(1, Math.min(30, Math.round(data.readTimeMinutes || 3))),
      imageUrl: (data.imageUrl || '').trim().slice(0, 500),
      featured: Boolean(data.featured),
      sortOrder: 0,
      status: data.status === 'draft' ? 'draft' : 'published',
      body: data.body.trim().slice(0, 20000),
      publishedAt: data.publishedAt || new Date().toISOString().slice(0, 10),
    })
    .returning();

  const targetPos =
    typeof data.position === 'number' && Number.isFinite(data.position) && data.position > 0
      ? Math.round(data.position)
      : 1;
  const existing = await db
    .select({ id: portalArticles.id })
    .from(portalArticles)
    .where(eq(portalArticles.siteId, siteId))
    .orderBy(asc(portalArticles.sortOrder), desc(portalArticles.id));
  const idsWithoutNew = existing.map((r) => r.id).filter((id) => id !== row.id);
  const clampedIdx = Math.max(0, Math.min(idsWithoutNew.length, targetPos - 1));
  idsWithoutNew.splice(clampedIdx, 0, row.id);
  await normalizeArticleOrderPg(siteId, idsWithoutNew);

  return { ...row, sortOrder: clampedIdx + 1 };
}

export async function updateArticlePg(
  siteId: number,
  identifier: string,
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
) {
  const existing = await findArticleRowByCodeOrSlug(siteId, identifier);
  if (!existing) return null;

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof updates.title === 'string' && updates.title.trim().length >= 3) {
    patch['title'] = updates.title.trim().slice(0, 180);
  }
  if (typeof updates.subtitle === 'string') {
    patch['subtitle'] = updates.subtitle.trim().slice(0, 300);
  }
  if (typeof updates.body === 'string' && updates.body.trim().length >= 3) {
    patch['body'] = updates.body.trim().slice(0, 20000);
  }
  if (typeof updates.imageUrl === 'string') {
    patch['imageUrl'] = updates.imageUrl.trim().slice(0, 500);
  }
  if (typeof updates.publishedAt === 'string' && updates.publishedAt.trim()) {
    patch['publishedAt'] = updates.publishedAt.trim().slice(0, 20);
  }
  if (updates.status === 'draft' || updates.status === 'published') {
    patch['status'] = updates.status;
  }
  if (typeof updates.author === 'string' && updates.author.trim()) {
    patch['author'] = updates.author.trim().slice(0, 100);
  }
  if (typeof updates.category === 'string' && updates.category.trim()) {
    patch['category'] = updates.category.trim().slice(0, 60);
  }
  if (typeof updates.municipality === 'string' && updates.municipality.trim()) {
    patch['municipality'] = updates.municipality.trim().slice(0, 80);
  }

  const [row] = await db
    .update(portalArticles)
    .set(patch)
    .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.id, existing.id)))
    .returning();
  return row ?? null;
}

export async function moveArticleToPositionPg(
  siteId: number,
  identifier: string,
  options: { position?: number; delta?: number }
) {
  const existing = await findArticleRowByCodeOrSlug(siteId, identifier);
  if (!existing) return null;

  const rows = await db
    .select({ id: portalArticles.id })
    .from(portalArticles)
    .where(eq(portalArticles.siteId, siteId))
    .orderBy(asc(portalArticles.sortOrder), desc(portalArticles.id));

  const orderedIds = rows.map((r) => r.id);
  const currentIdx = orderedIds.indexOf(existing.id);
  if (currentIdx === -1) return null;

  let nextIdx = currentIdx;
  if (typeof options.position === 'number' && Number.isFinite(options.position)) {
    nextIdx = Math.max(0, Math.min(orderedIds.length - 1, Math.round(options.position) - 1));
  } else if (typeof options.delta === 'number' && Number.isFinite(options.delta)) {
    nextIdx = Math.max(0, Math.min(orderedIds.length - 1, currentIdx + Math.round(options.delta)));
  }

  orderedIds.splice(currentIdx, 1);
  orderedIds.splice(nextIdx, 0, existing.id);
  await normalizeArticleOrderPg(siteId, orderedIds);

  return { article: { ...existing, sortOrder: nextIdx + 1 }, position: nextIdx + 1 };
}

export async function updateArticleStatusPg(
  siteId: number,
  identifier: string,
  status: 'published' | 'draft'
) {
  const existing = await findArticleRowByCodeOrSlug(siteId, identifier);
  if (!existing) return null;
  const [row] = await db
    .update(portalArticles)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.id, existing.id)))
    .returning();
  return row ?? null;
}

export async function deleteArticlePg(siteId: number, identifier: string) {
  const existing = await findArticleRowByCodeOrSlug(siteId, identifier);
  if (!existing) return null;
  const [row] = await db
    .delete(portalArticles)
    .where(and(eq(portalArticles.siteId, siteId), eq(portalArticles.id, existing.id)))
    .returning();
  if (row) {
    await normalizeArticleOrderPg(siteId);
  }
  return row ?? null;
}

// ============================================================================
// MURAL SIDEBAR ADVERTISING CRUD (STRICTLY SCOPED BY siteId)
// ============================================================================
export async function createMuralAdPg(
  siteId: number,
  data: {
    title: string;
    description?: string;
    imageUrl?: string;
    linkUrl?: string;
    afterPosition?: number;
    active?: boolean;
  }
) {
  const [row] = await db
    .insert(portalMuralAds)
    .values({
      siteId,
      title: data.title.trim().slice(0, 120),
      description: (data.description || '').trim().slice(0, 320),
      imageUrl: (data.imageUrl || '').trim().slice(0, 500),
      linkUrl: (data.linkUrl || '').trim().slice(0, 500),
      afterPosition: Math.max(1, Math.min(200, Math.round(data.afterPosition || 5))),
      active: data.active !== false,
    })
    .returning();
  return row;
}

export async function updateMuralAdPg(
  siteId: number,
  id: number,
  updates: Partial<{
    title: string;
    description: string;
    imageUrl: string;
    linkUrl: string;
    afterPosition: number;
    active: boolean;
  }>
) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof updates.title === 'string' && updates.title.trim().length >= 2) {
    patch['title'] = updates.title.trim().slice(0, 120);
  }
  if (typeof updates.description === 'string') {
    patch['description'] = updates.description.trim().slice(0, 320);
  }
  if (typeof updates.imageUrl === 'string') {
    patch['imageUrl'] = updates.imageUrl.trim().slice(0, 500);
  }
  if (typeof updates.linkUrl === 'string') {
    patch['linkUrl'] = updates.linkUrl.trim().slice(0, 500);
  }
  if (typeof updates.afterPosition === 'number' && Number.isFinite(updates.afterPosition)) {
    patch['afterPosition'] = Math.max(1, Math.min(200, Math.round(updates.afterPosition)));
  }
  if (typeof updates.active === 'boolean') {
    patch['active'] = updates.active;
  }
  const [row] = await db
    .update(portalMuralAds)
    .set(patch)
    .where(and(eq(portalMuralAds.siteId, siteId), eq(portalMuralAds.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteMuralAdPg(siteId: number, id: number) {
  const [row] = await db
    .delete(portalMuralAds)
    .where(and(eq(portalMuralAds.siteId, siteId), eq(portalMuralAds.id, id)))
    .returning();
  return row ?? null;
}

export async function createPublicWorkPg(
  siteId: number,
  data: Omit<PublicWork, 'id' | 'createdAt' | 'updatedAt'>
) {
  const slugId = `obra-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await db
    .insert(portalPublicWorks)
    .values({
      siteId,
      slugId,
      title: data.title.trim().slice(0, 180),
      municipality: data.municipality || 'Crissiumal',
      neighborhood: (data.neighborhood || 'Centro').trim().slice(0, 80),
      interventionType: data.interventionType || 'Pavimentação',
      status: data.status || 'Em Execução',
      progressPercent: Math.min(100, Math.max(0, Math.round(data.progressPercent || 0))),
      budget: Math.max(0, Number(data.budget) || 0),
      amendmentRef: (data.amendmentRef || '').trim().slice(0, 80),
      contractor: (data.contractor || '').trim().slice(0, 120),
      expectedCompletion: (data.expectedCompletion || '').trim().slice(0, 60),
      description: data.description.trim().slice(0, 1500),
      imageUrl: (data.imageUrl || '').trim().slice(0, 500),
      lat: Number(data.lat) || -27.4986,
      lng: Number(data.lng) || -54.1011,
    })
    .returning();
  return row;
}

export async function updatePublicWorkPg(
  siteId: number,
  slugId: string,
  updates: {
    status: PublicWork['status'];
    progressPercent: number;
    description: string;
    imageUrl?: string;
  }
) {
  const setData: Record<string, unknown> = {
    status: updates.status,
    progressPercent: Math.min(100, Math.max(0, Math.round(updates.progressPercent))),
    description: updates.description.trim().slice(0, 1500),
    updatedAt: new Date(),
  };
  if (typeof updates.imageUrl === 'string') {
    setData.imageUrl = updates.imageUrl.trim().slice(0, 500);
  }
  const [row] = await db
    .update(portalPublicWorks)
    .set(setData)
    .where(and(eq(portalPublicWorks.siteId, siteId), eq(portalPublicWorks.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function deletePublicWorkPg(siteId: number, slugId: string) {
  const [row] = await db
    .delete(portalPublicWorks)
    .where(and(eq(portalPublicWorks.siteId, siteId), eq(portalPublicWorks.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function createProposalPg(
  siteId: number,
  data: Omit<Proposal, 'id' | 'createdAt' | 'updatedAt'>
) {
  const slugId = `prop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await db
    .insert(portalProposals)
    .values({
      siteId,
      slugId,
      code: data.code.trim().slice(0, 40),
      title: data.title.trim().slice(0, 180),
      axis: data.axis,
      status: data.status,
      municipalityScope: data.municipalityScope.trim().slice(0, 120),
      summary: data.summary.trim().slice(0, 1500),
      impactMetric: data.impactMetric.trim().slice(0, 140),
    })
    .returning();
  return row;
}

export async function updateProposalPg(
  siteId: number,
  slugId: string,
  updates: Omit<Proposal, 'id' | 'createdAt' | 'updatedAt'>
) {
  const [row] = await db
    .update(portalProposals)
    .set({
      code: updates.code.trim().slice(0, 40),
      title: updates.title.trim().slice(0, 180),
      axis: updates.axis,
      status: updates.status,
      municipalityScope: updates.municipalityScope.trim().slice(0, 120),
      summary: updates.summary.trim().slice(0, 1500),
      impactMetric: updates.impactMetric.trim().slice(0, 140),
      updatedAt: new Date(),
    })
    .where(and(eq(portalProposals.siteId, siteId), eq(portalProposals.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function deleteProposalPg(siteId: number, slugId: string) {
  const [row] = await db
    .delete(portalProposals)
    .where(and(eq(portalProposals.siteId, siteId), eq(portalProposals.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function createAmendmentPg(
  siteId: number,
  data: Omit<Amendment, 'id' | 'createdAt' | 'updatedAt'>
) {
  const slugId = `em-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await db
    .insert(portalAmendments)
    .values({
      siteId,
      slugId,
      number: data.number.trim().slice(0, 40),
      title: data.title.trim().slice(0, 180),
      municipality: data.municipality.trim().slice(0, 80),
      area: data.area,
      year: Math.min(2035, Math.max(2015, Math.round(data.year || 2026))),
      allocatedValue: Math.max(0, Number(data.allocatedValue) || 0),
      paidValue: Math.max(0, Number(data.paidValue) || 0),
      status: data.status,
      federalSourceCode: (data.federalSourceCode || '').trim().slice(0, 80),
    })
    .returning();
  return row;
}

export async function updateAmendmentPg(
  siteId: number,
  slugId: string,
  updates: Omit<Amendment, 'id' | 'createdAt' | 'updatedAt'>
) {
  const [row] = await db
    .update(portalAmendments)
    .set({
      number: updates.number.trim().slice(0, 40),
      title: updates.title.trim().slice(0, 180),
      municipality: updates.municipality.trim().slice(0, 80),
      area: updates.area,
      year: Math.min(2035, Math.max(2015, Math.round(updates.year || 2026))),
      allocatedValue: Math.max(0, Number(updates.allocatedValue) || 0),
      paidValue: Math.max(0, Number(updates.paidValue) || 0),
      status: updates.status,
      federalSourceCode: (updates.federalSourceCode || '').trim().slice(0, 80),
      updatedAt: new Date(),
    })
    .where(and(eq(portalAmendments.siteId, siteId), eq(portalAmendments.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function deleteAmendmentPg(siteId: number, slugId: string) {
  const [row] = await db
    .delete(portalAmendments)
    .where(and(eq(portalAmendments.siteId, siteId), eq(portalAmendments.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function createPublicDocumentPg(
  siteId: number,
  data: Omit<PublicDocument, 'id' | 'createdAt' | 'updatedAt'>
) {
  const slugId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await db
    .insert(portalPublicDocuments)
    .values({
      siteId,
      slugId,
      code: data.code.trim().slice(0, 50),
      title: data.title.trim().slice(0, 180),
      category: data.category,
      year: Math.min(2035, Math.max(2015, Math.round(data.year || 2026))),
      summary: data.summary.trim().slice(0, 1500),
      fileUrl: (data.fileUrl || '').trim().slice(0, 500),
    })
    .returning();
  return row;
}

export async function deletePublicDocumentPg(siteId: number, slugId: string) {
  const [row] = await db
    .delete(portalPublicDocuments)
    .where(and(eq(portalPublicDocuments.siteId, siteId), eq(portalPublicDocuments.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function createServiceAlertPg(
  siteId: number,
  data: Omit<ServiceAlert, 'id' | 'createdAt'>
) {
  const slugId = `alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const [row] = await db
    .insert(portalServiceAlerts)
    .values({
      siteId,
      slugId,
      title: data.title.trim().slice(0, 150),
      municipality: data.municipality.trim().slice(0, 80),
      severity: data.severity,
      category: data.category,
      message: data.message.trim().slice(0, 600),
      active: data.active !== false,
    })
    .returning();
  return row;
}

export async function deleteServiceAlertPg(siteId: number, slugId: string) {
  const [row] = await db
    .delete(portalServiceAlerts)
    .where(and(eq(portalServiceAlerts.siteId, siteId), eq(portalServiceAlerts.slugId, slugId)))
    .returning();
  return row ?? null;
}

export async function publishNewsletterEditionPg(
  siteId: number,
  data: {
    editionNumber: number;
    subject: string;
    highlights: string;
    recipientCount: number;
    sentByEmail: string;
  }
) {
  const slugId = `ed-${data.editionNumber}-${Date.now()}`;
  const [row] = await db
    .insert(portalNewsletterEditions)
    .values({
      siteId,
      slugId,
      editionNumber: data.editionNumber,
      subject: data.subject.trim().slice(0, 180),
      highlights: data.highlights.trim().slice(0, 3000),
      recipientCount: Math.max(0, Math.round(data.recipientCount || 0)),
      sentByEmail: data.sentByEmail.trim().slice(0, 120),
    })
    .returning();
  return row;
}
