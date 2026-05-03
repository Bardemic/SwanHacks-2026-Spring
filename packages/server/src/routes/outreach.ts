import { z } from "zod";
import { eq, and, desc, inArray, sql, lt } from "drizzle-orm";
import { generateObject } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { protectedProcedure, router } from "../trpc.js";
import { db } from "../db/index.js";
import {
    outreachMessage,
    recipientProfile,
    componentScore,
    profile,
    education,
    experience,
    skill,
    project,
} from "../db/schema.js";
import { outreachAdviceSchema, effectivenessScoreSchema } from "../ai/schemas.js";
import { buildAdvicePrompt, buildEffectivenessPrompt } from "../ai/prompts.js";
import { computeSharedConnections } from "../ai/utils.js";
import { outreachQueue } from "../queue/outreach-queue.js";

const linkedInPersonSchema = z.object({
    name: z.string(),
    headline: z.string().optional().default(""),
    location: z.string().optional().default(""),
    profileUrl: z.string(),
    pfpUrl: z.string().optional().default(""),
    about: z.string().optional().default(""),
    experience: z.array(z.object({
        title: z.string(),
        company: z.string(),
        duration: z.string().optional().default(""),
        description: z.string().optional().default(""),
    })).optional().default([]),
    education: z.array(z.object({
        school: z.string(),
        degree: z.string().optional().default(""),
        duration: z.string().optional().default(""),
        description: z.string().optional().default(""),
    })).optional().default([]),
    languages: z.array(z.string()).optional().default([]),
});

export const outreachRouter = router({
    // ── Send a message ──
    sendMessage: protectedProcedure
        .input(z.object({
            recipientData: linkedInPersonSchema,
            rawText: z.string().min(1),
            channel: z.enum(["linkedin", "email", "twitter", "other"]).default("linkedin"),
        }))
        .mutation(async ({ ctx, input }) => {
            // Upsert recipient profile
            const existing = await db.query.recipientProfile.findFirst({
                where: eq(recipientProfile.linkedinUrl, input.recipientData.profileUrl),
            });

            let recipientId: string;
            if (existing) {
                recipientId = existing.id;
                // Update with latest scraped data
                await db.update(recipientProfile)
                    .set({
                        name: input.recipientData.name,
                        headline: input.recipientData.headline,
                        location: input.recipientData.location,
                        about: input.recipientData.about,
                        scrapedData: input.recipientData,
                        updatedAt: new Date(),
                    })
                    .where(eq(recipientProfile.id, existing.id));
            } else {
                const [created] = await db.insert(recipientProfile)
                    .values({
                        linkedinUrl: input.recipientData.profileUrl,
                        name: input.recipientData.name,
                        headline: input.recipientData.headline,
                        location: input.recipientData.location,
                        about: input.recipientData.about,
                        scrapedData: input.recipientData,
                    })
                    .returning();
                recipientId = created.id;
            }

            // Insert outreach message
            const [message] = await db.insert(outreachMessage)
                .values({
                    userId: ctx.user.id,
                    recipientProfileId: recipientId,
                    rawText: input.rawText,
                    channel: input.channel,
                })
                .returning();

            // Queue async decomposition
            await outreachQueue.add("decompose-message", {
                messageId: message.id,
                userId: ctx.user.id,
            });

            return { success: true, messageId: message.id };
        }),

    // ── Get message history ──
    getMessages: protectedProcedure
        .input(z.object({
            limit: z.number().min(1).max(50).optional(),
            cursor: z.string().optional(),
            recipientProfileId: z.string().optional(),
        }).optional())
        .query(async ({ ctx, input: rawInput }) => {
            const input = rawInput ?? {};
            const limit = input.limit ?? 20;
            const conditions = [eq(outreachMessage.userId, ctx.user.id)];
            if (input.recipientProfileId) {
                conditions.push(eq(outreachMessage.recipientProfileId, input.recipientProfileId));
            }
            if (input.cursor) {
                const cursorMsg = await db.query.outreachMessage.findFirst({
                    where: eq(outreachMessage.id, input.cursor),
                });
                if (cursorMsg) {
                    conditions.push(lt(outreachMessage.sentAt, cursorMsg.sentAt));
                }
            }

            const messages = await db.query.outreachMessage.findMany({
                where: and(...conditions),
                orderBy: desc(outreachMessage.sentAt),
                limit,
                with: {
                    recipientProfile: true,
                },
            });

            return {
                messages,
                nextCursor: messages.length === limit ? messages[messages.length - 1].id : null,
            };
        }),

    // ── Record outcome for a message ──
    recordOutcome: protectedProcedure
        .input(z.object({
            messageId: z.string(),
            outcome: z.enum(["no_response", "response", "meeting", "referral"]),
        }))
        .mutation(async ({ ctx, input }) => {
            const [updated] = await db.update(outreachMessage)
                .set({
                    outcome: input.outcome,
                    outcomeRecordedAt: new Date(),
                })
                .where(and(
                    eq(outreachMessage.id, input.messageId),
                    eq(outreachMessage.userId, ctx.user.id),
                ))
                .returning();

            if (!updated) {
                return { success: false, error: "Message not found" };
            }

            // Queue score recalculation if the message has a decomposition
            if (updated.decomposition) {
                await outreachQueue.add("recalculate-scores", {
                    messageId: updated.id,
                    userId: ctx.user.id,
                });
            }

            return { success: true };
        }),

    // ── Get pending outcomes (messages sent >48h ago still pending) ──
    getPendingOutcomes: protectedProcedure
        .query(async ({ ctx }) => {
            const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
            const messages = await db.query.outreachMessage.findMany({
                where: and(
                    eq(outreachMessage.userId, ctx.user.id),
                    eq(outreachMessage.outcome, "pending"),
                    lt(outreachMessage.sentAt, twoDaysAgo),
                ),
                with: {
                    recipientProfile: true,
                },
                orderBy: desc(outreachMessage.sentAt),
                limit: 10,
            });
            return messages;
        }),

    // ── AI Advice ──
    getAdvice: protectedProcedure
        .input(z.object({
            recipientProfileId: z.string().optional(),
            recipientData: linkedInPersonSchema.optional(),
            currentDraft: z.string().optional(),
        }))
        .mutation(async ({ ctx, input }) => {
            // Get user's profile data
            const [userProfile, userEducation, userExperience, userSkills, userProjects] = await Promise.all([
                db.query.profile.findFirst({ where: eq(profile.userId, ctx.user.id) }),
                db.query.education.findMany({ where: eq(education.userId, ctx.user.id) }),
                db.query.experience.findMany({ where: eq(experience.userId, ctx.user.id) }),
                db.query.skill.findMany({ where: eq(skill.userId, ctx.user.id) }),
                db.query.project.findMany({ where: eq(project.userId, ctx.user.id) }),
            ]);

            // Get recipient data
            let recipientData = input.recipientData;
            if (input.recipientProfileId && !recipientData) {
                const recipient = await db.query.recipientProfile.findFirst({
                    where: eq(recipientProfile.id, input.recipientProfileId),
                });
                if (recipient?.scrapedData) {
                    recipientData = recipient.scrapedData as z.infer<typeof linkedInPersonSchema>;
                }
            }

            if (!recipientData) {
                return { success: false as const, error: "No recipient data provided" };
            }

            // Compute shared connections
            const sharedConnections = computeSharedConnections({
                userEducation: userEducation.map(e => ({ school: e.school, degree: e.degree, fieldOfStudy: e.fieldOfStudy })),
                userExperience: userExperience.map(e => ({ company: e.company, title: e.title })),
                userLocation: userProfile?.location,
                userSkills: userSkills.map(s => s.name),
                recipientEducation: recipientData.education,
                recipientExperience: recipientData.experience,
                recipientLocation: recipientData.location,
                recipientHeadline: recipientData.headline,
                recipientAbout: recipientData.about,
            });

            // Get component insights if available
            const insights = await db.query.componentScore.findMany({
                where: sql`${componentScore.totalMessages} >= 3`,
                orderBy: desc(componentScore.wilsonScore),
                limit: 5,
            });

            // Get similar successful messages (keyword-based for now)
            const successfulExamples = await getSuccessfulExamples(ctx.user.id, recipientData);

            // Build and execute prompt
            const prompt = buildAdvicePrompt({
                userProfile: {
                    name: ctx.user.name,
                    bio: userProfile?.bio,
                    location: userProfile?.location,
                    gpa: userProfile?.gpa,
                    education: userEducation.map(e => ({ school: e.school, degree: e.degree, fieldOfStudy: e.fieldOfStudy })),
                    experience: userExperience.map(e => ({ company: e.company, title: e.title, description: e.description })),
                    skills: userSkills.map(s => s.name),
                    projects: userProjects.map(p => ({ name: p.name, description: p.description, technologies: p.technologies })),
                },
                recipient: {
                    name: recipientData.name,
                    headline: recipientData.headline,
                    location: recipientData.location,
                    about: recipientData.about,
                    experience: recipientData.experience,
                    education: recipientData.education,
                },
                sharedConnections,
                currentDraft: input.currentDraft,
                componentInsights: insights.map(i => ({
                    componentType: i.componentType,
                    componentValue: i.componentValue,
                    successRate: i.positiveOutcomes / i.totalMessages,
                    totalMessages: i.totalMessages,
                })),
                successfulExamples,
            });

            const { object } = await generateObject({
                model: createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY }).chat("google/gemini-2.5-pro"),
                schema: outreachAdviceSchema,
                prompt,
            });

            return { success: true as const, advice: object };
        }),

    // ── Analytics Dashboard ──
    getAnalytics: protectedProcedure
        .query(async ({ ctx }) => {
            const messages = await db.query.outreachMessage.findMany({
                where: eq(outreachMessage.userId, ctx.user.id),
                orderBy: desc(outreachMessage.sentAt),
            });

            const totalSent = messages.length;
            const withOutcome = messages.filter(m => m.outcome !== "pending");
            const positiveOutcomes = messages.filter(m =>
                m.outcome === "response" || m.outcome === "meeting" || m.outcome === "referral"
            );
            const responseRate = withOutcome.length > 0
                ? positiveOutcomes.length / withOutcome.length
                : 0;

            // Outcome distribution
            const outcomeDistribution = {
                pending: messages.filter(m => m.outcome === "pending").length,
                no_response: messages.filter(m => m.outcome === "no_response").length,
                response: messages.filter(m => m.outcome === "response").length,
                meeting: messages.filter(m => m.outcome === "meeting").length,
                referral: messages.filter(m => m.outcome === "referral").length,
            };

            // Channel distribution
            const channelDistribution = {
                linkedin: messages.filter(m => m.channel === "linkedin").length,
                email: messages.filter(m => m.channel === "email").length,
                twitter: messages.filter(m => m.channel === "twitter").length,
                other: messages.filter(m => m.channel === "other").length,
            };

            // Messages by week (last 8 weeks)
            const eightWeeksAgo = new Date(Date.now() - 56 * 24 * 60 * 60 * 1000);
            const recentMessages = messages.filter(m => m.sentAt >= eightWeeksAgo);
            const weeklyTrend: { week: string; count: number; positiveCount: number }[] = [];
            for (let i = 7; i >= 0; i--) {
                const weekStart = new Date(Date.now() - (i + 1) * 7 * 24 * 60 * 60 * 1000);
                const weekEnd = new Date(Date.now() - i * 7 * 24 * 60 * 60 * 1000);
                const weekMessages = recentMessages.filter(m => m.sentAt >= weekStart && m.sentAt < weekEnd);
                const weekPositive = weekMessages.filter(m =>
                    m.outcome === "response" || m.outcome === "meeting" || m.outcome === "referral"
                );
                weeklyTrend.push({
                    week: weekStart.toISOString().slice(0, 10),
                    count: weekMessages.length,
                    positiveCount: weekPositive.length,
                });
            }

            // Top strategies from component scores
            const topStrategies = await db.query.componentScore.findMany({
                where: sql`${componentScore.totalMessages} >= 2`,
                orderBy: desc(componentScore.wilsonScore),
                limit: 5,
            });

            return {
                totalSent,
                responseRate,
                outcomeDistribution,
                channelDistribution,
                weeklyTrend,
                topStrategies: topStrategies.map(s => ({
                    type: s.componentType,
                    value: s.componentValue,
                    successRate: s.totalMessages > 0 ? s.positiveOutcomes / s.totalMessages : 0,
                    total: s.totalMessages,
                })),
                recentMessages: messages.slice(0, 10).map(m => ({
                    id: m.id,
                    rawText: m.rawText.slice(0, 100),
                    outcome: m.outcome,
                    channel: m.channel,
                    sentAt: m.sentAt,
                    effectivenessScore: m.effectivenessScore,
                })),
            };
        }),

    // ── Per-message analysis ──
    getMessageAnalysis: protectedProcedure
        .input(z.object({ messageId: z.string() }))
        .query(async ({ ctx, input }) => {
            const message = await db.query.outreachMessage.findFirst({
                where: and(
                    eq(outreachMessage.id, input.messageId),
                    eq(outreachMessage.userId, ctx.user.id),
                ),
                with: {
                    recipientProfile: true,
                },
            });

            if (!message) return null;

            return {
                id: message.id,
                rawText: message.rawText,
                decomposition: message.decomposition,
                strategyTags: message.strategyTags,
                outcome: message.outcome,
                channel: message.channel,
                effectivenessScore: message.effectivenessScore,
                sentAt: message.sentAt,
                recipient: {
                    name: message.recipientProfile.name,
                    headline: message.recipientProfile.headline,
                    location: message.recipientProfile.location,
                },
            };
        }),

    // ── Get similar successful messages (Phase 5: RAG-lite) ──
    getSimilarSuccessful: protectedProcedure
        .input(z.object({
            recipientProfileId: z.string().optional(),
            recipientData: linkedInPersonSchema.optional(),
            limit: z.number().default(3),
        }))
        .query(async ({ ctx, input }) => {
            // Get all successful messages from this user
            const successfulMessages = await db.query.outreachMessage.findMany({
                where: and(
                    eq(outreachMessage.userId, ctx.user.id),
                    inArray(outreachMessage.outcome, ["response", "meeting", "referral"]),
                ),
                with: {
                    recipientProfile: true,
                },
                orderBy: desc(outreachMessage.sentAt),
            });

            if (successfulMessages.length === 0) return [];

            // If we have recipient data, score by similarity
            let recipientData = input.recipientData;
            if (input.recipientProfileId && !recipientData) {
                const recipient = await db.query.recipientProfile.findFirst({
                    where: eq(recipientProfile.id, input.recipientProfileId),
                });
                if (recipient?.scrapedData) {
                    recipientData = recipient.scrapedData as z.infer<typeof linkedInPersonSchema>;
                }
            }

            if (!recipientData) {
                // Just return most recent successful messages
                return successfulMessages.slice(0, input.limit).map(m => ({
                    id: m.id,
                    rawText: m.rawText,
                    outcome: m.outcome,
                    recipientName: m.recipientProfile.name,
                    recipientHeadline: m.recipientProfile.headline,
                    sentAt: m.sentAt,
                }));
            }

            // Score similarity based on keywords
            const scored = successfulMessages.map(m => {
                let score = 0;
                const rp = m.recipientProfile;

                // Same company in headline
                if (recipientData!.headline && rp.headline) {
                    const words = recipientData!.headline.toLowerCase().split(/\s+/);
                    const rpWords = rp.headline.toLowerCase().split(/\s+/);
                    score += words.filter(w => rpWords.includes(w) && w.length > 3).length * 2;
                }

                // Shared company in scraped data
                const recipientCompanies = (recipientData!.experience ?? []).map(e => e.company.toLowerCase());
                const msgRecipientData = rp.scrapedData as { experience?: { company: string }[] } | null;
                const msgCompanies = (msgRecipientData?.experience ?? []).map((e: { company: string }) => e.company.toLowerCase());
                score += recipientCompanies.filter(c => msgCompanies.some(mc => mc.includes(c) || c.includes(mc))).length * 5;

                // Shared school
                const recipientSchools = (recipientData!.education ?? []).map(e => e.school.toLowerCase());
                const msgSchoolData = rp.scrapedData as { education?: { school: string }[] } | null;
                const msgSchools = (msgSchoolData?.education ?? []).map((e: { school: string }) => e.school.toLowerCase());
                score += recipientSchools.filter(s => msgSchools.some(ms => ms.includes(s) || s.includes(ms))).length * 5;

                return { message: m, score };
            });

            scored.sort((a, b) => b.score - a.score);

            return scored.slice(0, input.limit).map(s => ({
                id: s.message.id,
                rawText: s.message.rawText,
                outcome: s.message.outcome,
                recipientName: s.message.recipientProfile.name,
                recipientHeadline: s.message.recipientProfile.headline,
                sentAt: s.message.sentAt,
                similarityScore: s.score,
            }));
        }),

    // ── Effectiveness predictor ──
    predictEffectiveness: protectedProcedure
        .input(z.object({
            draft: z.string().min(1),
            recipientName: z.string(),
            recipientHeadline: z.string().optional().default(""),
        }))
        .mutation(async ({ input }) => {
            const prompt = buildEffectivenessPrompt({
                draft: input.draft,
                recipientName: input.recipientName,
                recipientHeadline: input.recipientHeadline,
            });

            const { object } = await generateObject({
                model: createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY }).chat("google/gemini-2.5-pro"),
                schema: effectivenessScoreSchema,
                prompt,
            });

            return object;
        }),

    // ── Get component recommendations ──
    getRecommendations: protectedProcedure
        .query(async () => {
            const scores = await db.query.componentScore.findMany({
                where: sql`${componentScore.totalMessages} >= 2`,
                orderBy: desc(componentScore.wilsonScore),
                limit: 10,
            });

            return scores.map(s => ({
                type: s.componentType,
                value: s.componentValue,
                successRate: s.totalMessages > 0 ? s.positiveOutcomes / s.totalMessages : 0,
                total: s.totalMessages,
                wilsonScore: s.wilsonScore,
            }));
        }),
});

// Helper: find successful messages to similar recipients (keyword matching)
async function getSuccessfulExamples(userId: string, recipientData: z.infer<typeof linkedInPersonSchema>) {
    const successfulMessages = await db.query.outreachMessage.findMany({
        where: and(
            eq(outreachMessage.userId, userId),
            inArray(outreachMessage.outcome, ["response", "meeting", "referral"]),
        ),
        with: { recipientProfile: true },
        orderBy: desc(outreachMessage.sentAt),
        limit: 20,
    });

    if (successfulMessages.length === 0) return [];

    // Score and return top 3
    const scored = successfulMessages.map(m => {
        let score = 0;
        const rp = m.recipientProfile;
        const rpData = rp.scrapedData as { experience?: { company: string }[]; education?: { school: string }[] } | null;

        // Check company overlap
        const targetCompanies = (recipientData.experience ?? []).map(e => e.company.toLowerCase());
        const msgCompanies = (rpData?.experience ?? []).map(e => e.company.toLowerCase());
        score += targetCompanies.filter(c => msgCompanies.some(mc => mc.includes(c) || c.includes(mc))).length * 3;

        // Check school overlap
        const targetSchools = (recipientData.education ?? []).map(e => e.school.toLowerCase());
        const msgSchools = (rpData?.education ?? []).map(e => e.school.toLowerCase());
        score += targetSchools.filter(s => msgSchools.some(ms => ms.includes(s) || s.includes(ms))).length * 3;

        return { message: m, score };
    });

    scored.sort((a, b) => b.score - a.score);

    return scored
        .filter(s => s.score > 0)
        .slice(0, 3)
        .map(s => ({
            rawText: s.message.rawText,
            recipientHeadline: s.message.recipientProfile.headline ?? "",
            outcome: s.message.outcome,
        }));
}
