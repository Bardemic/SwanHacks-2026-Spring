import { z } from "zod";
import { eq } from "drizzle-orm";
import { generateObject } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { PDFParse } from "pdf-parse";
import { protectedProcedure, router } from "../trpc.js";
import { db } from "../db/index.js";
import { resume, education, experience, skill, project } from "../db/schema.js";
import { uploadResume } from "../storage/r2.js";

const parsedResumeSchema = z.object({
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
    projects: z.array(
        z.object({
            name: z.string(),
            description: z.string().optional(),
            technologies: z.string().optional(),
            url: z.string().optional(),
        }),
    ),
    skills: z.array(z.string()),
});

export type ParsedResume = z.infer<typeof parsedResumeSchema>;

export const resumeRouter = router({
    upload: protectedProcedure
        .input(
            z.object({
                fileBase64: z.string(),
                fileName: z.string(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const buffer = Buffer.from(input.fileBase64, "base64");

            const parser = new PDFParse({ data: new Uint8Array(buffer) });
            const textResult = await parser.getText();
            const extractedText = textResult.text;
            await parser.destroy();

            if (!extractedText || extractedText.trim().length < 20) {
                return { success: false as const, error: "Could not extract text from PDF" };
            }

            const r2Result = await uploadResume(ctx.user.id, buffer, input.fileName);
            const r2Key = r2Result?.key ?? `local/${ctx.user.id}/${Date.now()}.pdf`;

            await db
                .insert(resume)
                .values({
                    userId: ctx.user.id,
                    fileName: input.fileName,
                    r2Key,
                    fileBase64: input.fileBase64,
                    extractedText,
                    parsedData: null,
                })
                .onConflictDoUpdate({
                    target: resume.userId,
                    set: {
                        fileName: input.fileName,
                        r2Key,
                        fileBase64: input.fileBase64,
                        extractedText,
                        parsedData: null,
                        uploadedAt: new Date(),
                    },
                });

            return { success: true as const, extractedText };
        }),

    parse: protectedProcedure.mutation(async ({ ctx }) => {
        const existing = await db.query.resume.findFirst({
            where: eq(resume.userId, ctx.user.id),
        });

        if (!existing?.extractedText) {
            return { success: false as const, error: "No resume text found. Upload a resume first." };
        }

        const { object } = await generateObject({
            model: createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY }).chat("google/gemini-2.5-pro"),
            schema: parsedResumeSchema,
            prompt: `Extract structured data from this resume. Use the person's exact words — do not rephrase, summarize, or embellish anything. Only extract what is explicitly stated.

For education: extract school name, degree type, field of study, and start/end years.
For experience: extract company name, job title, description (use their exact bullet points joined with newlines), start/end dates as written, and whether it's their current role.
For projects: extract project name, description (use their exact words), technologies used (as a comma-separated string), and URL if listed.
For skills: extract individual skill names as a flat list.

Resume text:
${existing.extractedText}`,
        });

        await db
            .update(resume)
            .set({ parsedData: object })
            .where(eq(resume.userId, ctx.user.id));

        return { success: true as const, data: object };
    }),

    getResume: protectedProcedure.query(async ({ ctx }) => {
        const existing = await db.query.resume.findFirst({
            where: eq(resume.userId, ctx.user.id),
        });
        if (!existing) return null;

        return {
            fileName: existing.fileName,
            uploadedAt: existing.uploadedAt,
            hasText: !!existing.extractedText,
            hasFile: !!existing.fileBase64,
            parsedData: existing.parsedData as ParsedResume | null,
        };
    }),

    getResumeFile: protectedProcedure.query(async ({ ctx }) => {
        const existing = await db.query.resume.findFirst({
            where: eq(resume.userId, ctx.user.id),
            columns: { fileBase64: true },
        });
        return existing?.fileBase64 ?? null;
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
                .values(input.names.map((name) => ({ userId: ctx.user.id, name })))
                .returning();
            return results;
        }),

    getApproved: protectedProcedure.query(async ({ ctx }) => {
        const [educationData, experienceData, projectData, skillData] = await Promise.all([
            db.query.education.findMany({
                where: eq(education.userId, ctx.user.id),
            }),
            db.query.experience.findMany({
                where: eq(experience.userId, ctx.user.id),
            }),
            db.query.project.findMany({
                where: eq(project.userId, ctx.user.id),
            }),
            db.query.skill.findMany({
                where: eq(skill.userId, ctx.user.id),
            }),
        ]);

        return {
            education: educationData,
            experience: experienceData,
            projects: projectData,
            skills: skillData,
        };
    }),
});
