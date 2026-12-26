import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID or local:<id>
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
  role: text('role').notNull().default('gestor'), // 'admin' | 'gestor'
  municipality: text('municipality').notNull().default('Crissiumal'),
  passwordHash: text('password_hash').notNull(), // scrypt$<saltHex>$<keyHex>
  active: boolean('active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const portalSubdomains = pgTable('portal_subdomains', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // e.g., 'palestras', 'obras', 'jornal', 'admin'
  hostname: text('hostname').notNull(), // e.g., 'palestras.walterluizheck.duckdns.org'
  title: text('title').notNull(),
  description: text('description').notNull(),
  targetType: text('target_type').notNull().default('portal_page'), // 'portal_page' | 'proxy_service' | 'redirect'
  targetValue: text('target_value').notNull(), // e.g., 'palestras' | 'http://127.0.0.1:4001' | 'https://...'
  themeAccent: text('theme_accent').notNull().default('sky'), // 'sky' | 'agro'
  active: boolean('active').notNull().default(true),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const securityAuditLogs = pgTable('security_audit_logs', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const portalSettings = pgTable('portal_settings', {
  key: text('key').primaryKey(), // 'visual_builder' | 'site_appearance'
  valueJson: text('value_json').notNull(),
  updatedBy: text('updated_by').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  createdCredentials: many(localCredentials),
  createdSubdomains: many(portalSubdomains),
}));

export const localCredentialsRelations = relations(localCredentials, ({ one }) => ({
  createdBy: one(users, {
    fields: [localCredentials.createdByUserId],
    references: [users.id],
  }),
}));

export const portalSubdomainsRelations = relations(portalSubdomains, ({ one }) => ({
  createdBy: one(users, {
    fields: [portalSubdomains.createdByUserId],
    references: [users.id],
  }),
}));
