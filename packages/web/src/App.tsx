import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { TRPCProvider } from "./lib/trpc";
import { authClient } from "./lib/auth";
import AuthForm from "./components/AuthForm";
import Sidebar from "./layouts/Sidebar";
import Home from "./pages/Home";
import Profile from "./pages/Profile";
import ResumeReview from "./pages/ResumeReview";
import LinkedInReview from "./pages/LinkedInReview";
import SearchResults from "./pages/SearchResults";
import Outreach from "./pages/Outreach";
import Analytics from "./pages/Analytics";
import type { AppRouter } from "server";

function makeQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: { staleTime: 60 * 1000 },
        },
    });
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
    if (!browserQueryClient) {
        browserQueryClient = makeQueryClient();
    }
    return browserQueryClient;
}

function AppContent() {
    const { data: session, isPending } = authClient.useSession();

    if (isPending) {
        return <div style={{ textAlign: "center", marginTop: 80 }}>Loading...</div>;
    }

    if (!session) {
        return <AuthForm />;
    }

    return (
        <BrowserRouter>
            <Routes>
                <Route element={<Sidebar />}>
                    <Route path="/" element={<Home />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/resume/review" element={<ResumeReview />} />
                    <Route path="/linkedin/review" element={<LinkedInReview />} />
                    <Route path="/search/:jobId" element={<SearchResults />} />
                    <Route path="/outreach" element={<Outreach />} />
                    <Route path="/analytics" element={<Analytics />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
}

function App() {
    const queryClient = getQueryClient();
    const [trpcClient] = useState(() =>
        createTRPCClient<AppRouter>({
            links: [
                httpBatchLink({
                    url: `${import.meta.env.VITE_API_URL}/trpc`,
                    fetch(url, options) {
                        return fetch(url, { ...options, credentials: "include" });
                    },
                }),
            ],
        }),
    );

    return (
        <QueryClientProvider client={queryClient}>
            <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
                <AppContent />
            </TRPCProvider>
        </QueryClientProvider>
    );
}

export default App;
