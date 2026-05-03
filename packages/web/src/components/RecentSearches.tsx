import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";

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

interface RecentSearch {
    id: string;
    school: string;
    company: string;
    keywords: string;
    createdAt: string;
    people: LinkedInPerson[];
}

export default function RecentSearches() {
    const trpc = useTRPC();
    const navigate = useNavigate();

    const { data: searches, isLoading } = useQuery(
        trpc.search.getRecentSearches.queryOptions(),
    );

    if (isLoading || !searches || searches.length === 0) return null;

    const allPeople: Array<{ person: LinkedInPerson; search: RecentSearch }> = [];
    const seenUrls = new Set<string>();

    for (const search of searches as RecentSearch[]) {
        for (const person of search.people) {
            if (person.profileUrl && !seenUrls.has(person.profileUrl)) {
                seenUrls.add(person.profileUrl);
                allPeople.push({ person, search });
            }
        }
    }

    if (allPeople.length === 0) return null;

    const displayed = allPeople.slice(0, 8);

    return (
        <div style={containerStyle}>
            <h3 style={headingStyle}>Recently searched</h3>

            <div style={gridStyle}>
                {displayed.map(({ person, search }) => (
                    <PersonCard
                        key={person.profileUrl}
                        person={person}
                        company={search.company}
                        onClick={() => navigate("/outreach", {
                            state: { selectedPerson: person, people: search.people },
                        })}
                    />
                ))}
            </div>
        </div>
    );
}

function PersonCard({ person, company, onClick }: {
    person: LinkedInPerson;
    company: string;
    onClick: () => void;
}) {
    const [imgError, setImgError] = useState(false);
    const initials = person.name
        ? person.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
        : "?";

    return (
        <div style={cardStyle} onClick={onClick} role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}
        >
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                {person.pfpUrl && !imgError ? (
                    <img
                        src={person.pfpUrl}
                        alt={person.name}
                        style={avatarStyle}
                        onError={() => setImgError(true)}
                    />
                ) : (
                    <div style={avatarFallbackStyle}>{initials}</div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                    <p style={nameStyle}>{person.name}</p>
                    <p style={companyStyle}>{company}</p>
                </div>
            </div>
            {person.headline && (
                <p style={headlineStyle}>
                    {person.headline.length > 60
                        ? person.headline.slice(0, 60) + "..."
                        : person.headline}
                </p>
            )}
            <span style={actionStyle}>Write message</span>
        </div>
    );
}

const containerStyle: React.CSSProperties = {
    marginTop: 32,
};

const headingStyle: React.CSSProperties = {
    fontFamily: "var(--font-heading)",
    fontSize: 20,
    fontWeight: 400,
    marginTop: 0,
    marginBottom: 16,
};

const gridStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
    gap: 12,
};

const cardStyle: React.CSSProperties = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 16,
    cursor: "pointer",
    transition: "border-color 0.15s ease",
    display: "flex",
    flexDirection: "column",
};

const avatarStyle: React.CSSProperties = {
    width: 36,
    height: 36,
    borderRadius: "50%",
    objectFit: "cover",
    flexShrink: 0,
};

const avatarFallbackStyle: React.CSSProperties = {
    width: 36,
    height: 36,
    borderRadius: "50%",
    background: "var(--primary)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 12,
    fontWeight: 600,
    color: "var(--text)",
    flexShrink: 0,
};

const nameStyle: React.CSSProperties = {
    margin: 0,
    fontWeight: 600,
    fontSize: 13,
    color: "var(--text)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
};

const companyStyle: React.CSSProperties = {
    margin: 0,
    fontSize: 12,
    color: "var(--text-muted)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
};

const headlineStyle: React.CSSProperties = {
    margin: "0 0 10px",
    fontSize: 12,
    color: "var(--text-secondary)",
    lineHeight: 1.4,
    flex: 1,
};

const actionStyle: React.CSSProperties = {
    fontSize: 12,
    color: "var(--text)",
    padding: "5px 10px",
    background: "var(--primary)",
    borderRadius: 6,
    fontWeight: 500,
    textAlign: "center",
    marginTop: "auto",
};
