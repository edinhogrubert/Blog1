import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. MULTI-CLIENT & MULTI-SITE FOUNDATION
// ============================================================================
export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  contactName: text('contact_name').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  plan: text('plan').notNull().default('padrao'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sites = pgTable(
  'sites',
  {
    id: serial('id').primaryKey(),
    clientId: integer('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    primaryDomain: text('primary_domain').notNull().default(''),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    modulesJson: text('modules_json').notNull().default('{}'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('sites_client_idx').on(table.clientId)]
);

// ============================================================================
// 2. IDENTITY, CREDENTIALS, REVOCABLE SESSIONS & PASSWORD RESET
// ============================================================================
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // local:<id>
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('cidadao'), // 'admin' | 'gestor' | 'cidadao'
  municipality: text('municipality').notNull().default('Crissiumal'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const localCredentials = pgTable('local_credentials', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('gestor'), // 'admin' | 'gestor' (legacy compat)
  adminLevel: text('admin_level').notNull().default('client_admin'), // 'provider_admin' | 'client_admin' | 'content_editor'
  defaultSiteId: integer('default_site_id').references(() => sites.id, { onDelete: 'set null' }),
  municipality: text('municipality').notNull().default('Site Principal'),
  passwordHash: text('password_hash').notNull(), // scrypt$<saltHex>$<keyHex>
  active: boolean('active').notNull().default(true),
  emailVerified: boolean('email_verified').notNull().default(true),
  passwordChangedAt: timestamp('password_changed_at'),
  lastLoginAt: timestamp('last_login_at'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userSiteRoles = pgTable(
  'user_site_roles',
  {
    id: serial('id').primaryKey(),
    credentialId: integer('credential_id')
      .notNull()
      .references(() => localCredentials.id, { onDelete: 'cascade' }),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('client_admin'), // 'client_admin' | 'content_editor'
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_site_roles_cred_site_uniq').on(table.credentialId, table.siteId),
    index('user_site_roles_site_idx').on(table.siteId),
  ]
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    credentialId: integer('credential_id').references(() => localCredentials.id, {
      onDelete: 'cascade',
    }),
    tokenHash: text('token_hash').notNull().unique(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    role: text('role').notNull().default('gestor'),
    adminLevel: text('admin_level').notNull().default('client_admin'),
    siteId: integer('site_id').notNull().default(1),
    municipality: text('municipality').notNull().default('Site Principal'),
    userAgent: text('user_agent').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('user_sessions_email_idx').on(table.email),
    index('user_sessions_expires_idx').on(table.expiresAt),
  ]
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: serial('id').primaryKey(),
    credentialId: integer('credential_id')
      .notNull()
      .references(() => localCredentials.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    requestedIp: text('requested_ip').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('password_reset_cred_idx').on(table.credentialId)]
);

// ============================================================================
// 3. SUBDOMAINS, AUDIT TRAIL, SETTINGS, DRAFTS & REVISIONS
// ============================================================================
export const portalSubdomains = pgTable('portal_subdomains', {
  id: serial('id').primaryKey(),
  siteId: integer('site_id').references(() => sites.id, { onDelete: 'set null' }),
  slug: text('slug').notNull().unique(),
  hostname: text('hostname').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  targetType: text('target_type').notNull().default('portal_page'),
  targetValue: text('target_value').notNull(),
  themeAccent: text('theme_accent').notNull().default('sky'),
  active: boolean('active').notNull().default(true),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const securityAuditLogs = pgTable(
  'security_audit_logs',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    clientId: integer('client_id'),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    actorType: text('actor_type').notNull().default('client_admin'), // 'provider_technical' | 'client_admin' | 'content_editor' | 'system'
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull().default('portal'),
    target: text('target').notNull(),
    reason: text('reason').notNull().default(''),
    details: text('details').notNull().default(''),
    beforeJson: text('before_json').notNull().default(''),
    afterJson: text('after_json').notNull().default(''),
    sessionId: integer('session_id'),
    source: text('source').notNull().default('web'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_site_created_idx').on(table.siteId, table.createdAt),
    index('audit_actor_type_idx').on(table.actorType),
  ]
);

// Preserved legacy table for seamless upgrades
export const portalSettings = pgTable('portal_settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
  updatedBy: text('updated_by').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Multi-tenant & per-user draft settings with optimistic concurrency version
export const siteSettings = pgTable(
  'site_settings',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    settingKey: text('setting_key').notNull(), // 'visual_builder' | 'site_appearance' | 'visual_builder_draft'
    ownerEmail: text('owner_email').notNull().default(''), // '' for live site setting; email for user-scoped draft
    valueJson: text('value_json').notNull(),
    version: integer('version').notNull().default(1),
    updatedBy: text('updated_by').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('site_settings_scope_uniq').on(table.siteId, table.settingKey, table.ownerEmail),
  ]
);

export const portalSettingRevisions = pgTable(
  'portal_setting_revisions',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    settingKey: text('setting_key').notNull(),
    valueJson: text('value_json').notNull(),
    summary: text('summary').notNull().default(''),
    actorEmail: text('actor_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('setting_revisions_site_idx').on(table.siteId, table.createdAt)]
);

export const portalEngagementEvents = pgTable(
  'portal_engagement_events',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    eventType: text('event_type').notNull(),
    targetId: text('target_id').notNull(),
    channel: text('channel').notNull().default(''),
    municipality: text('municipality').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('engagement_site_created_idx').on(table.siteId, table.createdAt)]
);

// ============================================================================
// 4. MEDIA & DOCUMENT LIBRARY (PERSISTENT STORAGE METADATA)
// ============================================================================
export const mediaFiles = pgTable(
  'media_files',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    filename: text('filename').notNull(),
    originalName: text('original_name').notNull().default(''),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    kind: text('kind').notNull().default('image'), // 'image' | 'document'
    url: text('url').notNull(),
    uploadedBy: text('uploaded_by').notNull().default(''),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('media_files_site_idx').on(table.siteId, table.createdAt)]
);

// ============================================================================
// 5. CMS & CITIZEN PARTICIPATION TABLES (100% POSTGRESQL, MULTI-SITE)
// ============================================================================
export const portalMunicipalities = pgTable(
  'portal_municipalities',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    name: text('name').notNull(),
    state: text('state').notNull().default('RS'),
    ibgeCode: text('ibge_code').notNull().default(''),
    lat: doublePrecision('lat').notNull().default(-27.4986),
    lng: doublePrecision('lng').notNull().default(-54.1011),
    populationLabel: text('population_label').notNull().default(''),
  },
  (table) => [uniqueIndex('portal_mun_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalArticles = pgTable(
  'portal_articles',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    category: text('category').notNull().default('Comunidade'),
    municipality: text('municipality').notNull().default('Crissiumal'),
    neighborhood: text('neighborhood').notNull().default('Centro'),
    author: text('author').notNull().default('Equipe do Portal'),
    readTimeMinutes: integer('read_time_minutes').notNull().default(3),
    imageUrl: text('image_url').notNull().default(''),
    featured: boolean('featured').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    status: text('status').notNull().default('published'), // 'published' | 'draft'
    body: text('body').notNull(),
    publishedAt: text('published_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('portal_articles_site_slug_uniq').on(table.siteId, table.slugId),
    index('portal_articles_site_created_idx').on(table.siteId, table.createdAt),
    index('portal_articles_site_order_idx').on(table.siteId, table.sortOrder),
  ]
);

export const portalMuralAds = pgTable(
  'portal_mural_ads',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    linkUrl: text('link_url').notNull().default(''),
    afterPosition: integer('after_position').notNull().default(5),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('portal_mural_ads_site_pos_idx').on(table.siteId, table.afterPosition)]
);

export const portalProposals = pgTable(
  'portal_proposals',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    axis: text('axis').notNull().default('Desenvolvimento Regional'),
    status: text('status').notNull().default('Em Tramitação'),
    municipalityScope: text('municipality_scope').notNull().default('Região Celeiro'),
    summary: text('summary').notNull(),
    impactMetric: text('impact_metric').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_proposals_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalAmendments = pgTable(
  'portal_amendments',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    number: text('number').notNull(),
    title: text('title').notNull(),
    municipality: text('municipality').notNull(),
    area: text('area').notNull().default('Infraestrutura'),
    year: integer('year').notNull().default(2026),
    allocatedValue: doublePrecision('allocated_value').notNull().default(0),
    paidValue: doublePrecision('paid_value').notNull().default(0),
    status: text('status').notNull().default('Empenhada'),
    federalSourceCode: text('federal_source_code').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_amendments_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalPublicWorks = pgTable(
  'portal_public_works',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    title: text('title').notNull(),
    municipality: text('municipality').notNull(),
    neighborhood: text('neighborhood').notNull().default('Centro'),
    interventionType: text('intervention_type').notNull().default('Pavimentação'),
    status: text('status').notNull().default('Em Execução'),
    progressPercent: integer('progress_percent').notNull().default(0),
    budget: doublePrecision('budget').notNull().default(0),
    amendmentRef: text('amendment_ref').notNull().default(''),
    contractor: text('contractor').notNull().default(''),
    expectedCompletion: text('expected_completion').notNull().default(''),
    description: text('description').notNull(),
    imageUrl: text('image_url').notNull().default(''),
    lat: doublePrecision('lat').notNull().default(-27.4986),
    lng: doublePrecision('lng').notNull().default(-54.1011),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('portal_works_site_slug_uniq').on(table.siteId, table.slugId),
    index('portal_works_site_updated_idx').on(table.siteId, table.updatedAt),
  ]
);

export const portalPublicDocuments = pgTable(
  'portal_public_documents',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull().default('Prestação de Contas'),
    year: integer('year').notNull().default(2026),
    summary: text('summary').notNull(),
    fileUrl: text('file_url').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_docs_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalMediaItems = pgTable(
  'portal_media_items',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    kind: text('kind').notNull().default('photo'), // 'photo' | 'video'
    title: text('title').notNull(),
    municipality: text('municipality').notNull().default('Crissiumal'),
    neighborhood: text('neighborhood').notNull().default(''),
    dateLabel: text('date_label').notNull().default(''),
    caption: text('caption').notNull().default(''),
    speakerName: text('speaker_name').notNull().default(''),
    speakerRole: text('speaker_role').notNull().default(''),
    quote: text('quote').notNull().default(''),
    mediaUrl: text('media_url').notNull(),
    duration: text('duration').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_media_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalServiceAlerts = pgTable(
  'portal_service_alerts',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    title: text('title').notNull(),
    municipality: text('municipality').notNull(),
    severity: text('severity').notNull().default('Atenção'),
    category: text('category').notNull().default('Defesa Civil e Chuvas'),
    message: text('message').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_alerts_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalComments = pgTable(
  'portal_comments',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    targetId: text('target_id').notNull(),
    targetType: text('target_type').notNull(), // 'article' | 'proposal'
    authorName: text('author_name').notNull(),
    municipality: text('municipality').notNull().default('Crissiumal'),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('portal_comments_site_slug_uniq').on(table.siteId, table.slugId),
    index('portal_comments_site_target_idx').on(table.siteId, table.targetId),
  ]
);

export const portalSatisfactionRatings = pgTable(
  'portal_satisfaction_ratings',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    area: text('area').notNull(),
    municipality: text('municipality').notNull().default('Crissiumal'),
    score: integer('score').notNull(),
    feedback: text('feedback').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_ratings_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalCitizenRequests = pgTable(
  'portal_citizen_requests',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    protocolCode: text('protocol_code').notNull().unique(),
    citizenName: text('citizen_name').notNull(),
    citizenContact: text('citizen_contact').notNull(),
    municipality: text('municipality').notNull(),
    neighborhood: text('neighborhood').notNull(),
    category: text('category').notNull(),
    urgency: text('urgency').notNull().default('Normal'),
    description: text('description').notNull(),
    status: text('status').notNull().default('recebido'),
    assignedDepartment: text('assigned_department').notNull().default('Triagem Regional'),
    managerNotes: text('manager_notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('portal_requests_site_status_idx').on(table.siteId, table.status)]
);

export const portalNewsletterSubscribers = pgTable(
  'portal_newsletter_subscribers',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    name: text('name').notNull(),
    email: text('email').notNull(),
    municipality: text('municipality').notNull().default('Crissiumal'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_subscribers_site_email_uniq').on(table.siteId, table.email)]
);

export const portalNewsletterEditions = pgTable(
  'portal_newsletter_editions',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    slugId: text('slug_id').notNull(),
    editionNumber: integer('edition_number').notNull(),
    subject: text('subject').notNull(),
    highlights: text('highlights').notNull(),
    recipientCount: integer('recipient_count').notNull().default(0),
    sentByEmail: text('sent_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('portal_editions_site_slug_uniq').on(table.siteId, table.slugId)]
);

export const portalContactMessages = pgTable(
  'portal_contact_messages',
  {
    id: serial('id').primaryKey(),
    siteId: integer('site_id').notNull().default(1),
    senderName: text('sender_name').notNull(),
    senderEmail: text('sender_email').notNull(),
    municipality: text('municipality').notNull().default('Crissiumal'),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('novo'), // 'novo' | 'respondido'
    repliedAt: timestamp('replied_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('portal_contacts_site_status_idx').on(table.siteId, table.status)]
);

// ============================================================================
// RELATIONS
// ============================================================================
export const clientsRelations = relations(clients, ({ many }) => ({
  sites: many(sites),
}));

export const sitesRelations = relations(sites, ({ one, many }) => ({
  client: one(clients, {
    fields: [sites.clientId],
    references: [clients.id],
  }),
  userRoles: many(userSiteRoles),
}));

export const usersRelations = relations(users, ({ many }) => ({
  createdCredentials: many(localCredentials),
  createdSubdomains: many(portalSubdomains),
}));

export const localCredentialsRelations = relations(localCredentials, ({ one, many }) => ({
  createdBy: one(users, {
    fields: [localCredentials.createdByUserId],
    references: [users.id],
  }),
  siteRoles: many(userSiteRoles),
  sessions: many(userSessions),
}));

export const userSiteRolesRelations = relations(userSiteRoles, ({ one }) => ({
  credential: one(localCredentials, {
    fields: [userSiteRoles.credentialId],
    references: [localCredentials.id],
  }),
  site: one(sites, {
    fields: [userSiteRoles.siteId],
    references: [sites.id],
  }),
}));

export const portalSubdomainsRelations = relations(portalSubdomains, ({ one }) => ({
  createdBy: one(users, {
    fields: [portalSubdomains.createdByUserId],
    references: [users.id],
  }),
  site: one(sites, {
    fields: [portalSubdomains.siteId],
    references: [sites.id],
  }),
}));
