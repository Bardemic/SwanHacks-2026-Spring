import { useState } from "react";
import { authClient } from "../lib/auth";

export default function AuthForm() {
    const [mode, setMode] = useState<"login" | "signup">("login");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            if (mode === "signup") {
                const result = await authClient.signUp.email({
                    email,
                    password,
                    name,
                });
                if (result.error) {
                    setError(result.error.message ?? "Sign up failed");
                }
            } else {
                const result = await authClient.signIn.email({
                    email,
                    password,
                });
                if (result.error) {
                    setError(result.error.message ?? "Login failed");
                }
            }
        } catch {
            setError("Something went wrong");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div style={{ minHeight: "100vh", background: "var(--bg)" }}>
            <nav style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "20px 32px",
            }}>
                <span style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: 22,
                    fontWeight: 400,
                }}>
                    Lorem
                </span>
            </nav>

            <div style={{ maxWidth: 400, margin: "40px auto", padding: "0 24px" }}>
                <h1 style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: 40,
                    fontWeight: 400,
                    lineHeight: 1.15,
                    marginBottom: 12,
                }}>
                    {mode === "login"
                        ? "Meaningful outreach,\nmade simple."
                        : "Get started\nwith Lorem."}
                </h1>
                <p style={{
                    color: "var(--text-secondary)",
                    fontSize: 15,
                    marginBottom: 32,
                }}>
                    {mode === "login" ? "Sign in to continue" : "Create your account"}
                </p>

                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    {mode === "signup" && (
                        <div style={fieldWrapperStyle}>
                            <label style={labelStyle}>Name</label>
                            <input
                                type="text"
                                placeholder="Your name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                                style={inputStyle}
                            />
                        </div>
                    )}
                    <div style={fieldWrapperStyle}>
                        <label style={labelStyle}>Email</label>
                        <input
                            type="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            style={inputStyle}
                        />
                    </div>
                    <div style={fieldWrapperStyle}>
                        <label style={labelStyle}>Password</label>
                        <input
                            type="password"
                            placeholder="••••••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={8}
                            style={inputStyle}
                        />
                    </div>

                    {error && <p style={{ color: "#c0392b", margin: 0, fontSize: 14 }}>{error}</p>}

                    <button type="submit" disabled={loading} style={buttonStyle}>
                        {loading ? "..." : mode === "login" ? "Sign in" : "Sign up"}
                    </button>
                </form>

                {mode === "login" && (
                    <p style={{ textAlign: "center", marginTop: 16 }}>
                        <button
                            type="button"
                            onClick={() => {}}
                            style={linkStyle}
                        >
                            Forgot password?
                        </button>
                    </p>
                )}

                <p style={{ marginTop: 24, fontSize: 14, textAlign: "center", color: "var(--text-secondary)" }}>
                    {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
                    <button
                        type="button"
                        onClick={() => {
                            setMode(mode === "login" ? "signup" : "login");
                            setError("");
                        }}
                        style={linkStyle}
                    >
                        {mode === "login" ? "Sign up" : "Sign in"}
                    </button>
                </p>
            </div>
        </div>
    );
}

const fieldWrapperStyle: React.CSSProperties = {
    border: "1px solid var(--border)",
    borderRadius: 8,
    padding: "8px 14px",
    background: "var(--surface)",
};

const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 12,
    color: "var(--text-secondary)",
    marginBottom: 2,
};

const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: 0,
    fontSize: 15,
    border: "none",
    outline: "none",
    background: "transparent",
    color: "var(--text)",
};

const buttonStyle: React.CSSProperties = {
    padding: "14px 24px",
    fontSize: 15,
    fontWeight: 500,
    background: "var(--primary)",
    color: "var(--text)",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
    marginTop: 4,
};

const linkStyle: React.CSSProperties = {
    background: "none",
    border: "none",
    color: "var(--text-secondary)",
    cursor: "pointer",
    padding: 0,
    fontSize: 14,
    textDecoration: "underline",
    textUnderlineOffset: 3,
};
