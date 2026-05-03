import { NavLink, Outlet } from "react-router-dom";
import { authClient } from "../lib/auth";

export default function Sidebar() {
    const { data: session } = authClient.useSession();
    const user = session?.user;

    const initials = user?.name
        ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
        : "?";

    return (
        <div style={{ display: "flex", minHeight: "100vh" }}>
            <nav style={{
                width: 220,
                background: "var(--surface)",
                borderRight: "1px solid var(--border)",
                padding: "24px 0",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
            }}>
                <div>
                    <div style={{ padding: "0 20px", marginBottom: 32 }}>
                        <span style={{
                            fontFamily: "var(--font-heading)",
                            fontSize: 22,
                            fontWeight: 400,
                        }}>
                            Lorem
                        </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <SidebarLink to="/" label="Home" />
                        <SidebarLink to="/profile" label="Profile" />
                        <SidebarLink to="/analytics" label="Analytics" />
                    </div>
                </div>

                <div style={{
                    padding: "0 20px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                }}>
                    <div style={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        background: "var(--primary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text)",
                        flexShrink: 0,
                    }}>
                        {initials}
                    </div>
                    <span style={{
                        fontSize: 13,
                        color: "var(--text-secondary)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}>
                        {user?.name}
                    </span>
                </div>
            </nav>

            <main style={{ flex: 1, padding: 40 }}>
                <Outlet />
            </main>
        </div>
    );
}

function SidebarLink({ to, label }: { to: string; label: string }) {
    return (
        <NavLink
            to={to}
            end={to === "/"}
            style={({ isActive }) => ({
                display: "block",
                padding: "10px 20px",
                textDecoration: "none",
                fontSize: 14,
                color: isActive ? "var(--text)" : "var(--text-secondary)",
                fontWeight: isActive ? 500 : 400,
                backgroundColor: isActive ? "var(--border-light)" : "transparent",
                borderRight: isActive ? "2px solid var(--primary)" : "2px solid transparent",
            })}
        >
            {label}
        </NavLink>
    );
}
