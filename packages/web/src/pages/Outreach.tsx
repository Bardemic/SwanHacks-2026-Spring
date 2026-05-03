import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTRPC } from "../lib/trpc";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import AiAdvicePanel from "../components/AiAdvicePanel";

interface LinkedInExperience {
    title: string;
    company: string;
    duration: string;
    description: string;
}

interface LinkedInEducation {
    school: string;
    degree: string;
    duration: string;
    description: string;
}

interface LinkedInPerson {
    name: string;
    headline: string;
    location: string;
    profileUrl: string;
    pfpUrl: string;
    about: string;
    experience?: LinkedInExperience[];
    education?: LinkedInEducation[];
    languages?: string[];
}

interface OutreachState {
    selectedPerson: LinkedInPerson;
    people: LinkedInPerson[];
}

export default function Outreach() {
    const location = useLocation();
    const navigate = useNavigate();
    const state = location.state as OutreachState | null;
    const trpc = useTRPC();
    const queryClient = useQueryClient();

    const [selectedPerson, setSelectedPerson] = useState<LinkedInPerson | null>(
        state?.selectedPerson ?? null,
    );
    const people = state?.people ?? [];

    const [messageText, setMessageText] = useState("");
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [expandedMessageId, setExpandedMessageId] = useState<string | null>(null);
    const [sendChannel, setSendChannel] = useState<"linkedin" | "email" | "twitter" | "other">("linkedin");
    const dropdownRef = useRef<HTMLDivElement>(null);

    const isLinkedin = sendChannel === "linkedin";
    const len = messageText.length;

    // Fetch message history
    const { data: messagesData } = useQuery(
        trpc.outreach.getMessages.queryOptions({}),
    );
    const messages = messagesData?.messages ?? [];

    // Send message mutation
    const sendMutation = useMutation(
        trpc.outreach.sendMessage.mutationOptions({
            onSuccess: () => {
                setMessageText("");
                queryClient.invalidateQueries({ queryKey: trpc.outreach.getMessages.queryKey() });
            },
        }),
    );

    // Record outcome mutation
    const outcomeMutation = useMutation(
        trpc.outreach.recordOutcome.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: trpc.outreach.getMessages.queryKey() });
                queryClient.invalidateQueries({ queryKey: trpc.outreach.getAnalytics.queryKey() });
            },
        }),
    );

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setDropdownOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    if (!selectedPerson) {
        return (
            <div style={{ textAlign: "center", marginTop: 80 }}>
                <h2 style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: 24,
                    fontWeight: 400,
                    marginBottom: 12,
                }}>
                    No person selected
                </h2>
                <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 20 }}>
                    Search for people first, then click on someone to start writing.
                </p>
                <button
                    onClick={() => navigate("/")}
                    style={backBtnStyle}
                >
                    Go to Search
                </button>
            </div>
        );
    }

    const handlePersonSwitch = (person: LinkedInPerson) => {
        setSelectedPerson(person);
        setDropdownOpen(false);
    };

    const handleSend = () => {
        if (!messageText.trim() || !selectedPerson) return;
        sendMutation.mutate({
            recipientData: selectedPerson,
            rawText: messageText.trim(),
            channel: sendChannel,
        });
    };

    const handleRecordOutcome = (messageId: string, outcome: "no_response" | "response" | "meeting" | "referral") => {
        outcomeMutation.mutate({ messageId, outcome });
    };

    const toggleMessageExpand = (id: string) => {
        setExpandedMessageId(expandedMessageId === id ? null : id);
    };

    return (
        <div style={pageStyle}>
            {/* Header with person selector dropdown */}
            <div style={headerStyle}>
                <button
                    onClick={() => navigate("/")}
                    style={backLinkStyle}
                >
                    &larr; Back to search
                </button>

                {people.length > 1 && (
                    <div ref={dropdownRef} style={{ position: "relative" }}>
                        <button
                            onClick={() => setDropdownOpen(!dropdownOpen)}
                            style={switchPersonBtnStyle}
                        >
                            Switch person
                            <span style={{ fontSize: 10, marginLeft: 6, color: "var(--text-muted)" }}>
                                {dropdownOpen ? "▲" : "▼"}
                            </span>
                        </button>

                        {dropdownOpen && (
                            <div style={personDropdownStyle}>
                                {people.map((person, i) => (
                                    <button
                                        key={person.profileUrl || i}
                                        onClick={() => handlePersonSwitch(person)}
                                        style={{
                                            ...personDropdownItemStyle,
                                            background: person.profileUrl === selectedPerson.profileUrl
                                                ? "var(--border-light)"
                                                : "transparent",
                                        }}
                                    >
                                        <PersonMiniAvatar person={person} size={28} />
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{
                                                fontSize: 13,
                                                fontWeight: 500,
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}>
                                                {person.name}
                                            </div>
                                            <div style={{
                                                fontSize: 11,
                                                color: "var(--text-muted)",
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}>
                                                {person.headline}
                                            </div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Main 3-column layout */}
            <div style={columnsStyle}>
                {/* Left: Previous cold messages */}
                <div style={leftPanelStyle}>
                    <h3 style={panelHeadingStyle}>Previous Messages</h3>

                    {messages.length === 0 ? (
                        <div style={emptyStateStyle}>
                            <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
                                No previous messages yet.
                            </p>
                            <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
                                Your sent cold outreach messages will appear here for reference.
                            </p>
                        </div>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {messages.map((msg) => {
                                const isExpanded = expandedMessageId === msg.id;
                                return (
                                    <div key={msg.id} style={messageCardStyle}>
                                        <button
                                            onClick={() => toggleMessageExpand(msg.id)}
                                            style={{ ...messageCardBtnStyle }}
                                        >
                                            <div style={{
                                                fontSize: 12,
                                                color: "var(--text-muted)",
                                                marginBottom: 4,
                                                display: "flex",
                                                justifyContent: "space-between",
                                            }}>
                                                <span style={{ fontWeight: 500, color: "var(--text-secondary)" }}>
                                                    {msg.recipientProfile?.name ?? "Unknown"}
                                                </span>
                                                <span>{new Date(msg.sentAt).toLocaleDateString()}</span>
                                            </div>
                                            <p style={{
                                                margin: 0,
                                                fontSize: 12,
                                                color: "var(--text-secondary)",
                                                lineHeight: 1.5,
                                                overflow: isExpanded ? "visible" : "hidden",
                                                display: isExpanded ? "block" : "-webkit-box",
                                                WebkitLineClamp: isExpanded ? undefined : 3,
                                                WebkitBoxOrient: isExpanded ? undefined : "vertical",
                                            }}>
                                                {msg.rawText}
                                            </p>
                                        </button>

                                        {/* Outcome tracker */}
                                        <div style={outcomeRowStyle}>
                                            {msg.outcome === "pending" ? (
                                                <select
                                                    onChange={(e) => {
                                                        if (e.target.value) {
                                                            handleRecordOutcome(msg.id, e.target.value as "no_response" | "response" | "meeting" | "referral");
                                                        }
                                                    }}
                                                    defaultValue=""
                                                    style={outcomeSelectStyle}
                                                >
                                                    <option value="" disabled>Record outcome...</option>
                                                    <option value="response">Got a response</option>
                                                    <option value="meeting">Got a meeting</option>
                                                    <option value="referral">Got a referral</option>
                                                    <option value="no_response">No response</option>
                                                </select>
                                            ) : (
                                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                    <span style={outcomeBadgeStyle(msg.outcome)}>
                                                        {msg.outcome.replace("_", " ")}
                                                    </span>
                                                    {(msg as Record<string, unknown>).outcomeSource === "extension" && (
                                                        <span style={{
                                                            fontSize: 9,
                                                            fontWeight: 500,
                                                            padding: "1px 5px",
                                                            borderRadius: 4,
                                                            background: "#E3F2FD",
                                                            color: "#1565C0",
                                                            whiteSpace: "nowrap",
                                                        }}>
                                                            auto-detected
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Center: Message compose */}
                <div style={centerPanelStyle}>
                    <h3 style={panelHeadingStyle}>Compose Message</h3>
                    <div style={{ position: "relative", flex: isLinkedin ? undefined : 1, display: "flex" }}>
                        <textarea
                            value={messageText}
                            onChange={(e) => setMessageText(e.target.value)}
                            placeholder={`Write your cold outreach message to ${selectedPerson.name}...`}
                            style={{
                                ...textareaStyle,
                                minHeight: isLinkedin ? 240 : 200,
                                flex: 1,
                            }}
                        />
                        {/* LinkedIn tiered character limits */}
                        {isLinkedin && (
                            <div style={{
                                position: "absolute",
                                bottom: 8,
                                right: 10,
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "flex-end",
                                gap: 2,
                                pointerEvents: "none",
                                userSelect: "none",
                            }}>
                                {/* Tier 1: Connection request (200) */}
                                <span style={{
                                    fontSize: 11,
                                    fontWeight: 500,
                                    color: len >= 200 ? "#c0392b" : "var(--text-muted)",
                                    background: "var(--bg)",
                                    padding: "1px 4px",
                                    borderRadius: 3,
                                    lineHeight: 1.3,
                                }}>
                                    {Math.min(len, 200)}/200
                                </span>

                                {/* Tier 2: Premium (300) — appears once past 200 */}
                                {len > 200 && (
                                    <span style={{
                                        fontSize: 11,
                                        fontWeight: 500,
                                        color: len >= 300 ? "#c0392b" : "var(--text-muted)",
                                        background: "var(--bg)",
                                        padding: "1px 4px",
                                        borderRadius: 3,
                                        lineHeight: 1.3,
                                    }}>
                                        <span style={{ fontSize: 9, color: len >= 300 ? "#c0392b" : "var(--text-muted)", marginRight: 3 }}>
                                            LinkedIn Premium
                                        </span>
                                        {Math.min(len, 300)}/300
                                    </span>
                                )}

                                {/* Tier 3: Direct message (unlimited) — appears once past 300 */}
                                {len > 300 && (
                                    <span style={{
                                        fontSize: 11,
                                        fontWeight: 500,
                                        color: "var(--text-muted)",
                                        background: "var(--bg)",
                                        padding: "1px 4px",
                                        borderRadius: 3,
                                        lineHeight: 1.3,
                                    }}>
                                        <span style={{ fontSize: 9, marginRight: 3 }}>
                                            Direct Message
                                        </span>
                                        {len}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                    <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginTop: 8,
                    }}>
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {messageText.length} characters
                            {messageText.trim().split(/\s+/).filter(Boolean).length > 0 && (
                                <> &middot; {messageText.trim().split(/\s+/).filter(Boolean).length} words</>
                            )}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <select
                                value={sendChannel}
                                onChange={(e) => setSendChannel(e.target.value as typeof sendChannel)}
                                style={channelSelectStyle}
                            >
                                <option value="linkedin">LinkedIn</option>
                                <option value="email">Email</option>
                                <option value="twitter">Twitter</option>
                                <option value="other">Other</option>
                            </select>
                            <button
                                onClick={handleSend}
                                disabled={!messageText.trim() || sendMutation.isPending}
                                style={{
                                    ...sendBtnStyle,
                                    opacity: !messageText.trim() || sendMutation.isPending ? 0.5 : 1,
                                }}
                            >
                                {sendMutation.isPending ? "Sending..." : "Mark as Sent"}
                            </button>
                        </div>
                    </div>

                    {/* AI Advice Panel */}
                    <AiAdvicePanel
                        recipientData={selectedPerson}
                        currentDraft={messageText || undefined}
                    />
                </div>

                {/* Right: Person profile card */}
                <div style={rightPanelStyle}>
                    <div style={profileHeaderStyle}>
                        <PersonMiniAvatar person={selectedPerson} size={48} />
                        <div style={{ minWidth: 0 }}>
                            <h3 style={{
                                margin: 0,
                                fontSize: 16,
                                fontWeight: 600,
                            }}>
                                {selectedPerson.name}
                            </h3>
                            {selectedPerson.headline && (
                                <p style={{
                                    margin: "2px 0 0",
                                    fontSize: 13,
                                    color: "var(--text-secondary)",
                                    lineHeight: 1.4,
                                }}>
                                    {selectedPerson.headline}
                                </p>
                            )}
                            {selectedPerson.location && (
                                <p style={{
                                    margin: "2px 0 0",
                                    fontSize: 12,
                                    color: "var(--text-muted)",
                                }}>
                                    {selectedPerson.location}
                                </p>
                            )}
                        </div>
                    </div>

                    {selectedPerson.profileUrl && (
                        <a
                            href={selectedPerson.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={linkedinLinkStyle}
                        >
                            View LinkedIn Profile
                        </a>
                    )}

                    {selectedPerson.about && (
                        <div style={sectionStyle}>
                            <h4 style={sectionHeadingStyle}>About</h4>
                            <p style={sectionTextStyle}>
                                {selectedPerson.about}
                            </p>
                        </div>
                    )}

                    {selectedPerson.experience && selectedPerson.experience.length > 0 && (
                        <div style={sectionStyle}>
                            <h4 style={sectionHeadingStyle}>Experience</h4>
                            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                                {selectedPerson.experience.map((exp, i) => (
                                    <div key={i}>
                                        <div style={{ fontSize: 13, fontWeight: 500 }}>
                                            {exp.title}
                                        </div>
                                        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                            {exp.company}
                                        </div>
                                        {exp.duration && (
                                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>
                                                {exp.duration}
                                            </div>
                                        )}
                                        {exp.description && (
                                            <p style={{
                                                margin: "4px 0 0",
                                                fontSize: 12,
                                                color: "var(--text-secondary)",
                                                lineHeight: 1.5,
                                            }}>
                                                {exp.description}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {selectedPerson.education && selectedPerson.education.length > 0 && (
                        <div style={sectionStyle}>
                            <h4 style={sectionHeadingStyle}>Education</h4>
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                {selectedPerson.education.map((edu, i) => (
                                    <div key={i}>
                                        <div style={{ fontSize: 13, fontWeight: 500 }}>
                                            {edu.school}
                                        </div>
                                        {edu.degree && (
                                            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                                {edu.degree}
                                            </div>
                                        )}
                                        {edu.duration && (
                                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>
                                                {edu.duration}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function PersonMiniAvatar({ person, size }: { person: LinkedInPerson; size: number }) {
    const [imgError, setImgError] = useState(false);
    const initials = person.name
        ? person.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
        : "?";

    if (person.pfpUrl && !imgError) {
        return (
            <img
                src={person.pfpUrl}
                alt={person.name}
                style={{
                    width: size,
                    height: size,
                    borderRadius: "50%",
                    objectFit: "cover",
                    flexShrink: 0,
                }}
                onError={() => setImgError(true)}
            />
        );
    }

    return (
        <div style={{
            width: size,
            height: size,
            borderRadius: "50%",
            background: "var(--primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: size * 0.3,
            fontWeight: 600,
            color: "var(--text)",
            flexShrink: 0,
        }}>
            {initials}
        </div>
    );
}

function outcomeBadgeStyle(outcome: string): React.CSSProperties {
    const isPositive = outcome === "response" || outcome === "meeting" || outcome === "referral";
    return {
        fontSize: 10,
        fontWeight: 600,
        padding: "2px 6px",
        borderRadius: 4,
        textTransform: "capitalize",
        background: isPositive ? "#D4E8D9" : "#EDE4DB",
        color: isPositive ? "#2E6B3E" : "#6B5E4F",
    };
}

/* ── Styles ── */

const pageStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    height: "calc(100vh - 80px)",
};

const headerStyle: React.CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
};

const backLinkStyle: React.CSSProperties = {
    background: "none",
    border: "none",
    color: "var(--text-secondary)",
    fontSize: 13,
    cursor: "pointer",
    padding: 0,
};

const switchPersonBtnStyle: React.CSSProperties = {
    padding: "6px 14px",
    fontSize: 13,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--surface)",
    color: "var(--text)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
};

const personDropdownStyle: React.CSSProperties = {
    position: "absolute",
    top: "100%",
    right: 0,
    marginTop: 4,
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
    zIndex: 100,
    maxHeight: 300,
    overflowY: "auto",
    padding: "4px 0",
    width: 280,
};

const personDropdownItemStyle: React.CSSProperties = {
    width: "100%",
    padding: "8px 12px",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    display: "flex",
    alignItems: "center",
    gap: 10,
};

const columnsStyle: React.CSSProperties = {
    display: "flex",
    gap: 20,
    flex: 1,
    minHeight: 0,
};

const leftPanelStyle: React.CSSProperties = {
    width: 280,
    flexShrink: 0,
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 20,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
};

const centerPanelStyle: React.CSSProperties = {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 20,
    overflowY: "auto",
};

const rightPanelStyle: React.CSSProperties = {
    width: 300,
    flexShrink: 0,
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 20,
    overflowY: "auto",
};

const panelHeadingStyle: React.CSSProperties = {
    fontFamily: "var(--font-heading)",
    fontSize: 16,
    fontWeight: 400,
    marginTop: 0,
    marginBottom: 16,
};

const emptyStateStyle: React.CSSProperties = {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    textAlign: "center",
    padding: "20px 10px",
};

const messageCardStyle: React.CSSProperties = {
    background: "var(--bg)",
    border: "1px solid var(--border-light)",
    borderRadius: 8,
    overflow: "hidden",
};

const messageCardBtnStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    textAlign: "left",
};

const outcomeRowStyle: React.CSSProperties = {
    padding: "4px 12px 8px",
    borderTop: "1px solid var(--border-light)",
};

const outcomeSelectStyle: React.CSSProperties = {
    fontSize: 11,
    padding: "3px 6px",
    border: "1px solid var(--border)",
    borderRadius: 4,
    background: "var(--surface)",
    color: "var(--text-secondary)",
    cursor: "pointer",
    width: "100%",
};

const textareaStyle: React.CSSProperties = {
    flex: 1,
    width: "100%",
    padding: 14,
    fontSize: 14,
    lineHeight: 1.6,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg)",
    color: "var(--text)",
    outline: "none",
    resize: "none",
    boxSizing: "border-box",
    minHeight: 200,
};

const channelSelectStyle: React.CSSProperties = {
    fontSize: 12,
    padding: "6px 8px",
    border: "1px solid var(--border)",
    borderRadius: 6,
    background: "var(--bg)",
    color: "var(--text-secondary)",
};

const sendBtnStyle: React.CSSProperties = {
    padding: "8px 18px",
    fontSize: 13,
    fontWeight: 500,
    background: "var(--primary)",
    color: "var(--text)",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
};

const profileHeaderStyle: React.CSSProperties = {
    display: "flex",
    gap: 12,
    alignItems: "flex-start",
    marginBottom: 16,
};

const linkedinLinkStyle: React.CSSProperties = {
    display: "block",
    fontSize: 12,
    color: "var(--text-secondary)",
    textDecoration: "none",
    padding: "6px 0",
    marginBottom: 12,
    borderBottom: "1px solid var(--border-light)",
};

const sectionStyle: React.CSSProperties = {
    marginBottom: 16,
};

const sectionHeadingStyle: React.CSSProperties = {
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text-secondary)",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
    marginTop: 0,
    marginBottom: 10,
};

const sectionTextStyle: React.CSSProperties = {
    margin: 0,
    fontSize: 13,
    color: "var(--text-secondary)",
    lineHeight: 1.6,
};

const backBtnStyle: React.CSSProperties = {
    padding: "10px 24px",
    fontSize: 14,
    fontWeight: 500,
    color: "var(--text)",
    background: "var(--primary)",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
};
