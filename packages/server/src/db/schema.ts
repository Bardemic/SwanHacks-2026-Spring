import { pgTable, pgEnum, text, timestamp, boolean, jsonb, real, integer } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
        .notNull()
        .references(() => user.id),
});

export const account = pgTable("account", {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
        .notNull()
        .references(() => user.id),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const profile = pgTable("profile", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .unique()
        .references(() => user.id, { onDelete: "cascade" }),
    bio: text("bio"),
    linkedinUrl: text("linkedin_url"),
    githubUrl: text("github_url"),
    portfolioUrl: text("portfolio_url"),
    gpa: text("gpa"),
    location: text("location"),
    lastExtensionPing: timestamp("last_extension_ping"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const education = pgTable("education", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    school: text("school").notNull(),
    degree: text("degree"),
    fieldOfStudy: text("field_of_study"),
    startYear: text("start_year"),
    endYear: text("end_year"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const experience = pgTable("experience", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    isCurrent: boolean("is_current").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const skill = pgTable("skill", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const resume = pgTable("resume", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .unique()
        .references(() => user.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    r2Key: text("r2_key").notNull(),
    fileBase64: text("file_base64"),
    extractedText: text("extracted_text"),
    parsedData: jsonb("parsed_data"),
    uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
});

export const linkedinImport = pgTable("linkedin_import", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .unique()
        .references(() => user.id, { onDelete: "cascade" }),
    linkedinUrl: text("linkedin_url").notNull(),
    scrapedData: jsonb("scraped_data"),
    analysis: jsonb("analysis"),
    importedAt: timestamp("imported_at").notNull().defaultNow(),
});

export const project = pgTable("project", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    url: text("url"),
    technologies: text("technologies"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ── Outreach Analytics ──

export const outreachChannelEnum = pgEnum("outreach_channel", [
    "linkedin",
    "email",
    "twitter",
    "other",
]);

export const outreachOutcomeEnum = pgEnum("outreach_outcome", [
    "pending",
    "no_response",
    "response",
    "meeting",
    "referral",
]);

export const recipientProfile = pgTable("recipient_profile", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    linkedinUrl: text("linkedin_url").notNull().unique(),
    name: text("name").notNull(),
    headline: text("headline"),
    location: text("location"),
    about: text("about"),
    scrapedData: jsonb("scraped_data").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const outreachMessage = pgTable("outreach_message", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    recipientProfileId: text("recipient_profile_id")
        .notNull()
        .references(() => recipientProfile.id),
    rawText: text("raw_text").notNull(),
    decomposition: jsonb("decomposition"),
    strategyTags: text("strategy_tags").array(),
    channel: outreachChannelEnum("channel").notNull().default("linkedin"),
    outcome: outreachOutcomeEnum("outcome").notNull().default("pending"),
    outcomeRecordedAt: timestamp("outcome_recorded_at"),
    outcomeSource: text("outcome_source").default("manual"),
    effectivenessScore: real("effectiveness_score"),
    sentAt: timestamp("sent_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const extensionToken = pgTable("extension_token", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    label: text("label").notNull().default("Default"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at"),
});

export const componentScore = pgTable("component_score", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    componentType: text("component_type").notNull(),
    componentValue: text("component_value").notNull(),
    totalMessages: integer("total_messages").notNull().default(0),
    positiveOutcomes: integer("positive_outcomes").notNull().default(0),
    wilsonScore: real("wilson_score").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const searchCache = pgTable("search_cache", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    cacheKey: text("cache_key").notNull().unique(),
    school: text("school").notNull(),
    company: text("company").notNull(),
    keywords: text("keywords").notNull().default(""),
    results: jsonb("results").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
});

export const profileCache = pgTable("profile_cache", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    slug: text("slug").notNull().unique(),
    profileUrl: text("profile_url").notNull(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
});

export const searchHistory = pgTable("search_history", {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
    school: text("school").notNull(),
    company: text("company").notNull(),
    keywords: text("keywords").notNull().default(""),
    searchCacheId: text("search_cache_id")
        .references(() => searchCache.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});
