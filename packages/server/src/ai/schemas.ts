import { z } from "zod";

// ── Message Decomposition Schema ──
// Used to break a sent message into its structural components for analysis

export const messageDecompositionSchema = z.object({
    openingHook: z.object({
        text: z.string(),
        type: z.enum(["question", "compliment", "shared_connection", "mutual_interest", "direct", "other"]),
    }),
    personalization: z.object({
        text: z.string(),
        depth: z.enum(["none", "surface", "moderate", "deep"]),
        references: z.array(z.string()),
    }),
    valueProposition: z.object({
        text: z.string(),
        type: z.enum(["skill_offer", "mutual_benefit", "information_sharing", "collaboration", "none"]),
    }),
    socialProof: z.object({
        text: z.string(),
        elements: z.array(z.string()),
    }).optional(),
    ask: z.object({
        text: z.string(),
        type: z.enum(["coffee_chat", "informational_interview", "referral", "advice", "collaboration", "vague", "none"]),
        specificity: z.enum(["vague", "moderate", "specific"]),
    }),
    metadata: z.object({
        tone: z.enum(["formal", "casual", "enthusiastic", "professional", "humble"]),
        wordCount: z.number(),
        sentenceCount: z.number(),
        personalizationScore: z.number().min(0).max(10),
        overallQuality: z.number().min(0).max(10),
    }),
    strategyTags: z.array(z.string()),
});

export type MessageDecomposition = z.infer<typeof messageDecompositionSchema>;

// ── AI Advice Schema ──
// Returned when user requests tips while composing a message

export const outreachAdviceSchema = z.object({
    talkingPoints: z.array(z.object({
        point: z.string(),
        reason: z.string(),
        priority: z.enum(["high", "medium", "low"]),
    })),
    suggestedStrategy: z.object({
        approach: z.string(),
        reasoning: z.string(),
    }),
    toneSuggestion: z.object({
        recommended: z.enum(["formal", "casual", "enthusiastic", "professional"]),
        reasoning: z.string(),
    }),
    lengthSuggestion: z.object({
        recommended: z.string(),
        reasoning: z.string(),
    }),
    warnings: z.array(z.string()),
    exampleOpeners: z.array(z.string()),
});

export type OutreachAdvice = z.infer<typeof outreachAdviceSchema>;

// ── Effectiveness Score Schema ──
// Real-time score prediction as user types

export const effectivenessScoreSchema = z.object({
    score: z.number().min(0).max(100),
    factors: z.array(z.object({
        factor: z.string(),
        impact: z.enum(["positive", "negative", "neutral"]),
        suggestion: z.string().optional(),
    })),
});

export type EffectivenessScore = z.infer<typeof effectivenessScoreSchema>;
