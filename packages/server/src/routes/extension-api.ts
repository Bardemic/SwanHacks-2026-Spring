import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../db/index.js";
import { extensionToken, outreachMessage, profile } from "../db/schema.js";
import { outreachQueue } from "../queue/outreach-queue.js";

const extensionApi = Router();

// ── Helper: hash a token ──
async function hashToken(token: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}

// ── Helper: extract slug from LinkedIn URL ──
function extractSlug(linkedinUrl: string): string | null {
    const match = linkedinUrl.match(/\/in\/([^/?#]+)/);
    return match ? match[1] : null;
}

// ── Middleware: validate Bearer token ──
async function authenticateExtension(req: any, res: any, next: any) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing or invalid authorization header" });
    }

    const rawToken = authHeader.slice(7);
    const hashed = await hashToken(rawToken);

    const tokenRecord = await db.query.extensionToken.findFirst({
        where: eq(extensionToken.tokenHash, hashed),
    });

    if (!tokenRecord) {
        return res.status(401).json({ error: "Invalid token" });
    }

    // Update lastUsedAt
    await db.update(extensionToken)
        .set({ lastUsedAt: new Date() })
        .where(eq(extensionToken.id, tokenRecord.id));

    // Attach userId to request
    (req as any).extensionUserId = tokenRecord.userId;
    next();
}

extensionApi.use(authenticateExtension);

// ── GET /api/extension/pending ──
// Returns all pending LinkedIn outreach messages for the authenticated user
extensionApi.get("/pending", async (req: any, res: any) => {
    try {
        const userId = req.extensionUserId;

        const messages = await db.query.outreachMessage.findMany({
            where: and(
                eq(outreachMessage.userId, userId),
                eq(outreachMessage.outcome, "pending"),
                eq(outreachMessage.channel, "linkedin"),
            ),
            with: {
                recipientProfile: true,
            },
            orderBy: desc(outreachMessage.sentAt),
        });

        const pending = messages.map(m => {
            const slug = extractSlug(m.recipientProfile.linkedinUrl);
            return {
                messageId: m.id,
                recipientSlug: slug,
                recipientName: m.recipientProfile.name,
                recipientLinkedinUrl: m.recipientProfile.linkedinUrl,
                messagePreview: m.rawText.slice(0, 80),
                sentAt: m.sentAt.toISOString(),
            };
        }).filter(m => m.recipientSlug !== null);

        res.json({ pending });
    } catch (err) {
        console.error("Extension API error (pending):", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

// ── POST /api/extension/mark-responded ──
// Marks a single outreach message as having received a response
extensionApi.post("/mark-responded", async (req: any, res: any) => {
    try {
        const userId = req.extensionUserId;
        const { messageId } = req.body;

        if (!messageId) {
            return res.status(400).json({ error: "messageId is required" });
        }

        const [updated] = await db.update(outreachMessage)
            .set({
                outcome: "response",
                outcomeRecordedAt: new Date(),
                outcomeSource: "extension",
            })
            .where(and(
                eq(outreachMessage.id, messageId),
                eq(outreachMessage.userId, userId),
                eq(outreachMessage.outcome, "pending"),
            ))
            .returning();

        if (!updated) {
            return res.status(404).json({ error: "Message not found or already has an outcome" });
        }

        // Queue score recalculation if decomposition exists
        if (updated.decomposition) {
            await outreachQueue.add("recalculate-scores", {
                messageId: updated.id,
                userId,
            });
        }

        res.json({ success: true, messageId: updated.id });
    } catch (err) {
        console.error("Extension API error (mark-responded):", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

// ── POST /api/extension/bulk-update ──
// Batch update multiple message outcomes
extensionApi.post("/bulk-update", async (req: any, res: any) => {
    try {
        const userId = req.extensionUserId;
        const { updates } = req.body;

        if (!Array.isArray(updates) || updates.length === 0) {
            return res.status(400).json({ error: "updates array is required" });
        }

        const results: { messageId: string; success: boolean }[] = [];

        for (const update of updates) {
            if (!update.messageId || !update.outcome) continue;

            const validOutcomes = ["response", "meeting", "referral", "no_response"];
            if (!validOutcomes.includes(update.outcome)) continue;

            const [updated] = await db.update(outreachMessage)
                .set({
                    outcome: update.outcome,
                    outcomeRecordedAt: new Date(),
                    outcomeSource: "extension",
                })
                .where(and(
                    eq(outreachMessage.id, update.messageId),
                    eq(outreachMessage.userId, userId),
                    eq(outreachMessage.outcome, "pending"),
                ))
                .returning();

            if (updated) {
                results.push({ messageId: updated.id, success: true });

                if (updated.decomposition) {
                    await outreachQueue.add("recalculate-scores", {
                        messageId: updated.id,
                        userId,
                    });
                }
            } else {
                results.push({ messageId: update.messageId, success: false });
            }
        }

        res.json({ results });
    } catch (err) {
        console.error("Extension API error (bulk-update):", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

// ── POST /api/extension/heartbeat ──
// Extension pings this to indicate it's active
extensionApi.post("/heartbeat", async (req: any, res: any) => {
    try {
        const userId = req.extensionUserId;

        // Update lastExtensionPing on profile
        await db.update(profile)
            .set({ lastExtensionPing: new Date() })
            .where(eq(profile.userId, userId));

        // Return a count of pending messages so extension can show badge
        const messages = await db.query.outreachMessage.findMany({
            where: and(
                eq(outreachMessage.userId, userId),
                eq(outreachMessage.outcome, "pending"),
                eq(outreachMessage.channel, "linkedin"),
            ),
        });

        res.json({ success: true, pendingCount: messages.length });
    } catch (err) {
        console.error("Extension API error (heartbeat):", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

export default extensionApi;
