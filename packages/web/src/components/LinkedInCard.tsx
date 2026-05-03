import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTRPC } from "../lib/trpc";

interface LinkedInCardProps {
    linkedinUrl: string | null;
}

export default function LinkedInCard({ linkedinUrl }: LinkedInCardProps) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [urlInput, setUrlInput] = useState(linkedinUrl ?? "");
    const [importing, setImporting] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const importQuery = useQuery(trpc.linkedin.getImport.queryOptions());

    const importMutation = useMutation(trpc.linkedin.importProfile.mutationOptions());
    const analyzeMutation = useMutation(trpc.linkedin.analyze.mutationOptions());

    const importData = importQuery.data;
    const hasImport = !!importData?.hasScrapedData;
    const hasAnalysis = !!importData?.analysis;

    async function handleImport() {
        const url = urlInput.trim();
        if (!url) return;

        setError(null);
        setImporting(true);
        try {
            const importResult = await importMutation.mutateAsync({ linkedinUrl: url });
            if (!importResult.success) {
                setError(importResult.error);
                return;
            }

            setAnalyzing(true);
            setImporting(false);
            const analyzeResult = await analyzeMutation.mutateAsync();

            if (analyzeResult.success) {
                queryClient.invalidateQueries({ queryKey: trpc.linkedin.getImport.queryKey() });
                navigate("/linkedin/review");
            } else {
                setError(analyzeResult.error);
            }
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setImporting(false);
            setAnalyzing(false);
        }
    }

    const busy = importing || analyzing;

    return (
        <div style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            padding: 28,
            marginBottom: 24,
        }}>
            <h3 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 20,
                fontWeight: 400,
                margin: "0 0 16px",
            }}>
                LinkedIn
            </h3>

            {hasImport ? (
                <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                        <div>
                            <p style={{ margin: 0, fontWeight: 500, fontSize: 14 }}>
                                {importData.scrapedData?.name || "Profile imported"}
                            </p>
                            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                                Imported {new Date(importData.importedAt).toLocaleDateString()}
                            </p>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                            {hasAnalysis && (
                                <button onClick={() => navigate("/linkedin/review")} style={outlineButtonStyle}>
                                    Review
                                </button>
                            )}
                            <button onClick={handleImport} disabled={busy} style={outlineButtonStyle}>
                                {busy ? (analyzing ? "Analyzing..." : "Scraping...") : "Re-import"}
                            </button>
                        </div>
                    </div>

                    {!linkedinUrl && (
                        <div style={{ marginTop: 12 }}>
                            <input
                                type="url"
                                placeholder="https://linkedin.com/in/..."
                                value={urlInput}
                                onChange={(e) => setUrlInput(e.target.value)}
                                style={inputStyle}
                            />
                        </div>
                    )}
                </div>
            ) : (
                <div>
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                        <div style={{ flex: 1 }}>
                            {!linkedinUrl && (
                                <input
                                    type="url"
                                    placeholder="https://linkedin.com/in/..."
                                    value={urlInput}
                                    onChange={(e) => setUrlInput(e.target.value)}
                                    style={inputStyle}
                                    disabled={busy}
                                />
                            )}
                            {linkedinUrl && (
                                <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)" }}>
                                    Import your LinkedIn profile to get suggestions and recommendations.
                                </p>
                            )}
                        </div>
                        <button
                            onClick={handleImport}
                            disabled={busy || !urlInput.trim()}
                            style={{
                                ...primaryButtonStyle,
                                opacity: busy || !urlInput.trim() ? 0.6 : 1,
                            }}
                        >
                            {busy
                                ? analyzing
                                    ? "Analyzing..."
                                    : "Scraping..."
                                : "Import from LinkedIn"}
                        </button>
                    </div>
                </div>
            )}

            {error && (
                <p style={{ color: "#c0392b", fontSize: 14, marginTop: 12, marginBottom: 0 }}>
                    {error}
                </p>
            )}
        </div>
    );
}

const primaryButtonStyle: React.CSSProperties = {
    padding: "8px 16px",
    fontSize: 13,
    fontWeight: 500,
    background: "var(--primary)",
    color: "var(--text)",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
    whiteSpace: "nowrap",
    flexShrink: 0,
};

const outlineButtonStyle: React.CSSProperties = {
    padding: "8px 16px",
    fontSize: 13,
    fontWeight: 500,
    background: "none",
    color: "var(--text)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    cursor: "pointer",
};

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
