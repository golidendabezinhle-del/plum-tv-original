import { pgTable, uuid, text, timestamp, bytea, primaryKey, uniqueIndex, index, integer, bigint, boolean, jsonb, bigserial } from "drizzle-orm/pg-core";

export const plumRole = pgEnum("plum_role", ["admin"]);

export const plumUsers = pgTable("plum_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email"),
  phoneE164: text("phone_e164"),
  phonePasswordHash: text("phone_password_hash"),
  emailNormalized: text("email_normalized").generatedAlwaysAs("lower(trim(email))"),
  passwordHash: text("password_hash"),
  displayName: text("display_name").notNull().default(""),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("plum_users_email_normalized_unique").on(table.emailNormalized), uniqueIndex("plum_users_phone_e164_unique").on(table.phoneE164)]);

export const plumUserRoles = pgTable("plum_user_roles", {
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.userId, table.role] })]);

export const plumSessions = pgTable("plum_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  tokenHash: bytea("token_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  userAgent: text("user_agent"),
  ipDigest: bytea("ip_digest"),
}, (table) => [
  uniqueIndex("plum_sessions_token_hash_unique").on(table.tokenHash),
  index("plum_sessions_user_active_idx").on(table.userId, table.expiresAt),
  index("plum_sessions_expiry_idx").on(table.expiresAt),
]);

export const plumEmailVerificationTokens = pgTable("plum_email_verification_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  tokenHash: bytea("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("plum_email_verification_token_hash_unique").on(table.tokenHash)]);

export const plumPasswordResetTokens = pgTable("plum_password_reset_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  tokenHash: bytea("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("plum_password_reset_token_hash_unique").on(table.tokenHash)]);

export const plumTitles = pgTable("plum_titles", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(), description: text("description").notNull().default(""),
  category: text("category").notNull().default("movie"), genres: text("genres").array().notNull().default([]),
  releaseYear: integer("release_year"), posterUrl: text("poster_url"), backdropUrl: text("backdrop_url"),
  videoUrl: text("video_url"), sourceType: text("source_type"), subtitleUrl: text("subtitle_url"),
  isAfrican: boolean("is_african").notNull().default(false), isFeatured: boolean("is_featured").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(true), views: bigint("views", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const plumEpisodes = pgTable("plum_episodes", {
  id: uuid("id").defaultRandom().primaryKey(), titleId: uuid("title_id").notNull().references(() => plumTitles.id, { onDelete: "cascade" }),
  season: integer("season").notNull().default(1), episodeNumber: integer("episode_number").notNull().default(1),
  name: text("name").notNull().default(""), description: text("description").notNull().default(""),
  videoUrl: text("video_url").notNull(), sourceType: text("source_type"), subtitleUrl: text("subtitle_url"),
  thumbnailUrl: text("thumbnail_url"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const plumChannels = pgTable("plum_channels", {
  id: uuid("id").defaultRandom().primaryKey(), slug: text("slug").notNull(),
  name: text("name").notNull(), description: text("description").notNull().default(""),
  logoUrl: text("logo_url"), isRealtime: boolean("is_realtime").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(true), sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  scheduleStartedAt: timestamp("schedule_started_at", { withTimezone: true }),
}, (table) => [uniqueIndex("plum_channels_slug_unique").on(table.slug)]);
export const plumChannelItems = pgTable("plum_channel_items", {
  id: uuid("id").defaultRandom().primaryKey(), channelId: uuid("channel_id").notNull().references(() => plumChannels.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""), videoUrl: text("video_url").notNull(), sourceType: text("source_type"),
  position: integer("position").notNull().default(0), durationSeconds: integer("duration_seconds"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const plumWatchHistory = pgTable("plum_watch_history", {
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  titleId: uuid("title_id").notNull().references(() => plumTitles.id, { onDelete: "cascade" }),
  episodeId: uuid("episode_id").references(() => plumEpisodes.id, { onDelete: "set null" }),
  positionSeconds: integer("position_seconds").notNull().default(0), durationSeconds: integer("duration_seconds"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.userId, table.titleId] })]);
export const plumMyList = pgTable("plum_my_list", {
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  titleId: uuid("title_id").notNull().references(() => plumTitles.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.userId, table.titleId] })]);
export const plumSubscriptions = pgTable("plum_subscriptions", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  planCode: text("plan_code").notNull(), amountCents: integer("amount_cents").notNull(), status: text("status").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }), endsAt: timestamp("ends_at", { withTimezone: true }),
  paymentReference: text("payment_reference"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const plumPayments = pgTable("plum_payments", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  subscriptionId: uuid("subscription_id").references(() => plumSubscriptions.id, { onDelete: "set null" }),
  provider: text("provider").notNull().default("paystack"), reference: text("reference").notNull(),
  amountCents: integer("amount_cents").notNull(), currency: text("currency").notNull().default("ZAR"),
  status: text("status").notNull(), providerResponse: jsonb("provider_response"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("plum_payments_reference_unique").on(table.reference)]);
export const plumSupportMessages = pgTable("plum_support_messages", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").references(() => plumUsers.id, { onDelete: "set null" }),
  email: text("email"), senderName: text("sender_name"), senderContact: text("sender_contact"), subject: text("subject").notNull().default(""), message: text("message").notNull(),
  status: text("status").notNull().default("open"), adminReply: text("admin_reply"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const plumAnalyticsEvents = pgTable("plum_analytics_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(), userId: uuid("user_id").references(() => plumUsers.id, { onDelete: "set null" }),
  eventName: text("event_name").notNull(), titleId: uuid("title_id").references(() => plumTitles.id, { onDelete: "set null" }),
  metadata: jsonb("metadata").notNull().default({}), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const plumPlaybackPresence = pgTable("plum_playback_presence", {
  visitorId: uuid("visitor_id").notNull(),
  sessionId: uuid("session_id").primaryKey(),
  userId: uuid("user_id").references(() => plumUsers.id, { onDelete: "set null" }),
  mediaType: text("media_type").notNull(),
  mediaId: text("media_id").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
}, (table) => [index("plum_playback_presence_active_idx").on(table.mediaType, table.lastSeenAt), index("plum_playback_presence_visitor_idx").on(table.visitorId, table.startedAt)]);
