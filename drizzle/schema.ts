import { pgTable, pgEnum, uuid, text, timestamp, bytea, primaryKey, uniqueIndex, index } from "drizzle-orm/pg-core";

export const plumRole = pgEnum("plum_role", ["admin"]);

export const plumUsers = pgTable("plum_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  emailNormalized: text("email_normalized").generatedAlwaysAs("lower(trim(email))"),
  passwordHash: text("password_hash"),
  displayName: text("display_name").notNull().default(""),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("plum_users_email_normalized_unique").on(table.emailNormalized)]);

export const plumUserRoles = pgTable("plum_user_roles", {
  userId: uuid("user_id").notNull().references(() => plumUsers.id, { onDelete: "cascade" }),
  role: plumRole("role").notNull(),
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
