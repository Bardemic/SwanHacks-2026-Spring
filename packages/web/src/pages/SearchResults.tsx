import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";
import { companies } from "../data/companies";

const LOGO_TOKEN = import.meta.env.VITE_LOGO_DEV_TOKEN || "";

function getLogoUrl(domain: string): string | null {
    if (!LOGO_TOKEN || !domain) return null;
    return `https://img.logo.dev/${domain}?token=${LOGO_TOKEN}&size=64`;
}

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

export default function SearchResults() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const trpc = useTRPC();

    const result = useQuery({
        ...trpc.search.getResult.queryOptions({ jobId: jobId! }),
        enabled: !!jobId,
        refetchInterval: (query) => {
            const d = query.state.data;
            if (d && (d.status === "completed" || d.status === "failed" || d.status === "not_found")) return false;
            return 1_500;
        },
    });

    const data = result.data;
    const isNotFound = data?.status === "not_found";
    const isPending = !data || data.status === "pending";
    const isLoading = data?.status === "loading";
    const isComplete = data?.status === "completed";
    const isFailed = data?.status === "failed";

    const query = data && data.status !== "not_found" ? data.query : null;

    const companyEntry = useMemo(
        () => query ? companies.find((c) => c.name.toLowerCase() === query.company.toLowerCase()) : null,
        [query],
    );
    const companyLogoUrl = companyEntry ? getLogoUrl(companyEntry.domain) : null;

    let people: LinkedInPerson[] = [];
    let progress = { loaded: 0, total: 0 };

    if (data?.status === "loading") {
        people = data.people;
        progress = data.progress;
    } else if (data?.status === "completed") {
        people = data.results;
        progress = { loaded: people.length, total: people.length };
    }

    const showResults = (isLoading || isComplete) && (people.length > 0 || isComplete);

    if (isNotFound) {
        return (
            <div style={pageStyle}>
                <button onClick={() => navigate("/")} style={backBtnStyle}>
                    &larr; Back to search
                </button>
                <div style={containerStyle}>
                    <p style={{ color: "var(--text-secondary)", fontSize: 15, textAlign: "center", margin: "40px 0" }}>
                        Search not found. It may have expired.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div style={pageStyle}>
            <button onClick={() => navigate("/")} style={backBtnStyle}>
                &larr; New search
            </button>

            {query && (
                <div style={queryHeaderStyle}>
                    <div style={queryRowStyle}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                            <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                            <path d="M6 12v5c0 1.1 2.7 3 6 3s6-1.9 6-3v-5" />
                        </svg>
                        <span style={queryLabelStyle}>{query.school}</span>
                    </div>
                    <CompanyRow name={query.company} logoUrl={companyLogoUrl} />
                    {query.keywords && (
                        <p style={keywordsStyle}>
                            {query.keywords}
                        </p>
                    )}
                </div>
            )}

            <div style={containerStyle}>
                {isPending && !isNotFound && (
                    <div style={statusContainerStyle}>
                        <div style={spinnerStyle} />
                        <p style={statusTextStyle}>
                            Connecting to LinkedIn... this may take 15-30 seconds
                        </p>
                    </div>
                )}

                {isLoading && progress.total > 0 && (
                    <div>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                            <span style={{ fontSize: 13, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={spinnerSmallStyle} />
                                Loading profiles...
                            </span>
                            <span style={{ fontSize: 13, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                                {progress.loaded} of {progress.total}
                            </span>
                        </div>
                        <div style={progressBarBgStyle}>
                            <div
                                style={{
                                    ...progressBarFillStyle,
                                    width: `${(progress.loaded / progress.total) * 100}%`,
                                }}
                            />
                        </div>
                    </div>
                )}

                {isLoading && progress.total === 0 && (
                    <div style={statusContainerStyle}>
                        <div style={spinnerStyle} />
                        <p style={statusTextStyle}>
                            Searching for people...
                        </p>
                    </div>
                )}

                {isFailed && (
                    <div style={{ textAlign: "center", padding: "32px 0" }}>
                        <p style={{ color: "#c0392b", fontSize: 14, margin: "0 0 16px" }}>
                            {data && "error" in data ? data.error : "Search failed"}
                        </p>
                        <button onClick={() => navigate("/")} style={retryBtnStyle}>
                            Try again
                        </button>
                    </div>
                )}

                {isComplete && people.length === 0 && (
                    <p style={{ color: "var(--text-secondary)", fontSize: 14, textAlign: "center", margin: "32px 0" }}>
                        No results found for that school + company combo.
                    </p>
                )}

                {showResults && people.length > 0 && (
                    <div>
                        {isComplete && (
                            <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12, marginTop: 0 }}>
                                Found {people.length} {people.length === 1 ? "person" : "people"}
                            </p>
                        )}

                        <div style={{ display: "flex", flexDirection: "column" }}>
                            {people.map((person, i) => (
                                <PersonCard
                                    key={person.profileUrl || i}
                                    person={person}
                                    onClick={() => navigate("/outreach", {
                                        state: { selectedPerson: person, people },
                                    })}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function CompanyRow({ name, logoUrl }: { name: string; logoUrl: string | null }) {
    const [imgError, setImgError] = useState(false);

    return (
        <div style={queryRowStyle}>
            {logoUrl && !imgError ? (
                <img
                    src={logoUrl}
                    alt=""
                    style={{ width: 16, height: 16, borderRadius: 3, objectFit: "contain", flexShrink: 0 }}
                    onError={() => setImgError(true)}
                />
            ) : (
                <div style={{
                    width: 16,
                    height: 16,
                    borderRadius: 3,
                    background: "var(--border-light)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 9,
                    color: "var(--text-muted)",
                    flexShrink: 0,
                    fontWeight: 600,
                }}>
                    {name[0]}
                </div>
            )}
            <span style={queryLabelStyle}>{name}</span>
        </div>
    );
}

function PersonCard({ person, onClick }: { person: LinkedInPerson; onClick: () => void }) {
    const [imgError, setImgError] = useState(false);
    const initials = person.name
        ? person.name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2)
        : "?";

    return (
        <div
            style={cardStyle}
            onClick={onClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}
        >
            <div style={{ display: "flex", gap: 14 }}>
                <div style={{ flexShrink: 0 }}>
                    {person.pfpUrl && !imgError ? (
                        <img
                            src={person.pfpUrl}
                            alt={person.name}
                            style={avatarImgStyle}
                            onError={() => setImgError(true)}
                        />
                    ) : (
                        <div style={avatarFallbackStyle}>{initials}</div>
                    )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <p style={nameStyle}>{person.name}</p>
                    </div>
                    {person.headline && (
                        <p style={headlineStyle}>{person.headline}</p>
                    )}
                    {person.location && (
                        <p style={locationStyle}>{person.location}</p>
                    )}
                    {person.about && (
                        <p style={aboutStyle}>
                            {person.about.length > 160
                                ? person.about.slice(0, 160) + "..."
                                : person.about}
                        </p>
                    )}
                </div>

                <div style={{ flexShrink: 0, display: "flex", alignItems: "flex-start", paddingTop: 2 }}>
                    <span style={writeMessageBtnStyle}>
                        Write message
                    </span>
                </div>
            </div>
        </div>
    );
}

const pageStyle: React.CSSProperties = {
};

const backBtnStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "6px 0",
    fontSize: 14,
    color: "var(--text-secondary)",
    background: "none",
    border: "none",
    cursor: "pointer",
    marginBottom: 16,
    fontFamily: "var(--font-sans)",
};

const queryHeaderStyle: React.CSSProperties = {
    marginBottom: 20,
    display: "flex",
    flexDirection: "column",
    gap: 6,
};

const queryRowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 8,
};

const queryLabelStyle: React.CSSProperties = {
    fontSize: 14,
    color: "var(--text-secondary)",
    fontWeight: 500,
};

const keywordsStyle: React.CSSProperties = {
    fontSize: 13,
    color: "var(--text-muted)",
    margin: 0,
    paddingLeft: 24,
};

const containerStyle: React.CSSProperties = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 28,
};

const statusContainerStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "20px 0",
};

const statusTextStyle: React.CSSProperties = {
    color: "var(--text-secondary)",
    fontSize: 14,
    margin: 0,
};

const spinnerStyle: React.CSSProperties = {
    width: 18,
    height: 18,
    border: "2px solid var(--border)",
    borderTopColor: "var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    flexShrink: 0,
};

const spinnerSmallStyle: React.CSSProperties = {
    width: 14,
    height: 14,
    border: "2px solid var(--border-light)",
    borderTopColor: "var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    flexShrink: 0,
};

const progressBarBgStyle: React.CSSProperties = {
    height: 4,
    background: "var(--border-light)",
    borderRadius: 2,
    overflow: "hidden",
};

const progressBarFillStyle: React.CSSProperties = {
    height: "100%",
    background: "var(--primary)",
    borderRadius: 2,
    transition: "width 0.4s ease",
};

const retryBtnStyle: React.CSSProperties = {
    padding: "8px 20px",
    fontSize: 14,
    fontWeight: 500,
    color: "var(--text)",
    background: "var(--primary)",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
};

const cardStyle: React.CSSProperties = {
    padding: "16px 0",
    borderBottom: "1px solid var(--border-light)",
    cursor: "pointer",
    borderRadius: 8,
    transition: "background 0.15s ease",
};

const avatarImgStyle: React.CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: "50%",
    objectFit: "cover",
};

const avatarFallbackStyle: React.CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: "50%",
    background: "var(--primary)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text)",
    flexShrink: 0,
};

const nameStyle: React.CSSProperties = {
    margin: 0,
    fontWeight: 600,
    fontSize: 14,
    color: "var(--text)",
};

const headlineStyle: React.CSSProperties = {
    margin: "2px 0 0",
    fontSize: 13,
    color: "var(--text-secondary)",
    lineHeight: 1.4,
};

const locationStyle: React.CSSProperties = {
    margin: "2px 0 0",
    fontSize: 12,
    color: "var(--text-muted)",
};

const aboutStyle: React.CSSProperties = {
    margin: "6px 0 0",
    fontSize: 12,
    color: "var(--text-secondary)",
    lineHeight: 1.5,
    fontStyle: "italic",
};

const writeMessageBtnStyle: React.CSSProperties = {
    fontSize: 12,
    color: "var(--text)",
    padding: "6px 12px",
    background: "var(--primary)",
    border: "none",
    borderRadius: 6,
    whiteSpace: "nowrap",
    fontWeight: 500,
};
