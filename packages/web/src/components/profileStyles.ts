import type { CSSProperties } from "react";

export const inputStyle: CSSProperties = {
    width: "100%",
    padding: "10px 14px",
    fontSize: 14,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--surface)",
    color: "var(--text)",
    outline: "none",
    boxSizing: "border-box",
};

export const cardStyle: CSSProperties = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 28,
};

export const sectionHeader: CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
};

export const btnPrimary: CSSProperties = {
    padding: "8px 20px",
    fontSize: 13,
    fontWeight: 500,
    background: "var(--primary)",
    color: "var(--text)",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
};

export const btnSecondary: CSSProperties = {
    padding: "8px 20px",
    fontSize: 13,
    fontWeight: 500,
    background: "none",
    color: "var(--text)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    cursor: "pointer",
};

export const btnDanger: CSSProperties = {
    padding: "4px 12px",
    fontSize: 12,
    fontWeight: 500,
    background: "none",
    color: "#c0392b",
    border: "1px solid #e8c4c0",
    borderRadius: 6,
    cursor: "pointer",
};

export const itemCard: CSSProperties = {
    padding: "16px 0",
    borderBottom: "1px solid var(--border-light)",
};

export const labelStyle: CSSProperties = {
    display: "block",
    fontSize: 12,
    fontWeight: 500,
    color: "var(--text-secondary)",
    marginBottom: 4,
    marginTop: 0,
};
