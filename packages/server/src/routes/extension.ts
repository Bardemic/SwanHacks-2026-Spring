import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc.js";
import { db } from "../db/index.js";
import { extensionToken } from "../db/schema.js";

// ── Helper: hash a token ──
async function hashToken(token: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}

export const extensionRouter = router({
    // ── Token management (called from web app, uses session auth) ──

    generateToken: protectedProcedure
        .input(z.object({
            label: z.string().max(50).optional(),
        }).optional())
        .mutation(async ({ ctx, input }) => {
            // Generate a random token
            const rawToken = crypto.randomUUID() + "-" + crypto.randomUUID();
            const hashed = await hashToken(rawToken);

            await db.insert(extensionToken).values({
                userId: ctx.user.id,
                tokenHash: hashed,
                label: input?.label ?? "Default",
            });

            // Return the raw token (only time it's shown)
            return { token: rawToken };
        }),

    listTokens: protectedProcedure
        .query(async ({ ctx }) => {
            const tokens = await db.query.extensionToken.findMany({
                where: eq(extensionToken.userId, ctx.user.id),
                orderBy: desc(extensionToken.createdAt),
            });
            return tokens.map(t => ({
                id: t.id,
                label: t.label,
                createdAt: t.createdAt,
                lastUsedAt: t.lastUsedAt,
            }));
        }),

    revokeToken: protectedProcedure
        .input(z.object({ tokenId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            await db.delete(extensionToken)
                .where(and(
                    eq(extensionToken.id, input.tokenId),
                    eq(extensionToken.userId, ctx.user.id),
                ));
            return { success: true };
        }),
});
