import { Queue, Worker } from "bullmq";
import type { Job } from "bullmq";
import { eq, and } from "drizzle-orm";
import { generateObject } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createRedisConnection } from "./connection.js";
import { db } from "../db/index.js";
import { outreachMessage, componentScore, experience } from "../db/schema.js";
import { messageDecompositionSchema } from "../ai/schemas.js";
import { buildDecompositionPrompt } from "../ai/prompts.js";
import { wilsonScore } from "../ai/utils.js";

interface DecomposeJobData {
    messageId: string;
    userId: string;
}

interface RecalculateJobData {
    messageId: string;
    userId: string;
}

type OutreachJobData = DecomposeJobData | RecalculateJobData;

export const outreachQueue = new Queue<OutreachJobData>("outreach-processing", {
    connection: createRedisConnection(),
    defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: { age: 3600 },
        removeOnFail: { age: 7200 },
    },
});

const outreachWorker = new Worker<OutreachJobData>(
    "outreach-processing",
    async (job: Job<OutreachJobData>) => {
        if (job.name === "decompose-message") {
            await handleDecompose(job.data as DecomposeJobData);
        } else if (job.name === "recalculate-scores") {
            await handleRecalculateScores(job.data as RecalculateJobData);
        }
    },
    {
        connection: createRedisConnection(),
        concurrency: 2,
    },
);

async function handleDecompose(data: DecomposeJobData) {
    console.log(`[OutreachWorker] Decomposing message ${data.messageId}`);

    const message = await db.query.outreachMessage.findFirst({
        where: eq(outreachMessage.id, data.messageId),
        with: { recipientProfile: true },
    });

    if (!message) {
        console.error(`[OutreachWorker] Message ${data.messageId} not found`);
        return;
    }

    // Get user's headline from their experience
    const userExperience = await db.query.experience.findMany({
        where: eq(experience.userId, data.userId),
        limit: 1,
    });

    const userName = data.userId;
    const userHeadline = userExperience.length > 0
        ? `${userExperience[0].title} at ${userExperience[0].company}`
        : "Student";

    const prompt = buildDecompositionPrompt({
        rawText: message.rawText,
        userName: userName,
        userHeadline: userHeadline,
        recipientName: message.recipientProfile.name,
        recipientHeadline: message.recipientProfile.headline ?? "",
    });

    try {
        const { object } = await generateObject({
            model: createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY }).chat("google/gemini-2.5-pro"),
            schema: messageDecompositionSchema,
            prompt,
        });

        // Store decomposition and strategy tags
        await db.update(outreachMessage)
            .set({
                decomposition: object,
                strategyTags: object.strategyTags,
            })
            .where(eq(outreachMessage.id, data.messageId));

        console.log(`[OutreachWorker] Decomposition complete for ${data.messageId}: ${object.strategyTags.join(", ")}`);
    } catch (err) {
        console.error(`[OutreachWorker] Decomposition failed for ${data.messageId}:`, err);
        throw err;
    }
}

async function handleRecalculateScores(data: RecalculateJobData) {
    console.log(`[OutreachWorker] Recalculating scores for message ${data.messageId}`);

    const message = await db.query.outreachMessage.findFirst({
        where: eq(outreachMessage.id, data.messageId),
    });

    if (!message?.decomposition) {
        console.log(`[OutreachWorker] No decomposition for ${data.messageId}, skipping`);
        return;
    }

    const decomp = message.decomposition as {
        openingHook?: { type?: string };
        personalization?: { depth?: string };
        valueProposition?: { type?: string };
        ask?: { type?: string; specificity?: string };
        metadata?: { tone?: string };
        strategyTags?: string[];
    };

    const isPositive = message.outcome === "response" || message.outcome === "meeting" || message.outcome === "referral";

    // Components to score
    const components: { type: string; value: string }[] = [];

    if (decomp.openingHook?.type) {
        components.push({ type: "opening_hook", value: decomp.openingHook.type });
    }
    if (decomp.personalization?.depth) {
        components.push({ type: "personalization_depth", value: decomp.personalization.depth });
    }
    if (decomp.valueProposition?.type) {
        components.push({ type: "value_proposition", value: decomp.valueProposition.type });
    }
    if (decomp.ask?.type) {
        components.push({ type: "ask_type", value: decomp.ask.type });
    }
    if (decomp.ask?.specificity) {
        components.push({ type: "ask_specificity", value: decomp.ask.specificity });
    }
    if (decomp.metadata?.tone) {
        components.push({ type: "tone", value: decomp.metadata.tone });
    }
    if (decomp.strategyTags) {
        for (const tag of decomp.strategyTags) {
            components.push({ type: "strategy", value: tag });
        }
    }

    // Upsert component scores
    for (const comp of components) {
        const existing = await db.query.componentScore.findFirst({
            where: and(
                eq(componentScore.componentType, comp.type),
                eq(componentScore.componentValue, comp.value),
            ),
        });

        if (existing) {
            const newTotal = existing.totalMessages + 1;
            const newPositive = existing.positiveOutcomes + (isPositive ? 1 : 0);
            const newWilson = wilsonScore(newPositive, newTotal);

            await db.update(componentScore)
                .set({
                    totalMessages: newTotal,
                    positiveOutcomes: newPositive,
                    wilsonScore: newWilson,
                    updatedAt: new Date(),
                })
                .where(eq(componentScore.id, existing.id));
        } else {
            const newPositive = isPositive ? 1 : 0;
            await db.insert(componentScore).values({
                componentType: comp.type,
                componentValue: comp.value,
                totalMessages: 1,
                positiveOutcomes: newPositive,
                wilsonScore: wilsonScore(newPositive, 1),
            });
        }
    }

    console.log(`[OutreachWorker] Scores updated for ${components.length} components (positive: ${isPositive})`);
}

outreachWorker.on("completed", (job) => {
    console.log(`[OutreachWorker] Job ${job.name}:${job.id} completed`);
});

outreachWorker.on("failed", (job, err) => {
    console.error(`[OutreachWorker] Job ${job?.name}:${job?.id} failed:`, err.message);
});

outreachWorker.on("error", (err) => {
    console.error("[OutreachWorker] Error:", err.message);
});
