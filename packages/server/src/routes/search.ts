import { z } from "zod";
import { publicProcedure, router } from "../trpc.js";
import { searchQueue } from "../queue/search-queue.js";
import type { LinkedInPerson, SearchProgress } from "../queue/search-queue.js";

export const searchRouter = router({
    startSearch: publicProcedure
        .input(z.object({ school: z.string().min(1), company: z.string().min(1) }))
        .mutation(async ({ input }) => {
            const job = await searchQueue.add("search", input);
            return { jobId: job.id! };
        }),

    getResult: publicProcedure
        .input(z.object({ jobId: z.string() }))
        .query(async ({ input }): Promise<
            | { status: "not_found" }
            | { status: "pending" }
            | { status: "loading"; progress: { loaded: number; total: number }; people: LinkedInPerson[] }
            | { status: "completed"; results: LinkedInPerson[] }
            | { status: "failed"; error: string }
        > => {
            const job = await searchQueue.getJob(input.jobId);
            if (!job) return { status: "not_found" };

            const state = await job.getState();

            if (state === "completed") {
                return { status: "completed", results: (job.returnvalue ?? []) as LinkedInPerson[] };
            }
            if (state === "failed") {
                return { status: "failed", error: job.failedReason || "Unknown error" };
            }

            const progress = job.progress as SearchProgress | number | undefined;
            if (progress && typeof progress === "object" && "loaded" in progress) {
                return {
                    status: "loading",
                    progress: { loaded: progress.loaded, total: progress.total },
                    people: progress.people,
                };
            }

            return { status: "pending" };
        }),
});
