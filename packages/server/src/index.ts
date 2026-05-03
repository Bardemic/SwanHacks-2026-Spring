import "dotenv/config";
import express from "express";
import cors from "cors";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";
import { appRouter } from "./routes/index.js";
import { createContext } from "./trpc.js";
import { auth } from "./auth/index.js";
import extensionApi from "./routes/extension-api.js";

import "./queue/search-queue.js";
import "./queue/outreach-queue.js";

export type { AppRouter } from "./routes/index.js";

const app = express();
const PORT = process.env.PORT || 4200;

app.use(cors({
    origin: (origin, callback) => {
        const allowed = [process.env.CLIENT_URL || "http://localhost:5200"];
        // Allow Chrome extension origins and requests with no origin (like server-to-server)
        if (!origin || allowed.includes(origin) || origin.startsWith("chrome-extension://")) {
            callback(null, true);
        } else {
            callback(null, true); // Be permissive for dev; tighten in production
        }
    },
    credentials: true,
}));

app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json({ limit: "20mb" }));

// Mount extension REST API (before tRPC middleware)
app.use("/api/extension", extensionApi);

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
