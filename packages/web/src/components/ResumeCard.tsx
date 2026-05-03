import { useRef, useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTRPC } from "../lib/trpc";

export default function ResumeCard() {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const fileRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [parsing, setParsing] = useState(false);
    const [showPdf, setShowPdf] = useState(false);

    const resumeQuery = useQuery(trpc.resume.getResume.queryOptions());

    const uploadMutation = useMutation(trpc.resume.upload.mutationOptions());
    const parseMutation = useMutation(trpc.resume.parse.mutationOptions());

    async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        try {
            const arrayBuffer = await file.arrayBuffer();
            const base64 = btoa(
                new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), ""),
            );
            const uploadResult = await uploadMutation.mutateAsync({ fileBase64: base64, fileName: file.name });
            if (!uploadResult.success) return;

            setParsing(true);
            setUploading(false);
            const parseResult = await parseMutation.mutateAsync();

            if (parseResult.success) {
                queryClient.invalidateQueries({ queryKey: trpc.resume.getResume.queryKey() });
                queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() });
                navigate("/resume/review");
            }
        } finally {
            setUploading(false);
            setParsing(false);
            if (fileRef.current) fileRef.current.value = "";
        }
    }

    const resumeData = resumeQuery.data;
    const busy = uploading || parsing;

    return (
        <>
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
                    Resume
                </h3>

                {resumeData ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                        <div>
                            <p style={{ margin: 0, fontWeight: 500, fontSize: 14 }}>
                                {resumeData.fileName}
                            </p>
                            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                                Uploaded {new Date(resumeData.uploadedAt).toLocaleDateString()}
                            </p>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                            {resumeData.hasFile && (
                                <button onClick={() => setShowPdf(true)} style={outlineButtonStyle}>
                                    Open
                                </button>
                            )}
                            <input ref={fileRef} type="file" accept=".pdf" onChange={handleFileSelect} style={{ display: "none" }} />
                            <button onClick={() => fileRef.current?.click()} disabled={busy} style={outlineButtonStyle}>
                                {busy ? (parsing ? "Parsing..." : "Uploading...") : "Replace"}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)" }}>
                            No resume uploaded yet.
                        </p>
                        <div>
                            <input ref={fileRef} type="file" accept=".pdf" onChange={handleFileSelect} style={{ display: "none" }} />
                            <button onClick={() => fileRef.current?.click()} disabled={busy} style={primaryButtonStyle}>
                                {busy ? (parsing ? "Parsing..." : "Uploading...") : "Upload PDF"}
                            </button>
                        </div>
                    </div>
                )}

                {uploadMutation.data && !uploadMutation.data.success && (
                    <p style={{ color: "#c0392b", fontSize: 14, marginTop: 12, marginBottom: 0 }}>
                        {uploadMutation.data.error}
                    </p>
                )}
                {parseMutation.data && !parseMutation.data.success && (
                    <p style={{ color: "#c0392b", fontSize: 14, marginTop: 12, marginBottom: 0 }}>
                        {parseMutation.data.error}
                    </p>
                )}
            </div>

            {showPdf && <PdfOverlay onClose={() => setShowPdf(false)} />}
        </>
    );
}

function PdfOverlay({ onClose }: { onClose: () => void }) {
    const trpc = useTRPC();
    const { data: fileBase64, isLoading } = useQuery(trpc.resume.getResumeFile.queryOptions());
    const [blobUrl, setBlobUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!fileBase64) return;
        const bytes = Uint8Array.from(atob(fileBase64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        setBlobUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [fileBase64]);

    useEffect(() => {
        function handleKey(e: KeyboardEvent) {
            if (e.key === "Escape") onClose();
        }
        window.addEventListener("keydown", handleKey);
        return () => window.removeEventListener("keydown", handleKey);
    }, [onClose]);

    return (
        <div
            onClick={onClose}
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0, 0, 0, 0.6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1000,
                padding: 32,
            }}
        >
            {isLoading && (
                <span style={{ color: "#fff", fontSize: 14 }}>Loading...</span>
            )}
            {blobUrl && (
                <iframe
                    onClick={(e) => e.stopPropagation()}
                    src={blobUrl}
                    style={{
                        width: "100%",
                        maxWidth: 900,
                        height: "90vh",
                        border: "none",
                        borderRadius: 8,
                    }}
                    title="Resume"
                />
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
