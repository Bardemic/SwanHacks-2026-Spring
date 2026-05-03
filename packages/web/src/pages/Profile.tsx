import { useQuery } from "@tanstack/react-query";
import { authClient } from "../lib/auth";
import { useTRPC } from "../lib/trpc";
import ProfileAbout from "../components/ProfileAbout";
import EducationSection from "../components/EducationSection";
import ExperienceSection from "../components/ExperienceSection";
import ProjectsSection from "../components/ProjectsSection";
import ResumeCard from "../components/ResumeCard";
import LinkedInCard from "../components/LinkedInCard";
import ExtensionCard from "../components/ExtensionCard";

export default function Profile() {
    const { data: session } = authClient.useSession();
    const user = session?.user;
    const trpc = useTRPC();

    const { data, isLoading } = useQuery(trpc.user.getProfile.queryOptions());

    const initials = user?.name
        ? user.name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2)
        : "?";

    if (isLoading) {
        return (
            <div style={{ color: "var(--text-secondary)", marginTop: 40 }}>
                Loading profile...
            </div>
        );
    }

    return (
        <div style={{ maxWidth: 640 }}>
            <h1
                style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: 32,
                    fontWeight: 400,
                    marginTop: 0,
                    marginBottom: 32,
                }}
            >
                Profile
            </h1>

            <div
                style={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    padding: 28,
                    marginBottom: 24,
                }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 16,
                        marginBottom: 16,
                    }}
                >
                    <div
                        style={{
                            width: 48,
                            height: 48,
                            borderRadius: "50%",
                            background: "var(--primary)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 16,
                            fontWeight: 600,
                            color: "var(--text)",
                            flexShrink: 0,
                        }}
                    >
                        {initials}
                    </div>
                    <div>
                        <p style={{ margin: 0, fontWeight: 500, fontSize: 16 }}>
                            {user?.name}
                        </p>
                        <p
                            style={{
                                margin: 0,
                                fontSize: 14,
                                color: "var(--text-secondary)",
                                marginTop: 2,
                            }}
                        >
                            {user?.email}
                        </p>
                    </div>
                </div>
                <div style={{ borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                    <button
                        onClick={() => authClient.signOut()}
                        style={{
                            padding: "8px 20px",
                            fontSize: 13,
                            fontWeight: 500,
                            background: "none",
                            color: "var(--text)",
                            border: "1px solid var(--border)",
                            borderRadius: 8,
                            cursor: "pointer",
                        }}
                    >
                        Log out
                    </button>
                </div>
            </div>

            <ResumeCard />
            <LinkedInCard linkedinUrl={data?.profile?.linkedinUrl ?? null} />
            <ExtensionCard />
            <ProfileAbout profile={data?.profile ?? null} />
            <EducationSection items={data?.education ?? []} />
            <ExperienceSection items={data?.experience ?? []} />
            <ProjectsSection items={data?.projects ?? []} />
        </div>
    );
}
