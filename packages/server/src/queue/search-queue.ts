import { Queue, Worker } from "bullmq";
import type { Job } from "bullmq";
import { createRedisConnection } from "./connection.js";
import { searchLinkedIn, getSearchCache } from "../scraper/linkedin.js";
import type { LinkedInPerson, SearchProgress } from "../scraper/linkedin.js";

export { getSearchCache };

export interface SearchJobData {
    school: string;
    company: string;
    keywords?: string;
}

export type { LinkedInPerson, SearchProgress };

export const searchQueue = new Queue<SearchJobData, LinkedInPerson[]>("linkedin-search", {
    connection: createRedisConnection(),
    defaultJobOptions: {
        attempts: 2,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: { age: 3600 },
        removeOnFail: { age: 3600 },
    },
});

export const searchWorker = new Worker<SearchJobData, LinkedInPerson[]>(
    "linkedin-search",
    async (job: Job<SearchJobData>) => {
        const { school, company, keywords } = job.data;
        console.log(`[Worker] Processing job ${job.id}: school="${school}", company="${company}", keywords="${keywords || ""}"`);
        return await searchLinkedIn(school, company, async (progress) => {
            await job.updateProgress(progress);
        }, keywords);
    },
    {
        connection: createRedisConnection(),
        concurrency: 1,
    },
);

searchWorker.on("completed", (job) => {
    console.log(`[Worker] Job ${job.id} completed: ${job.returnvalue?.length ?? 0} profiles`);
});

searchWorker.on("failed", (job, err) => {
    console.error(`[Worker] Job ${job?.id} failed:`, err.message);
});

searchWorker.on("error", (err) => {
    console.error("[Worker] Error:", err.message);
});
