import { router } from "../trpc.js";
import { userRouter } from "./user.js";
import { searchRouter } from "./search.js";
import { resumeRouter } from "./resume.js";

export const appRouter = router({
    user: userRouter,
    search: searchRouter,
    resume: resumeRouter,
});

export type AppRouter = typeof appRouter;
