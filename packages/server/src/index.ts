import "dotenv/config";
import express from "express";
import cors from "cors";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";
import { appRouter } from "./routes/index.js";
import { createContext } from "./trpc.js";
import { auth } from "./auth/index.js";

import "./queue/search-queue.js";

export type { AppRouter } from "./routes/index.js";

const app = express();
const PORT = process.env.PORT || 4200;

app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5200",
    credentials: true,
}));

app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json({ limit: "20mb" }));

app.use(
    "/trpc",
    createExpressMiddleware({
        router: appRouter,
        createContext,
    }),
);

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
