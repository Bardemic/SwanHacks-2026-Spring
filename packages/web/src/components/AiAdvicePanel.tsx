import { useState } from "react";
import { useTRPC } from "../lib/trpc";
import { useMutation } from "@tanstack/react-query";

interface LinkedInPerson {
    name: string;
    headline: string;
    location: string;
    profileUrl: string;
    pfpUrl: string;
    about: string;
    experience?: { title: string; company: string; duration: string; description: string }[];
    education?: { school: string; degree: string; duration: string; description: string }[];
    languages?: string[];
}

interface AiAdvicePanelProps {
    recipientData: LinkedInPerson;
    currentDraft?: string;
    textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

interface TalkingPoint {
    point: string;
    reason: string;
    priority: "high" | "medium" | "low";
}

interface AdviceResponse {
    talkingPoints: TalkingPoint[];
    suggestedStrategy: { approach: string; reasoning: string };
    toneSuggestion: { recommended: string; reasoning: string };
    lengthSuggestion: { recommended: string; reasoning: string };
    warnings: string[];
    exampleOpeners: string[];
}

export default function AiAdvicePanel({ recipientData, currentDraft, textareaRef }: AiAdvicePanelProps) {
    const trpc = useTRPC();
    const [advice, setAdvice] = useState<AdviceResponse | null>(null);
    const [visible, setVisible] = useState(false);

    const adviceMutation = useMutation(
        trpc.outreach.getAdvice.mutationOptions({
            onSuccess: (data) => {
                if (data.success && "advice" in data) {
                    setAdvice(data.advice as AdviceResponse);
                    setVisible(true);
                }
            },
        }),
    );

    const handleGetAdvice = () => {
        adviceMutation.mutate({
            recipientData: recipientData,
            currentDraft: currentDraft || undefined,
        });
    };

    const handleDismiss = () => {
        setVisible(false);
    };

    return (
        <>
            <button
                onClick={handleGetAdvice}
                disabled={adviceMutation.isPending}
                style={triggerStyle}
            >
                {adviceMutation.isPending ? "Thinking..." : "Get AI Tips"}
            </button>

            {visible && advice && (
                <div style={overlayStyle} onClick={handleDismiss}>
                    <div style={boxStyle} onClick={(e) => e.stopPropagation()}>
                        <button onClick={handleDismiss} style={dismissStyle}>&times;</button>

                        <p style={lineStyle}>
                            <strong>Strategy:</strong> {advice.suggestedStrategy.approach}
                        </p>

                        {advice.talkingPoints.length > 0 && (
                            <>
                                <p style={labelStyle}>Include:</p>
                                {advice.talkingPoints.map((tp, i) => (
                                    <p key={i} style={lineStyle}>
                                        &bull; {tp.point} <span style={dimStyle}>— {tp.reason}</span>
                                    </p>
                                ))}
                            </>
                        )}

                        {advice.warnings.length > 0 && (
                            <>
                                <p style={labelStyle}>Avoid:</p>
                                {advice.warnings.map((w, i) => (
                                    <p key={i} style={lineStyle}>&bull; {w}</p>
                                ))}
                            </>
                        )}

                        {advice.exampleOpeners.length > 0 && (
                            <>
                                <p style={labelStyle}>Try opening with:</p>
                                {advice.exampleOpeners.map((opener, i) => (
                                    <p key={i} style={openerStyle}>&ldquo;{opener}&rdquo;</p>
                                ))}
                            </>
                        )}

                        <p style={metaStyle}>
                            Aim for {advice.lengthSuggestion.recommended}, {advice.toneSuggestion.recommended} tone.
                        </p>
                    </div>
                </div>
            )}
        </>
    );
}

const triggerStyle: React.CSSProperties = {
    background: "none",
    border: "none",
    fontSize: 12,
    color: "var(--text-muted)",
    cursor: "pointer",
    padding: 0,
    textDecoration: "underline",
    textUnderlineOffset: 2,
};

const overlayStyle: React.CSSProperties = {
    position: "fixed",
    inset: 0,
    background: "rgba(0, 0, 0, 0.4)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
};

const boxStyle: React.CSSProperties = {
    position: "relative",
    background: "var(--bg)",
    maxWidth: 480,
    width: "90%",
    maxHeight: "70vh",
    overflowY: "auto",
    padding: "28px 32px",
    borderRadius: 6,
    fontSize: 13,
    lineHeight: 1.7,
    color: "var(--text)",
};

const dismissStyle: React.CSSProperties = {
    position: "absolute",
    top: 12,
    right: 16,
    background: "none",
    border: "none",
    fontSize: 20,
    color: "var(--text-muted)",
    cursor: "pointer",
    lineHeight: 1,
};

const labelStyle: React.CSSProperties = {
    margin: "16px 0 4px",
    fontSize: 12,
    fontWeight: 600,
    color: "var(--text-secondary)",
    textTransform: "uppercase",
    letterSpacing: "0.3px",
};

const lineStyle: React.CSSProperties = {
    margin: "4px 0",
};

const dimStyle: React.CSSProperties = {
    color: "var(--text-muted)",
    fontSize: 12,
};

const openerStyle: React.CSSProperties = {
    margin: "4px 0",
    fontStyle: "italic",
    color: "var(--text-secondary)",
};

const metaStyle: React.CSSProperties = {
    marginTop: 18,
    fontSize: 12,
    color: "var(--text-muted)",
    borderTop: "1px solid var(--border-light)",
    paddingTop: 12,
};
