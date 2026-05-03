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
        <div style={{ maxWidth: 360, margin: "80px auto", padding: 24 }}>
            <h1>Lorem</h1>
            <h2>{mode === "login" ? "Log in" : "Sign up"}</h2>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {mode === "signup" && (
                    <input
                        type="text"
                        placeholder="Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        style={inputStyle}
                    />
                )}
                <input
                    type="email"
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    style={inputStyle}
                />
                <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    style={inputStyle}
                />

                {error && <p style={{ color: "red", margin: 0 }}>{error}</p>}

                <button type="submit" disabled={loading} style={buttonStyle}>
                    {loading ? "..." : mode === "login" ? "Log in" : "Sign up"}
                </button>
            </form>

            <p style={{ marginTop: 16, fontSize: 14 }}>
                {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                    type="button"
                    onClick={() => {
                        setMode(mode === "login" ? "signup" : "login");
                        setError("");
                    }}
                    style={{ background: "none", border: "none", color: "#0066cc", cursor: "pointer", padding: 0, font: "inherit" }}
                >
                    {mode === "login" ? "Sign up" : "Log in"}
                </button>
            </p>
        </div>
    );
}

const inputStyle: React.CSSProperties = {
    padding: "8px 12px",
    fontSize: 14,
    border: "1px solid #ccc",
    borderRadius: 4,
};

const buttonStyle: React.CSSProperties = {
    padding: "10px 16px",
    fontSize: 14,
    background: "#111",
    color: "#fff",
    border: "none",
    borderRadius: 4,
    cursor: "pointer",
};
