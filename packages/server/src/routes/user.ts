import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { protectedProcedure, router } from "../trpc.js";
import { db } from "../db/index.js";
import { profile, education, experience, project } from "../db/schema.js";

export const userRouter = router({
    getProfile: protectedProcedure.query(async ({ ctx }) => {
        const userId = ctx.user.id;

        const [profileData, educationData, experienceData, projectData] =
            await Promise.all([
                db.query.profile.findFirst({
                    where: eq(profile.userId, userId),
                }),
                db.query.education.findMany({
                    where: eq(education.userId, userId),
                    orderBy: (edu, { desc }) => [desc(edu.createdAt)],
                }),
                db.query.experience.findMany({
                    where: eq(experience.userId, userId),
                    orderBy: (exp, { desc }) => [desc(exp.createdAt)],
                }),
                db.query.project.findMany({
                    where: eq(project.userId, userId),
                    orderBy: (proj, { desc }) => [desc(proj.createdAt)],
                }),
            ]);

        return {
            profile: profileData ?? null,
            education: educationData,
            experience: experienceData,
            projects: projectData,
        };
    }),

    updateProfile: protectedProcedure
        .input(
            z.object({
                bio: z.string().optional(),
                linkedinUrl: z.string().optional(),
                githubUrl: z.string().optional(),
                portfolioUrl: z.string().optional(),
                gpa: z.string().optional(),
                location: z.string().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(profile)
                .values({ userId: ctx.user.id, ...input })
                .onConflictDoUpdate({
                    target: profile.userId,
                    set: { ...input, updatedAt: new Date() },
                })
                .returning();
            return result;
        }),

    addEducation: protectedProcedure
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

    updateEducation: protectedProcedure
        .input(
            z.object({
                id: z.string(),
                school: z.string().min(1),
                degree: z.string().optional(),
                fieldOfStudy: z.string().optional(),
                startYear: z.string().optional(),
                endYear: z.string().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const { id, ...data } = input;
            const [updated] = await db
                .update(education)
                .set(data)
                .where(
                    and(
                        eq(education.id, id),
                        eq(education.userId, ctx.user.id),
                    ),
                )
                .returning();
            return updated;
        }),

    deleteEducation: protectedProcedure
        .input(z.object({ id: z.string() }))
        .mutation(async ({ ctx, input }) => {
            await db
                .delete(education)
                .where(
                    and(
                        eq(education.id, input.id),
                        eq(education.userId, ctx.user.id),
                    ),
                );
            return { success: true };
        }),

    addExperience: protectedProcedure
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

    updateExperience: protectedProcedure
        .input(
            z.object({
                id: z.string(),
                company: z.string().min(1),
                title: z.string().min(1),
                description: z.string().optional(),
                startDate: z.string().optional(),
                endDate: z.string().optional(),
                isCurrent: z.boolean().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const { id, ...data } = input;
            const [updated] = await db
                .update(experience)
                .set(data)
                .where(
                    and(
                        eq(experience.id, id),
                        eq(experience.userId, ctx.user.id),
                    ),
                )
                .returning();
            return updated;
        }),

    deleteExperience: protectedProcedure
        .input(z.object({ id: z.string() }))
        .mutation(async ({ ctx, input }) => {
            await db
                .delete(experience)
                .where(
                    and(
                        eq(experience.id, input.id),
                        eq(experience.userId, ctx.user.id),
                    ),
                );
            return { success: true };
        }),

    addProject: protectedProcedure
        .input(
            z.object({
                name: z.string().min(1),
                description: z.string().optional(),
                url: z.string().optional(),
                technologies: z.string().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const [result] = await db
                .insert(project)
                .values({ userId: ctx.user.id, ...input })
                .returning();
            return result;
        }),

    updateProject: protectedProcedure
        .input(
            z.object({
                id: z.string(),
                name: z.string().min(1),
                description: z.string().optional(),
                url: z.string().optional(),
                technologies: z.string().optional(),
            }),
        )
        .mutation(async ({ ctx, input }) => {
            const { id, ...data } = input;
            const [updated] = await db
                .update(project)
                .set(data)
                .where(
                    and(
                        eq(project.id, id),
                        eq(project.userId, ctx.user.id),
                    ),
                )
                .returning();
            return updated;
        }),

    deleteProject: protectedProcedure
        .input(z.object({ id: z.string() }))
        .mutation(async ({ ctx, input }) => {
            await db
                .delete(project)
                .where(
                    and(
                        eq(project.id, input.id),
                        eq(project.userId, ctx.user.id),
                    ),
                );
            return { success: true };
        }),
});
