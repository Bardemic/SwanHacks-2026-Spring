import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";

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
        <div style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            padding: 28,
        }}>
            <h3 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 22,
                fontWeight: 400,
                marginTop: 0,
                marginBottom: 20,
            }}>
                Search LinkedIn
            </h3>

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
                <div style={{ marginBottom: 16 }}>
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
                    style={{
                        padding: "10px 24px",
                        fontSize: 14,
                        fontWeight: 500,
                        background: isSearching ? "var(--border)" : "var(--primary)",
                        color: "var(--text)",
                        border: "none",
                        borderRadius: 8,
                        cursor: isSearching ? "not-allowed" : "pointer",
                    }}
                >
                    {isSearching ? "Searching..." : "Search"}
                </button>
            </form>

            {isSearching && (
                <p style={{ marginTop: 16, color: "var(--text-secondary)", fontSize: 14 }}>
                    Searching LinkedIn... this may take 15-30 s
                </p>
            )}

            {data?.status === "failed" && (
                <p style={{ marginTop: 16, color: "#c0392b", fontSize: 14 }}>
                    {"error" in data ? data.error : "Search failed"}
                </p>
            )}

            {data?.status === "completed" && (
                <div style={{
                    marginTop: 20,
                    padding: 16,
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    background: "var(--bg)",
                }}>
                    {"result" in data && data.result ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <div style={{
                                width: 36,
                                height: 36,
                                borderRadius: "50%",
                                background: "var(--primary)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 12,
                                fontWeight: 600,
                                flexShrink: 0,
                            }}>
                                {data.result.name
                                    ? data.result.name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)
                                    : "?"}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ margin: 0, fontWeight: 500, fontSize: 14 }}>
                                    {data.result.name}
                                </p>
                                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                                    {data.result.headline}
                                </p>
                                {data.result.location && (
                                    <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                                        {data.result.location}
                                    </p>
                                )}
                            </div>
                            {data.result.profileUrl && (
                                <a
                                    href={data.result.profileUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                        fontSize: 13,
                                        color: "var(--text-secondary)",
                                        textDecoration: "underline",
                                        textUnderlineOffset: 3,
                                        flexShrink: 0,
                                    }}
                                >
                                    View Profile
                                </a>
                            )}
                        </div>
                    ) : (
                        <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
                            No results found for that school + company combo.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 14px",
    fontSize: 14,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--surface)",
    color: "var(--text)",
    outline: "none",
    boxSizing: "border-box",
};
