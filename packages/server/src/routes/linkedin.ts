import { z } from "zod";
import { eq } from "drizzle-orm";
import { generateObject } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { protectedProcedure, router } from "../trpc.js";
import { db } from "../db/index.js";
import {
    linkedinImport,
    profile,
    education,
    experience,
    project,
    skill,
} from "../db/schema.js";
import { scrapeProfileByUrl } from "../scraper/linkedin.js";
import type { LinkedInPerson } from "../scraper/linkedin.js";

const linkedinAnalysisSchema = z.object({
    suggestions: z.object({
        about: z
            .string()
            .optional()
            .describe(
                "A suggested bio for the user's Lorem profile, based on their LinkedIn about section. Keep their voice and tone.",
            ),
        education: z.array(
            z.object({
                school: z.string(),
                degree: z.string().optional(),
                fieldOfStudy: z.string().optional(),
                startYear: z.string().optional(),
                endYear: z.string().optional(),
            }),
        ),
        experience: z.array(
            z.object({
                company: z.string(),
                title: z.string(),
                description: z.string().optional(),
                startDate: z.string().optional(),
                endDate: z.string().optional(),
                isCurrent: z.boolean().optional(),
            }),
        ),
        skills: z.array(z.string()),
    }),
    recommendations: z.array(
        z.object({
            category: z.enum([
                "about",
                "headline",
                "experience",
                "education",
                "general",
            ]),
            title: z.string(),
            description: z.string(),
            priority: z.enum(["high", "medium", "low"]),
        }),
    ),
});

export type LinkedInAnalysis = z.infer<typeof linkedinAnalysisSchema>;

export const linkedinRouter = router({
    importProfile: protectedProcedure
        .input(z.object({ linkedinUrl: z.string().url() }))
        .mutation(async ({ ctx, input }) => {
            const url = input.linkedinUrl.split("?")[0].replace(/\/$/, "");

            if (!url.includes("linkedin.com/in/")) {
                return {
                    success: false as const,
                    error: "Invalid LinkedIn profile URL. It should look like https://linkedin.com/in/username",
                };
            }

            let scrapedData: LinkedInPerson;
            try {
                scrapedData = await scrapeProfileByUrl(url);
            } catch (err) {
                return {
                    success: false as const,
                    error: (err as Error).message,
                };
            }

            if (!scrapedData.name && !scrapedData.about && scrapedData.experience.length === 0) {
                return {
                    success: false as const,
                    error: "Could not extract data from this LinkedIn profile. It may be private.",
                };
            }

            await db
                .insert(linkedinImport)
                .values({
                    userId: ctx.user.id,
                    linkedinUrl: url,
                    scrapedData,
                    analysis: null,
                })
                .onConflictDoUpdate({
                    target: linkedinImport.userId,
                    set: {
                        linkedinUrl: url,
                        scrapedData,
                        analysis: null,
                        importedAt: new Date(),
                    },
                });

            return { success: true as const };
        }),

    analyze: protectedProcedure.mutation(async ({ ctx }) => {
        const existing = await db.query.linkedinImport.findFirst({
            where: eq(linkedinImport.userId, ctx.user.id),
        });

        if (!existing?.scrapedData) {
            return {
                success: false as const,
                error: "No LinkedIn data found. Import your profile first.",
            };
        }

        const scraped = existing.scrapedData as LinkedInPerson;

        const [profileData, existingEducation, existingExperience] =
            await Promise.all([
                db.query.profile.findFirst({
                    where: eq(profile.userId, ctx.user.id),
                }),
                db.query.education.findMany({
                    where: eq(education.userId, ctx.user.id),
                }),
                db.query.experience.findMany({
                    where: eq(experience.userId, ctx.user.id),
                }),
            ]);

        const existingContext = `
EXISTING PROFILE DATA (already in the user's Lorem account):
${profileData?.bio ? `Bio: ${profileData.bio}` : "Bio: (empty)"}
${profileData?.location ? `Location: ${profileData.location}` : ""}
Education already saved: ${existingEducation.map((e) => `${e.school}${e.degree ? ` - ${e.degree}` : ""}`).join("; ") || "(none)"}
Experience already saved: ${existingExperience.map((e) => `${e.title} at ${e.company}`).join("; ") || "(none)"}
`.trim();

        const linkedinContext = `
LINKEDIN PROFILE DATA (just scraped):
Name: ${scraped.name}
Headline: ${scraped.headline}
Location: ${scraped.location}
About: ${scraped.about || "(empty)"}
Experience: ${scraped.experience.map((e) => `${e.title} at ${e.company} (${e.duration})${e.description ? ` — ${e.description}` : ""}`).join("\n") || "(none)"}
Education: ${scraped.education.map((e) => `${e.school}${e.degree ? ` - ${e.degree}` : ""} (${e.duration})${e.description ? ` — ${e.description}` : ""}`).join("\n") || "(none)"}
Languages: ${scraped.languages.join(", ") || "(none)"}
`.trim();

        const { object } = await generateObject({
            model: createOpenRouter({
                apiKey: process.env.OPENROUTER_API_KEY,
            }).chat("google/gemini-2.5-pro"),
            schema: linkedinAnalysisSchema,
            prompt: `You are analyzing a user's LinkedIn profile to help them in two ways:

1. PROFILE ENRICHMENT: Suggest items from their LinkedIn that are NOT already in their Lorem profile. Only suggest items that are genuinely new — do NOT re-suggest education or experience entries that already exist in their profile. For education, parse the duration string into startYear/endYear (e.g. "2022 - 2026" → startYear: "2022", endYear: "2026"). For experience, parse duration into startDate/endDate (e.g. "Jun 2024 - Present" → startDate: "Jun 2024", endDate: "Present", isCurrent: true). Extract skills from their headline, about, and experience descriptions. If their LinkedIn has an about section and the user's Lorem bio is empty, suggest it as the about field.

2. LINKEDIN RECOMMENDATIONS: Give specific, actionable recommendations for improving their LinkedIn profile. Focus on what would make their profile more effective for cold outreach. Consider:
- Is the about section compelling? Does it tell a story? Is it too generic?
- Is the headline descriptive or just a job title?
- Do experience entries have descriptions? Are they detailed enough?
- Are there missing elements that would strengthen the profile?
- Would the profile make a good impression on someone receiving a cold message from this person?

Be direct and specific in recommendations. Don't be generic — reference their actual content. If something is good, don't recommend changing it.

${existingContext}

${linkedinContext}`,
        });

        await db
            .update(linkedinImport)
            .set({ analysis: object })
            .where(eq(linkedinImport.userId, ctx.user.id));

        return { success: true as const, data: object };
    }),

    getImport: protectedProcedure.query(async ({ ctx }) => {
        const existing = await db.query.linkedinImport.findFirst({
            where: eq(linkedinImport.userId, ctx.user.id),
        });
        if (!existing) return null;

        return {
            linkedinUrl: existing.linkedinUrl,
            importedAt: existing.importedAt,
            hasScrapedData: !!existing.scrapedData,
            scrapedData: existing.scrapedData as LinkedInPerson | null,
            analysis: existing.analysis as LinkedInAnalysis | null,
        };
    }),

    approveAbout: protectedProcedure
        .input(z.object({ bio: z.string().min(1) }))
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(profile)
                .values({ userId: ctx.user.id, bio: input.bio })
                .onConflictDoUpdate({
                    target: profile.userId,
                    set: { bio: input.bio, updatedAt: new Date() },
                })
                .returning();
            return result;
        }),

    approveEducation: protectedProcedure
        .input(
            z.object({
                school: z.string().min(1),
                degree: z.string().optional(),
                fieldOfStudy: z.string().optional(),
                startYear: z.string().optional(),
                endYear: z.string().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(education)
                .values({ userId: ctx.user.id, ...input })
                .returning();
            return result;
        }),

    approveExperience: protectedProcedure
        .input(
            z.object({
                company: z.string().min(1),
                title: z.string().min(1),
                description: z.string().optional(),
                startDate: z.string().optional(),
                endDate: z.string().optional(),
                isCurrent: z.boolean().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(experience)
                .values({ userId: ctx.user.id, ...input })
                .returning();
            return result;
        }),

    approveSkill: protectedProcedure
        .input(z.object({ name: z.string().min(1) }))
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(skill)
                .values({ userId: ctx.user.id, name: input.name })
                .returning();
            return result;
        }),

    approveAllSkills: protectedProcedure
        .input(z.object({ names: z.array(z.string().min(1)) }))
        .mutation(async ({ ctx, input }) => {
            if (input.names.length === 0) return [];
            const results = await db
                .insert(skill)
                .values(
                    input.names.map((name) => ({ userId: ctx.user.id, name })),
                )
                .returning();
            return results;
        }),

    approveProject: protectedProcedure
        .input(
            z.object({
                name: z.string().min(1),
                description: z.string().optional(),
                technologies: z.string().optional(),
                url: z.string().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(project)
                .values({ userId: ctx.user.id, ...input })
                .returning();
            return result;
        }),
});
