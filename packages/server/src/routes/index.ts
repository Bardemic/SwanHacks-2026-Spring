import { router } from "../trpc.js";
import { userRouter } from "./user.js";
import { searchRouter } from "./search.js";

export const appRouter = router({
    user: userRouter,
    search: searchRouter,
});

export type AppRouter = typeof appRouter;
