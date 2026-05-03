import { authClient } from "../lib/auth";

export default function Profile() {
    const { data: session } = authClient.useSession();
    const user = session?.user;

    const initials = user?.name
        ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
        : "?";

    return (
        <div>
            <h1 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 32,
                fontWeight: 400,
                marginTop: 0,
                marginBottom: 32,
            }}>
                Profile
            </h1>

            <div style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 28,
                maxWidth: 480,
            }}>
                <div style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    marginBottom: 24,
                }}>
                    <div style={{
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
                    }}>
                        {initials}
                    </div>
                    <div>
                        <p style={{ margin: 0, fontWeight: 500, fontSize: 16 }}>
                            {user?.name}
                        </p>
                        <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)", marginTop: 2 }}>
                            {user?.email}
                        </p>
                    </div>
                </div>

                <div style={{
                    borderTop: "1px solid var(--border)",
                    paddingTop: 20,
                }}>
                    <button
                        onClick={() => authClient.signOut()}
                        style={{
                            padding: "10px 24px",
                            fontSize: 14,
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
        </div>
    );
}
