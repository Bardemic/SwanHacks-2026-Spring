import { z } from "zod";
import { publicProcedure, router } from "../trpc.js";
import { searchQueue } from "../queue/search-queue.js";
import type { LinkedInPerson } from "../queue/search-queue.js";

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
            | { status: "completed"; result: LinkedInPerson | null }
            | { status: "failed"; error: string }
        > => {
            const job = await searchQueue.getJob(input.jobId);
            if (!job) return { status: "not_found" };

            const state = await job.getState();

            if (state === "completed") return { status: "completed", result: job.returnvalue };
            if (state === "failed") return { status: "failed", error: job.failedReason || "Unknown error" };

            return { status: "pending" };
        }),
});
