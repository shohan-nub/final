import { sql } from "drizzle-orm";
import { bigint, boolean, char, check, datetime, index, int, json, mysqlEnum, mysqlTable, smallint, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

const created = () => datetime("created_at", { mode: "string", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const updated = () => datetime("updated_at", { mode: "string", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);

export const adminUsers = mysqlTable("admin_users", {
  id: char("id", { length: 36 }).primaryKey(),
  email: varchar("email", { length: 254 }).notNull(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  role: mysqlEnum("role", ["owner", "editor"]).notNull().default("editor"),
  isActive: boolean("is_active").notNull().default(true),
  failedLoginCount: smallint("failed_login_count", { unsigned: true }).notNull().default(0),
  lockedUntil: datetime("locked_until", { mode: "string", fsp: 3 }),
  lastLoginAt: datetime("last_login_at", { mode: "string", fsp: 3 }),
  createdAt: created(), updatedAt: updated(),
}, table => [uniqueIndex("admin_users_email_unique").on(table.email)]);

export const adminSessions = mysqlTable("admin_sessions", {
  id: char("id", { length: 36 }).primaryKey(),
  userId: char("user_id", { length: 36 }).notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
  tokenHash: char("token_hash", { length: 64 }).notNull(),
  csrfHash: char("csrf_hash", { length: 64 }).notNull(),
  userAgentHash: char("user_agent_hash", { length: 64 }),
  expiresAt: datetime("expires_at", { mode: "string", fsp: 3 }).notNull(),
  revokedAt: datetime("revoked_at", { mode: "string", fsp: 3 }),
  createdAt: created(),
}, table => [uniqueIndex("admin_sessions_token_unique").on(table.tokenHash), index("admin_sessions_user_idx").on(table.userId), index("admin_sessions_expiry_idx").on(table.expiresAt)]);

export const mediaAssets = mysqlTable("media_assets", {
  id: char("id", { length: 36 }).primaryKey(),
  kind: mysqlEnum("kind", ["image", "video"]).notNull(),
  sourceKind: mysqlEnum("source_kind", ["local", "uploaded"]).notNull().default("uploaded"),
  storageKey: varchar("storage_key", { length: 512 }).notNull(),
  publicPath: varchar("public_path", { length: 1024 }),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  byteSize: bigint("byte_size", { mode: "number", unsigned: true }).notNull(),
  sha256: char("sha256", { length: 64 }).notNull(),
  width: int("width", { unsigned: true }), height: int("height", { unsigned: true }),
  durationMs: int("duration_ms", { unsigned: true }),
  altText: varchar("alt_text", { length: 300 }),
  visibility: mysqlEnum("visibility", ["private", "public"]).notNull().default("private"),
  status: mysqlEnum("status", ["pending", "ready", "quarantined", "deleted"]).notNull().default("pending"),
  version: int("version", { unsigned: true }).notNull().default(1),
  uploadedBy: char("uploaded_by", { length: 36 }).references(() => adminUsers.id, { onDelete: "set null" }),
  createdAt: created(), updatedAt: updated(),
}, table => [uniqueIndex("media_assets_storage_key_unique").on(table.storageKey), index("media_assets_public_idx").on(table.visibility, table.status)]);

export const projects = mysqlTable("projects", {
  id: char("id", { length: 36 }).primaryKey(),
  publicKey: varchar("public_key", { length: 64 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  description: text("description"),
  displayLabel: varchar("display_label", { length: 160 }),
  coverMediaId: char("cover_media_id", { length: 36 }).references(() => mediaAssets.id, { onDelete: "restrict" }),
  coverAlt: varchar("cover_alt", { length: 300 }).notNull(),
  liveUrl: varchar("live_url", { length: 2048 }),
  githubUrl: varchar("github_url", { length: 2048 }),
  sortOrder: int("sort_order").notNull().default(0),
  isPublished: boolean("is_published").notNull().default(false),
  publishedAt: datetime("published_at", { mode: "string", fsp: 3 }),
  version: int("version", { unsigned: true }).notNull().default(1),
  createdAt: created(), updatedAt: updated(),
}, table => [
  uniqueIndex("projects_public_key_unique").on(table.publicKey), uniqueIndex("projects_slug_unique").on(table.slug),
  index("projects_public_order_idx").on(table.isPublished, table.sortOrder, table.id),
  check("projects_public_cover_check", sql`${table.isPublished} = 0 OR (${table.coverMediaId} IS NOT NULL AND ${table.publishedAt} IS NOT NULL)`),
]);

export const projectMedia = mysqlTable("project_media", {
  id: char("id", { length: 36 }).primaryKey(),
  projectId: char("project_id", { length: 36 }).notNull().references(() => projects.id, { onDelete: "cascade" }),
  mediaAssetId: char("media_asset_id", { length: 36 }).notNull().references(() => mediaAssets.id, { onDelete: "restrict" }),
  altText: varchar("alt_text", { length: 300 }), caption: varchar("caption", { length: 1000 }),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: created(), updatedAt: updated(),
}, table => [uniqueIndex("project_media_pair_unique").on(table.projectId, table.mediaAssetId), index("project_media_order_idx").on(table.projectId, table.sortOrder)]);

export const siteMediaSlots = mysqlTable("site_media_slots", {
  slotKey: varchar("slot_key", { length: 80 }).primaryKey(),
  mediaAssetId: char("media_asset_id", { length: 36 }).notNull().references(() => mediaAssets.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  version: int("version", { unsigned: true }).notNull().default(1),
  updatedBy: char("updated_by", { length: 36 }).references(() => adminUsers.id, { onDelete: "set null" }),
  updatedAt: updated(),
});

export const contactInquiries = mysqlTable("contact_inquiries", {
  id: char("id", { length: 36 }).primaryKey(),
  kind: mysqlEnum("kind", ["project-inquiry", "general"]).notNull(),
  name: varchar("name", { length: 100 }).notNull(), email: varchar("email", { length: 254 }).notNull(),
  company: varchar("company", { length: 150 }), subject: varchar("subject", { length: 160 }).notNull(),
  serviceKey: varchar("service_key", { length: 64 }), serviceLabel: varchar("service_label", { length: 160 }).notNull(),
  budgetKey: varchar("budget_key", { length: 32 }), budgetLabel: varchar("budget_label", { length: 80 }),
  timeline: varchar("timeline", { length: 150 }), websiteUrl: varchar("website_url", { length: 2048 }),
  message: text("message").notNull(),
  status: mysqlEnum("status", ["new", "emailed", "delivery_failed", "archived"]).notNull().default("new"),
  emailProvider: varchar("email_provider", { length: 16 }), emailProviderId: varchar("email_provider_id", { length: 255 }),
  attemptCount: smallint("attempt_count", { unsigned: true }).notNull().default(0),
  lastErrorCode: varchar("last_error_code", { length: 64 }),
  sentAt: datetime("sent_at", { mode: "string", fsp: 3 }),
  idempotencyKey: char("idempotency_key", { length: 36 }), requestHash: char("request_hash", { length: 64 }),
  createdAt: created(), updatedAt: updated(),
}, table => [uniqueIndex("contact_inquiries_idempotency_unique").on(table.idempotencyKey), index("contact_inquiries_created_idx").on(table.createdAt), index("contact_inquiries_status_idx").on(table.status)]);

export const auditLogs = mysqlTable("audit_logs", {
  id: char("id", { length: 36 }).primaryKey(),
  actorId: char("actor_id", { length: 36 }).references(() => adminUsers.id, { onDelete: "set null" }),
  action: varchar("action", { length: 80 }).notNull(), entityType: varchar("entity_type", { length: 64 }).notNull(),
  entityId: varchar("entity_id", { length: 80 }),
  details: json("details").$type<Record<string, string | number | boolean | null>>(),
  createdAt: created(),
}, table => [index("audit_logs_created_idx").on(table.createdAt), index("audit_logs_entity_idx").on(table.entityType, table.entityId)]);
