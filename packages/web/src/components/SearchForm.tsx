import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";

const inputStyle = {
    width: "100%",
    padding: 8,
    boxSizing: "border-box" as const,
    border: "1px solid #ccc",
    borderRadius: 4,
};

export default function SearchForm() {
    const trpc = useTRPC();

    const [school, setSchool] = useState("");
    const [company, setCompany] = useState("");
    const [jobId, setJobId] = useState<string | null>(null);

    const startSearch = useMutation(
        trpc.search.startSearch.mutationOptions({
            onSuccess: (data) => setJobId(data.jobId),
        }),
    );

    const result = useQuery({
        ...trpc.search.getResult.queryOptions({ jobId: jobId! }),
        enabled: !!jobId,
        refetchInterval: (query) => {
            const d = query.state.data;
            if (d && (d.status === "completed" || d.status === "failed")) return false;
            return 1_500;
        },
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!school || !company) return;
        setJobId(null);
        startSearch.mutate({ school, company });
    };

    const data = result.data;
    const isSearching = startSearch.isPending || (!!jobId && (!data || data.status === "pending"));

    return (
        <div style={{ marginTop: 24, padding: 24, border: "1px solid #eee", borderRadius: 8 }}>
            <h3 style={{ marginTop: 0 }}>Search LinkedIn</h3>

            <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: 12 }}>
                    <input
                        type="text"
                        placeholder="School (e.g. Harvard University)"
                        value={school}
                        onChange={(e) => setSchool(e.target.value)}
                        style={inputStyle}
                    />
                </div>
                <div style={{ marginBottom: 12 }}>
                    <input
                        type="text"
                        placeholder="Company (e.g. Google)"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        style={inputStyle}
                    />
                </div>
                <button
                    type="submit"
                    disabled={isSearching || !school || !company}
                    style={{ padding: "8px 16px", cursor: isSearching ? "not-allowed" : "pointer" }}
                >
                    {isSearching ? "Searching..." : "Search"}
                </button>
            </form>

            {isSearching && (
                <p style={{ marginTop: 16, color: "#666" }}>
                    Searching LinkedIn... this may take 15-30 s
                </p>
            )}

            {data?.status === "failed" && (
                <p style={{ marginTop: 16, color: "red" }}>
                    {"error" in data ? data.error : "Search failed"}
                </p>
            )}

            {data?.status === "completed" && (
                <div style={{ marginTop: 16, padding: 16, border: "1px solid #ddd", borderRadius: 8 }}>
                    {"result" in data && data.result ? (
                        <>
                            <h4 style={{ margin: "0 0 4px" }}>{data.result.name}</h4>
                            <p style={{ margin: "0 0 4px", color: "#666" }}>{data.result.headline}</p>
                            <p style={{ margin: "0 0 4px", color: "#999", fontSize: 13 }}>{data.result.location}</p>
                            {data.result.profileUrl && (
                                <a href={data.result.profileUrl} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
                                    View Profile
                                </a>
                            )}
                        </>
                    ) : (
                        <p style={{ margin: 0, color: "#666" }}>No results found for that school + company combo.</p>
                    )}
                </div>
            )}
        </div>
    );
}
