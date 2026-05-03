import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { TRPCProvider } from "./lib/trpc";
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

function App() {
    const queryClient = getQueryClient();
    const [trpcClient] = useState(() =>
        createTRPCClient<AppRouter>({
            links: [
                httpBatchLink({
                    url: `${import.meta.env.VITE_API_URL}/trpc`,
                }),
            ],
        }),
    );

    return (
        <QueryClientProvider client={queryClient}>
            <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
                <div>
                    <h1>Lorem</h1>
                </div>
            </TRPCProvider>
        </QueryClientProvider>
    );
}

export default App;
