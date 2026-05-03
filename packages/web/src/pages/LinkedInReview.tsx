import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTRPC } from "../lib/trpc";

interface LinkedInAnalysis {
    suggestions: {
        about?: string;
        education: {
            school: string;
            degree?: string;
            fieldOfStudy?: string;
            startYear?: string;
            endYear?: string;
        }[];
        experience: {
            company: string;
            title: string;
            description?: string;
            startDate?: string;
            endDate?: string;
            isCurrent?: boolean;
        }[];
        skills: string[];
    };
    recommendations: {
        category: "about" | "headline" | "experience" | "education" | "general";
        title: string;
        description: string;
        priority: "high" | "medium" | "low";
    }[];
}

interface ApprovedData {
    education: { school: string; degree: string | null; fieldOfStudy: string | null }[];
    experience: { company: string; title: string }[];
    projects: { name: string }[];
    skills: { name: string }[];
}

export default function LinkedInReview() {
    const trpc = useTRPC();
    const navigate = useNavigate();

    const importQuery = useQuery(trpc.linkedin.getImport.queryOptions());
    const approvedQuery = useQuery(trpc.resume.getApproved.queryOptions());
    const profileQuery = useQuery(trpc.user.getProfile.queryOptions());

    const analysis = importQuery.data?.analysis as LinkedInAnalysis | null;
    const approved = approvedQuery.data ?? { education: [], experience: [], projects: [], skills: [] };
    const profileBio = profileQuery.data?.profile?.bio;

    if (importQuery.isLoading) {
        return <div style={{ color: "var(--text-secondary)", marginTop: 40 }}>Loading...</div>;
    }

    if (!analysis) {
        return (
            <div style={{ marginTop: 40 }}>
                <p style={{ color: "var(--text-secondary)" }}>No LinkedIn analysis found.</p>
                <button onClick={() => navigate("/profile")} style={linkButtonStyle}>
                    Back to profile
                </button>
            </div>
        );
    }

    return (
        <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                <button onClick={() => navigate("/profile")} style={linkButtonStyle}>
                    &larr; Back to profile
                </button>
            </div>
            <h1 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 32,
                fontWeight: 400,
                marginTop: 8,
                marginBottom: 8,
            }}>
                LinkedIn Review
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 15, marginTop: 0, marginBottom: 32 }}>
                Import items to your profile and see recommendations for your LinkedIn.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
                <SuggestionsSection
                    analysis={analysis}
                    approved={approved}
                    profileBio={profileBio ?? null}
                />
                {analysis.recommendations.length > 0 && (
                    <RecommendationsSection recommendations={analysis.recommendations} />
                )}
            </div>
        </div>
    );
}


function SuggestionsSection({
    analysis,
    approved,
    profileBio,
}: {
    analysis: LinkedInAnalysis;
    approved: ApprovedData;
    profileBio: string | null;
}) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const navigate = useNavigate();

    const approveAbout = useMutation(
        trpc.linkedin.approveAbout.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: trpc.user.getProfile.queryKey() });
            },
        }),
    );
    const approveEdu = useMutation(
        trpc.linkedin.approveEducation.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveExp = useMutation(
        trpc.linkedin.approveExperience.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveSkill = useMutation(
        trpc.linkedin.approveSkill.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveAllSkills = useMutation(
        trpc.linkedin.approveAllSkills.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );

    const approvedSchools = new Set(approved.education.map((e) => e.school));
    const approvedCompanies = new Set(approved.experience.map((e) => `${e.company}::${e.title}`));
    const approvedSkillNames = new Set(approved.skills.map((s) => s.name));

    const suggestions = analysis.suggestions;
    const pendingEdu = suggestions.education.filter((e) => !approvedSchools.has(e.school));
    const pendingExp = suggestions.experience.filter((e) => !approvedCompanies.has(`${e.company}::${e.title}`));
    const pendingSkills = suggestions.skills.filter((s) => !approvedSkillNames.has(s));
    const showAbout = suggestions.about && !profileBio;

    const nothingPending = !showAbout && pendingEdu.length === 0 && pendingExp.length === 0 && pendingSkills.length === 0;

    if (nothingPending) {
        return (
            <div style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: "40px 28px",
                textAlign: "center",
            }}>
                <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "0 0 20px" }}>
                    All suggestions from your LinkedIn have been reviewed.
                </p>
                <button
                    onClick={() => navigate("/profile")}
                    style={{
                        padding: "10px 24px",
                        fontSize: 14,
                        fontWeight: 500,
                        background: "var(--primary)",
                        color: "var(--text)",
                        border: "none",
                        borderRadius: 8,
                        cursor: "pointer",
                    }}
                >
                    Back to profile
                </button>
            </div>
        );
    }

    return (
        <div>
            <h2 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 24,
                fontWeight: 400,
                margin: "0 0 16px",
            }}>
                Add to your profile
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {showAbout && (
                    <SuggestionSection title="About / Bio">
                        <SuggestionCard
                            onApprove={() => approveAbout.mutate({ bio: suggestions.about! })}
                            loading={approveAbout.isPending}
                        >
                            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-line" }}>
                                {suggestions.about}
                            </p>
                        </SuggestionCard>
                    </SuggestionSection>
                )}

                {pendingEdu.length > 0 && (
                    <SuggestionSection title="Education">
                        {pendingEdu.map((edu, i) => (
                            <SuggestionCard
                                key={`edu-${i}`}
                                onApprove={() => approveEdu.mutate(edu)}
                                loading={approveEdu.isPending}
                            >
                                <p style={{ margin: 0, fontWeight: 500, fontSize: 15 }}>{edu.school}</p>
                                {(edu.degree || edu.fieldOfStudy) && (
                                    <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
                                        {[edu.degree, edu.fieldOfStudy].filter(Boolean).join(" — ")}
                                    </p>
                                )}
                                {(edu.startYear || edu.endYear) && (
                                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                                        {[edu.startYear, edu.endYear].filter(Boolean).join(" – ")}
                                    </p>
                                )}
                            </SuggestionCard>
                        ))}
                    </SuggestionSection>
                )}

                {pendingExp.length > 0 && (
                    <SuggestionSection title="Experience">
                        {pendingExp.map((exp, i) => (
                            <SuggestionCard
                                key={`exp-${i}`}
                                onApprove={() => approveExp.mutate({ ...exp, isCurrent: exp.isCurrent ?? false })}
                                loading={approveExp.isPending}
                            >
                                <p style={{ margin: 0, fontWeight: 500, fontSize: 15 }}>{exp.title}</p>
                                <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
                                    {exp.company}
                                    {exp.isCurrent && <span style={{ marginLeft: 8, fontSize: 12, color: "var(--primary-hover)" }}>(Current)</span>}
                                </p>
                                {(exp.startDate || exp.endDate) && (
                                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                                        {[exp.startDate, exp.endDate ?? "Present"].filter(Boolean).join(" – ")}
                                    </p>
                                )}
                                {exp.description && (
                                    <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--text-secondary)", whiteSpace: "pre-line", lineHeight: 1.5 }}>
                                        {exp.description}
                                    </p>
                                )}
                            </SuggestionCard>
                        ))}
                    </SuggestionSection>
                )}

                {pendingSkills.length > 0 && (
                    <SuggestionSection
                        title="Skills"
                        action={
                            <button
                                onClick={() => approveAllSkills.mutate({ names: pendingSkills })}
                                disabled={approveAllSkills.isPending}
                                style={actionLinkStyle}
                            >
                                {approveAllSkills.isPending ? "Adding..." : "Approve all"}
                            </button>
                        }
                    >
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {pendingSkills.map((name) => (
                                <button
                                    key={name}
                                    onClick={() => approveSkill.mutate({ name })}
                                    disabled={approveSkill.isPending}
                                    style={{
                                        padding: "6px 14px",
                                        fontSize: 13,
                                        background: "var(--bg)",
                                        color: "var(--text)",
                                        border: "1px solid var(--border)",
                                        borderRadius: 20,
                                        cursor: "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                    }}
                                >
                                    {name}
                                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>+</span>
                                </button>
                            ))}
                        </div>
                    </SuggestionSection>
                )}
            </div>
        </div>
    );
}


function RecommendationsSection({
    recommendations,
}: {
    recommendations: LinkedInAnalysis["recommendations"];
}) {
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    const sorted = [...recommendations].sort(
        (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority],
    );

    const categoryLabels: Record<string, string> = {
        about: "About Section",
        headline: "Headline",
        experience: "Experience",
        education: "Education",
        general: "General",
    };

    const priorityColors: Record<string, { bg: string; text: string; border: string }> = {
        high: { bg: "#FFF5F5", text: "#C53030", border: "#FED7D7" },
        medium: { bg: "#FFFAF0", text: "#C05621", border: "#FEEBC8" },
        low: { bg: "#F0FFF4", text: "#276749", border: "#C6F6D5" },
    };

    return (
        <div>
            <h2 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 24,
                fontWeight: 400,
                margin: "0 0 16px",
            }}>
                LinkedIn Recommendations
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, marginTop: 0, marginBottom: 20 }}>
                Tips to improve your LinkedIn profile for cold outreach.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {sorted.map((rec, i) => {
                    const colors = priorityColors[rec.priority];
                    return (
                        <div
                            key={i}
                            style={{
                                background: "var(--surface)",
                                border: "1px solid var(--border)",
                                borderRadius: 10,
                                padding: 20,
                            }}
                        >
                            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                                <span style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    padding: "2px 8px",
                                    borderRadius: 4,
                                    background: colors.bg,
                                    color: colors.text,
                                    border: `1px solid ${colors.border}`,
                                    textTransform: "uppercase",
                                    letterSpacing: "0.5px",
                                }}>
                                    {rec.priority}
                                </span>
                                <span style={{
                                    fontSize: 12,
                                    color: "var(--text-muted)",
                                    fontWeight: 500,
                                }}>
                                    {categoryLabels[rec.category] || rec.category}
                                </span>
                            </div>
                            <p style={{
                                margin: 0,
                                fontWeight: 500,
                                fontSize: 15,
                                marginBottom: 6,
                            }}>
                                {rec.title}
                            </p>
                            <p style={{
                                margin: 0,
                                fontSize: 14,
                                color: "var(--text-secondary)",
                                lineHeight: 1.6,
                            }}>
                                {rec.description}
                            </p>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}


function SuggestionSection({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
    return (
        <div style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            padding: 28,
        }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 20, fontWeight: 400, margin: 0 }}>
                    {title}
                </h3>
                {action}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {children}
            </div>
        </div>
    );
}

function SuggestionCard({ children, onApprove, loading }: { children: React.ReactNode; onApprove: () => void; loading: boolean }) {
    return (
        <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
            padding: 16,
            border: "1px solid var(--border)",
            borderRadius: 8,
            background: "var(--bg)",
        }}>
            <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
            <button
                onClick={onApprove}
                disabled={loading}
                style={{
                    padding: "8px 16px",
                    fontSize: 13,
                    fontWeight: 500,
                    background: "var(--primary)",
                    color: "var(--text)",
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    flexShrink: 0,
                }}
            >
                Approve
            </button>
        </div>
    );
}


const linkButtonStyle: React.CSSProperties = {
    background: "none",
    border: "none",
    color: "var(--text-secondary)",
    cursor: "pointer",
    padding: 0,
    fontSize: 14,
};

const actionLinkStyle: React.CSSProperties = {
    background: "none",
    border: "none",
    color: "var(--text-secondary)",
    cursor: "pointer",
    padding: 0,
    fontSize: 13,
    textDecoration: "underline",
    textUnderlineOffset: 3,
};
