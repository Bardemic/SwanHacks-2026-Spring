import { router } from "../trpc.js";
import { userRouter } from "./user.js";
import { searchRouter } from "./search.js";
import { resumeRouter } from "./resume.js";
import { linkedinRouter } from "./linkedin.js";
import { outreachRouter } from "./outreach.js";
import { extensionRouter } from "./extension.js";

export const appRouter = router({
    user: userRouter,
    search: searchRouter,
    resume: resumeRouter,
    linkedin: linkedinRouter,
    outreach: outreachRouter,
    extension: extensionRouter,
});

export type AppRouter = typeof appRouter;
