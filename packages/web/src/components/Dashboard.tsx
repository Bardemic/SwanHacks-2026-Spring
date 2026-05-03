import { authClient } from "../lib/auth";

export default function Dashboard() {
    const { data: session } = authClient.useSession();
    const user = session?.user;

    return (
        <div style={{ maxWidth: 600, margin: "40px auto", padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h1>Lorem</h1>
                <button
                    onClick={() => authClient.signOut()}
                    style={{
                        padding: "8px 16px",
                        fontSize: 14,
                        background: "none",
                        border: "1px solid #ccc",
                        borderRadius: 4,
                        cursor: "pointer",
                    }}
                >
                    Sign out
                </button>
            </div>

            <hr style={{ border: "none", borderTop: "1px solid #eee", margin: "16px 0" }} />

            <p style={{ fontSize: 14, color: "#666" }}>
                Signed in as <strong>{user?.name}</strong> ({user?.email})
            </p>

            <div style={{ marginTop: 24, padding: 24, border: "1px solid #eee", borderRadius: 8 }}>
                <h3 style={{ marginTop: 0 }}>Dashboard</h3>
                <p style={{ color: "#666", fontSize: 14 }}>
                    Your profile and outreach tools will appear here.
                </p>
            </div>
        </div>
    );
}
