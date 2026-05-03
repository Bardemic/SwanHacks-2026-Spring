import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";
import { inputStyle, cardStyle, sectionHeader, btnPrimary, btnSecondary, labelStyle } from "./profileStyles";

interface ProfileData {
    bio: string | null;
    linkedinUrl: string | null;
    githubUrl: string | null;
    portfolioUrl: string | null;
    gpa: string | null;
    location: string | null;
}

export default function ProfileAbout({ profile }: { profile: ProfileData | null }) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const [isEditing, setIsEditing] = useState(false);

    const [bio, setBio] = useState(profile?.bio ?? "");
    const [location, setLocation] = useState(profile?.location ?? "");
    const [gpa, setGpa] = useState(profile?.gpa ?? "");
    const [linkedinUrl, setLinkedinUrl] = useState(profile?.linkedinUrl ?? "");
    const [githubUrl, setGithubUrl] = useState(profile?.githubUrl ?? "");
    const [portfolioUrl, setPortfolioUrl] = useState(profile?.portfolioUrl ?? "");

    const updateProfile = useMutation(
        trpc.user.updateProfile.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({
                    queryKey: trpc.user.getProfile.queryOptions().queryKey,
                });
                setIsEditing(false);
            },
        }),
    );

    const handleSave = () => {
        updateProfile.mutate({
            bio: bio || undefined,
            location: location || undefined,
            gpa: gpa || undefined,
            linkedinUrl: linkedinUrl || undefined,
            githubUrl: githubUrl || undefined,
            portfolioUrl: portfolioUrl || undefined,
        });
    };

    const handleEdit = () => {
        setBio(profile?.bio ?? "");
        setLocation(profile?.location ?? "");
        setGpa(profile?.gpa ?? "");
        setLinkedinUrl(profile?.linkedinUrl ?? "");
        setGithubUrl(profile?.githubUrl ?? "");
        setPortfolioUrl(profile?.portfolioUrl ?? "");
        setIsEditing(true);
    };

    const hasData = profile && (
        profile.bio || profile.location || profile.gpa ||
        profile.linkedinUrl || profile.githubUrl || profile.portfolioUrl
    );

    return (
        <div style={{ ...cardStyle, marginBottom: 24 }}>
            <div style={sectionHeader}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>About</h2>
                {!isEditing && (
                    <button onClick={handleEdit} style={btnSecondary}>
                        {hasData ? "Edit" : "Add details"}
                    </button>
                )}
            </div>

            {isEditing ? (
                <div>
                    <label style={labelStyle}>Bio</label>
                    <textarea
                        placeholder="Tell us about yourself..."
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        rows={3}
                        style={{ ...inputStyle, resize: "vertical" }}
                    />

                    <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
                        <div style={{ flex: 1 }}>
                            <label style={labelStyle}>Location</label>
                            <input
                                type="text"
                                placeholder="e.g. San Francisco, CA"
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                                style={inputStyle}
                            />
                        </div>
                        <div style={{ flex: 1 }}>
                            <label style={labelStyle}>GPA</label>
                            <input
                                type="text"
                                placeholder="e.g. 3.8/4.0"
                                value={gpa}
                                onChange={(e) => setGpa(e.target.value)}
                                style={inputStyle}
                            />
                        </div>
                    </div>

                    <label style={{ ...labelStyle, marginTop: 16 }}>LinkedIn URL</label>
                    <input
                        type="url"
                        placeholder="https://linkedin.com/in/..."
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                        style={inputStyle}
                    />

                    <label style={{ ...labelStyle, marginTop: 12 }}>GitHub URL</label>
                    <input
                        type="url"
                        placeholder="https://github.com/..."
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                        style={inputStyle}
                    />

                    <label style={{ ...labelStyle, marginTop: 12 }}>Portfolio URL</label>
                    <input
                        type="url"
                        placeholder="https://..."
                        value={portfolioUrl}
                        onChange={(e) => setPortfolioUrl(e.target.value)}
                        style={inputStyle}
                    />

                    <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                        <button
                            onClick={handleSave}
                            disabled={updateProfile.isPending}
                            style={btnPrimary}
                        >
                            {updateProfile.isPending ? "Saving..." : "Save"}
                        </button>
                        <button onClick={() => setIsEditing(false)} style={btnSecondary}>
                            Cancel
                        </button>
                    </div>
                </div>
            ) : hasData ? (
                <div>
                    {profile.bio && (
                        <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.5 }}>
                            {profile.bio}
                        </p>
                    )}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 13, color: "var(--text-secondary)" }}>
                        {profile.location && <span>{profile.location}</span>}
                        {profile.gpa && <span>GPA: {profile.gpa}</span>}
                    </div>
                    {(profile.linkedinUrl || profile.githubUrl || profile.portfolioUrl) && (
                        <div style={{ display: "flex", gap: 16, marginTop: 12, fontSize: 13 }}>
                            {profile.linkedinUrl && (
                                <a href={profile.linkedinUrl} target="_blank" rel="noreferrer" style={linkStyle}>
                                    LinkedIn
                                </a>
                            )}
                            {profile.githubUrl && (
                                <a href={profile.githubUrl} target="_blank" rel="noreferrer" style={linkStyle}>
                                    GitHub
                                </a>
                            )}
                            {profile.portfolioUrl && (
                                <a href={profile.portfolioUrl} target="_blank" rel="noreferrer" style={linkStyle}>
                                    Portfolio
                                </a>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
                    No details yet. Add your bio, links, and GPA.
                </p>
            )}
        </div>
    );
}

const linkStyle: React.CSSProperties = {
    color: "var(--text-secondary)",
    textDecoration: "underline",
    textUnderlineOffset: 3,
};
