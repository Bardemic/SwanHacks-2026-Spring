import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import { publicProcedure, protectedProcedure, router } from "../trpc.js";
import { searchQueue } from "../queue/search-queue.js";
import { db } from "../db/index.js";
import { searchCache, searchHistory } from "../db/schema.js";
import type { LinkedInPerson, SearchProgress } from "../queue/search-queue.js";
import type { SearchJobData } from "../queue/search-queue.js";

interface SearchQuery {
    school: string;
    company: string;
    keywords?: string;
}

function buildCacheKey(school: string, company: string, keywords?: string): string {
    return `${school.toLowerCase().trim()}:${company.toLowerCase().trim()}:${(keywords || "").toLowerCase().trim()}`;
}

export const searchRouter = router({
    startSearch: protectedProcedure
        .input(z.object({ school: z.string().min(1), company: z.string().min(1), keywords: z.string().optional() }))
        .mutation(async ({ input, ctx }) => {
            const key = buildCacheKey(input.school, input.company, input.keywords);

            const cached = await db
                .select()
                .from(searchCache)
                .where(eq(searchCache.cacheKey, key))
                .limit(1);

            let jobId: string;
            let cacheId: string | null = null;

            if (cached.length > 0 && cached[0].expiresAt > new Date()) {
                jobId = `cache:${cached[0].id}`;
                cacheId = cached[0].id;
            } else {
                const job = await searchQueue.add("search", input);
                jobId = job.id!;
            }

            await db
                .insert(searchHistory)
                .values({
                    userId: ctx.user.id,
                    school: input.school.trim(),
                    company: input.company.trim(),
                    keywords: (input.keywords || "").trim(),
                    searchCacheId: cacheId,
                })
                .catch((err) => console.log(`[Search] History write failed: ${(err as Error).message.substring(0, 80)}`));

            return { jobId };
        }),

    getResult: publicProcedure
        .input(z.object({ jobId: z.string() }))
        .query(async ({ input }): Promise<
            | { status: "not_found" }
            | { status: "pending"; query: SearchQuery }
            | { status: "loading"; query: SearchQuery; progress: { loaded: number; total: number }; people: LinkedInPerson[] }
            | { status: "completed"; query: SearchQuery; results: LinkedInPerson[] }
            | { status: "failed"; query: SearchQuery; error: string }
        > => {
            if (input.jobId.startsWith("cache:")) {
                const cacheId = input.jobId.slice(6);
                const rows = await db
                    .select()
                    .from(searchCache)
                    .where(eq(searchCache.id, cacheId))
                    .limit(1);

                if (!rows.length) return { status: "not_found" };
                const row = rows[0];
                return {
                    status: "completed",
                    query: { school: row.school, company: row.company, keywords: row.keywords || undefined },
                    results: row.results as LinkedInPerson[],
                };
            }

            const job = await searchQueue.getJob(input.jobId);
            if (!job) return { status: "not_found" };

            const jobData = job.data as SearchJobData;
            const query: SearchQuery = {
                school: jobData.school,
                company: jobData.company,
                keywords: jobData.keywords,
            };

            const state = await job.getState();

            if (state === "completed") {
                let results = (job.returnvalue ?? []) as LinkedInPerson[];

                if (results.length === 0) {
                    const key = buildCacheKey(query.school, query.company, query.keywords);
                    const fallback = await db
                        .select()
                        .from(searchCache)
                        .where(eq(searchCache.cacheKey, key))
                        .limit(1);
                    if (fallback.length > 0) {
                        results = fallback[0].results as LinkedInPerson[];
                    }
                }

                return { status: "completed", query, results };
            }
            if (state === "failed") {
                return { status: "failed", query, error: job.failedReason || "Unknown error" };
            }

            const progress = job.progress as SearchProgress | number | undefined;
            if (progress && typeof progress === "object" && "loaded" in progress) {
                return {
                    status: "loading",
                    query,
                    progress: { loaded: progress.loaded, total: progress.total },
                    people: progress.people,
                };
            }

            return { status: "pending", query };
        }),

    getRecentSearches: protectedProcedure
        .query(async ({ ctx }) => {
            const history = await db
                .select({
                    id: searchHistory.id,
                    school: searchHistory.school,
                    company: searchHistory.company,
                    keywords: searchHistory.keywords,
                    searchCacheId: searchHistory.searchCacheId,
                    createdAt: searchHistory.createdAt,
                })
                .from(searchHistory)
                .where(eq(searchHistory.userId, ctx.user.id))
                .orderBy(desc(searchHistory.createdAt))
                .limit(10);

            const results: Array<{
                id: string;
                school: string;
                company: string;
                keywords: string;
                createdAt: Date;
                people: LinkedInPerson[];
            }> = [];

            for (const row of history) {
                let people: LinkedInPerson[] = [];

                if (row.searchCacheId) {
                    const cache = await db
                        .select()
                        .from(searchCache)
                        .where(eq(searchCache.id, row.searchCacheId))
                        .limit(1);

                    if (cache.length > 0) {
                        people = cache[0].results as LinkedInPerson[];
                    }
                } else {
                    const key = buildCacheKey(row.school, row.company, row.keywords);
                    const cache = await db
                        .select()
                        .from(searchCache)
                        .where(eq(searchCache.cacheKey, key))
                        .limit(1);

                    if (cache.length > 0) {
                        people = cache[0].results as LinkedInPerson[];
                    }
                }

                results.push({
                    id: row.id,
                    school: row.school,
                    company: row.company,
                    keywords: row.keywords,
                    createdAt: row.createdAt,
                    people,
                });
            }

            return results;
        }),
});
