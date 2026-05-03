import { initTRPC, TRPCError } from "@trpc/server";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "./auth/index.js";

export const createContext = async ({ req, res }: CreateExpressContextOptions) => {
    const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
    });
    return {
        req,
        res,
        user: session?.user ?? null,
        session: session?.session ?? null,
    };
};

type Context = Awaited<ReturnType<typeof createContext>>;

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
    if (!ctx.user) {
        throw new TRPCError({ code: "UNAUTHORIZED" });
    }
    return next({
        ctx: {
            ...ctx,
            user: ctx.user,
            session: ctx.session!,
        },
    });
});
