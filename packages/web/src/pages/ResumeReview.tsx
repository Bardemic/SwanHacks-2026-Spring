import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTRPC } from "../lib/trpc";

interface ParsedResume {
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
    projects: {
        name: string;
        description?: string;
        technologies?: string;
        url?: string;
    }[];
    skills: string[];
}

interface ApprovedData {
    education: { school: string; degree: string | null; fieldOfStudy: string | null }[];
    experience: { company: string; title: string }[];
    projects: { name: string }[];
    skills: { name: string }[];
}

export default function ResumeReview() {
    const trpc = useTRPC();
    const navigate = useNavigate();

    const resumeQuery = useQuery(trpc.resume.getResume.queryOptions());
    const approvedQuery = useQuery(trpc.resume.getApproved.queryOptions());

    const parsedData = resumeQuery.data?.parsedData as ParsedResume | null;
    const approved = approvedQuery.data ?? { education: [], experience: [], projects: [], skills: [] };

    if (resumeQuery.isLoading) {
        return <div style={{ color: "var(--text-secondary)", marginTop: 40 }}>Loading...</div>;
    }

    if (!parsedData) {
        return (
            <div style={{ marginTop: 40 }}>
                <p style={{ color: "var(--text-secondary)" }}>No parsed resume data found.</p>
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
                Review your resume
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 15, marginTop: 0, marginBottom: 32 }}>
                Approve items to add them to your profile.
            </p>

            <SuggestionsReview parsedData={parsedData} approved={approved} />
        </div>
    );
}


function SuggestionsReview({ parsedData, approved }: { parsedData: ParsedResume; approved: ApprovedData }) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const navigate = useNavigate();

    const approveEdu = useMutation(
        trpc.resume.approveEducation.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveExp = useMutation(
        trpc.resume.approveExperience.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveProj = useMutation(
        trpc.resume.approveProject.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveSkill = useMutation(
        trpc.resume.approveSkill.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );
    const approveAllSkills = useMutation(
        trpc.resume.approveAllSkills.mutationOptions({
            onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.resume.getApproved.queryKey() }),
        }),
    );

    const approvedSchools = new Set(approved.education.map((e) => e.school));
    const approvedCompanies = new Set(approved.experience.map((e) => `${e.company}::${e.title}`));
    const approvedProjectNames = new Set(approved.projects.map((p) => p.name));
    const approvedSkillNames = new Set(approved.skills.map((s) => s.name));

    const pendingEdu = parsedData.education.filter((e) => !approvedSchools.has(e.school));
    const pendingExp = parsedData.experience.filter((e) => !approvedCompanies.has(`${e.company}::${e.title}`));
    const pendingProj = parsedData.projects.filter((p) => !approvedProjectNames.has(p.name));
    const pendingSkills = parsedData.skills.filter((s) => !approvedSkillNames.has(s));

    const nothingPending = pendingEdu.length === 0 && pendingExp.length === 0 && pendingProj.length === 0 && pendingSkills.length === 0;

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
                    All items from your resume have been reviewed.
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
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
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

            {pendingProj.length > 0 && (
                <SuggestionSection title="Projects">
                    {pendingProj.map((proj, i) => (
                        <SuggestionCard
                            key={`proj-${i}`}
                            onApprove={() => approveProj.mutate(proj)}
                            loading={approveProj.isPending}
                        >
                            <p style={{ margin: 0, fontWeight: 500, fontSize: 15 }}>{proj.name}</p>
                            {proj.technologies && (
                                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                                    {proj.technologies}
                                </p>
                            )}
                            {proj.description && (
                                <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--text-secondary)", whiteSpace: "pre-line", lineHeight: 1.5 }}>
                                    {proj.description}
                                </p>
                            )}
                            {proj.url && proj.url !== "null" && (
                                <a href={proj.url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4, display: "inline-block" }}>
                                    {proj.url}
                                </a>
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
