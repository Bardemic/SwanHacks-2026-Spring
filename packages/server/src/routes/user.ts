import { z } from "zod";
import { publicProcedure, router } from "../trpc.js";

export const userRouter = router({
    getProfile: publicProcedure
        .input(z.object({ id: z.string() }))
        .query(({ input }) => {
            return { id: input.id, name: "Lorem" };
        }),
});
