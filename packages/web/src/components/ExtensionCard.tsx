import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";

export default function ExtensionCard() {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const [generatedToken, setGeneratedToken] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [label, setLabel] = useState("");

    const tokensQuery = useQuery(trpc.extension.listTokens.queryOptions());
    const generateMutation = useMutation(trpc.extension.generateToken.mutationOptions());
    const revokeMutation = useMutation(trpc.extension.revokeToken.mutationOptions());

    async function handleGenerate() {
        setGeneratedToken(null);
        setCopied(false);
        const result = await generateMutation.mutateAsync({
            label: label.trim() || undefined,
        });
        setGeneratedToken(result.token);
        setLabel("");
        queryClient.invalidateQueries({ queryKey: trpc.extension.listTokens.queryKey() });
    }

    async function handleRevoke(tokenId: string) {
        await revokeMutation.mutateAsync({ tokenId });
        queryClient.invalidateQueries({ queryKey: trpc.extension.listTokens.queryKey() });
    }

    function handleCopy() {
        if (generatedToken) {
            navigator.clipboard.writeText(generatedToken);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    }

    const tokens = tokensQuery.data ?? [];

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
                margin: "0 0 6px",
            }}>
                Browser Extension
            </h3>
            <p style={{
                fontSize: 13,
                color: "var(--text-secondary)",
                margin: "0 0 16px",
                lineHeight: 1.5,
            }}>
                Auto-detect LinkedIn DM responses. Install the extension, generate a token below, and paste it into the extension settings.
            </p>

            {/* Token generation */}
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginBottom: 16 }}>
                <div style={{ flex: 1 }}>
                    <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 4, color: "var(--text-secondary)" }}>
                        Label (optional)
                    </label>
                    <input
                        type="text"
                        placeholder="e.g. My Laptop"
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        style={inputStyle}
                    />
                </div>
                <button
                    onClick={handleGenerate}
                    disabled={generateMutation.isPending}
                    style={{
                        ...primaryButtonStyle,
                        opacity: generateMutation.isPending ? 0.6 : 1,
                    }}
                >
                    {generateMutation.isPending ? "Generating..." : "Generate Token"}
                </button>
            </div>

            {/* Show generated token (one-time display) */}
            {generatedToken && (
                <div style={{
                    background: "#F0EDE8",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 14,
                    marginBottom: 16,
                }}>
                    <p style={{ fontSize: 12, fontWeight: 600, margin: "0 0 6px", color: "var(--text-secondary)" }}>
                        Your token (copy it now — it won't be shown again):
                    </p>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <code style={{
                            flex: 1,
                            fontSize: 12,
                            fontFamily: "monospace",
                            background: "var(--surface)",
                            padding: "8px 10px",
                            borderRadius: 6,
                            border: "1px solid var(--border)",
                            wordBreak: "break-all",
                            userSelect: "all",
                        }}>
                            {generatedToken}
                        </code>
                        <button onClick={handleCopy} style={outlineButtonStyle}>
                            {copied ? "Copied!" : "Copy"}
                        </button>
                    </div>
                </div>
            )}

            {/* Existing tokens */}
            {tokens.length > 0 && (
                <div>
                    <p style={{ fontSize: 12, fontWeight: 600, margin: "0 0 8px", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: 0.5 }}>
                        Active Tokens
                    </p>
                    {tokens.map((t) => (
                        <div key={t.id} style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "10px 0",
                            borderBottom: "1px solid var(--border)",
                        }}>
                            <div>
                                <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>
                                    {t.label}
                                </p>
                                <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                                    Created {new Date(t.createdAt).toLocaleDateString()}
                                    {t.lastUsedAt && (
                                        <> · Last used {new Date(t.lastUsedAt).toLocaleDateString()}</>
                                    )}
                                </p>
                            </div>
                            <button
                                onClick={() => handleRevoke(t.id)}
                                disabled={revokeMutation.isPending}
                                style={{
                                    padding: "6px 12px",
                                    fontSize: 12,
                                    fontWeight: 500,
                                    background: "none",
                                    color: "#c0392b",
                                    border: "1px solid #e8c4c0",
                                    borderRadius: 6,
                                    cursor: "pointer",
                                }}
                            >
                                Revoke
                            </button>
                        </div>
                    ))}
                </div>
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
    padding: "6px 14px",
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
