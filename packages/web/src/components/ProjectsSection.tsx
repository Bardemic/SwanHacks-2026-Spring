import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";
import { inputStyle, cardStyle, sectionHeader, btnPrimary, btnSecondary, btnDanger, itemCard } from "./profileStyles";

interface Project {
    id: string;
    name: string;
    description: string | null;
    url: string | null;
    technologies: string | null;
}

interface FormData {
    name: string;
    description: string;
    url: string;
    technologies: string;
}

const emptyForm: FormData = { name: "", description: "", url: "", technologies: "" };

export default function ProjectsSection({ items }: { items: Project[] }) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const [isAdding, setIsAdding] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<FormData>(emptyForm);

    const profileKey = trpc.user.getProfile.queryOptions().queryKey;

    const addMutation = useMutation(
        trpc.user.addProject.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
                setIsAdding(false);
                setForm(emptyForm);
            },
        }),
    );

    const updateMutation = useMutation(
        trpc.user.updateProject.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
                setEditingId(null);
                setForm(emptyForm);
            },
        }),
    );

    const deleteMutation = useMutation(
        trpc.user.deleteProject.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
            },
        }),
    );

    const handleAdd = () => {
        setEditingId(null);
        setForm(emptyForm);
        setIsAdding(true);
    };

    const handleEdit = (item: Project) => {
        setIsAdding(false);
        setEditingId(item.id);
        setForm({
            name: item.name,
            description: item.description ?? "",
            url: item.url ?? "",
            technologies: item.technologies ?? "",
        });
    };

    const handleSave = () => {
        if (!form.name.trim()) return;
        const data = {
            name: form.name,
            description: form.description || undefined,
            url: form.url || undefined,
            technologies: form.technologies || undefined,
        };

        if (editingId) {
            updateMutation.mutate({ id: editingId, ...data });
        } else {
            addMutation.mutate(data);
        }
    };

    const handleCancel = () => {
        setIsAdding(false);
        setEditingId(null);
        setForm(emptyForm);
    };

    const isSaving = addMutation.isPending || updateMutation.isPending;

    const renderForm = () => (
        <div style={{ marginBottom: 16 }}>
            <input
                type="text"
                placeholder="Project name *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={{ ...inputStyle, marginBottom: 8 }}
            />
            <textarea
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
                style={{ ...inputStyle, resize: "vertical", marginBottom: 8 }}
            />
            <input
                type="url"
                placeholder="URL (e.g. GitHub repo or live demo)"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                style={{ ...inputStyle, marginBottom: 8 }}
            />
            <input
                type="text"
                placeholder="Technologies (e.g. React, Python, AWS)"
                value={form.technologies}
                onChange={(e) => setForm({ ...form, technologies: e.target.value })}
                style={{ ...inputStyle, marginBottom: 12 }}
            />
            <div style={{ display: "flex", gap: 8 }}>
                <button onClick={handleSave} disabled={isSaving || !form.name.trim()} style={btnPrimary}>
                    {isSaving ? "Saving..." : "Save"}
                </button>
                <button onClick={handleCancel} style={btnSecondary}>Cancel</button>
            </div>
        </div>
    );

    return (
        <div style={{ ...cardStyle, marginBottom: 24 }}>
            <div style={sectionHeader}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Projects</h2>
                {!isAdding && !editingId && (
                    <button onClick={handleAdd} style={btnSecondary}>Add</button>
                )}
            </div>

            {isAdding && renderForm()}

            {items.length === 0 && !isAdding ? (
                <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
                    No projects added yet.
                </p>
            ) : (
                items.map((item) => (
                    <div key={item.id}>
                        {editingId === item.id ? (
                            renderForm()
                        ) : (
                            <div style={itemCard}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            <p style={{ margin: 0, fontWeight: 500, fontSize: 14 }}>
                                                {item.name}
                                            </p>
                                            {item.url && (
                                                <a
                                                    href={item.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    style={{
                                                        fontSize: 12,
                                                        color: "var(--text-secondary)",
                                                        textDecoration: "underline",
                                                        textUnderlineOffset: 3,
                                                    }}
                                                >
                                                    Link
                                                </a>
                                            )}
                                        </div>
                                        {item.description && (
                                            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                                                {item.description}
                                            </p>
                                        )}
                                        {item.technologies && (
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                                                {item.technologies.split(",").map((tech, i) => (
                                                    <span
                                                        key={i}
                                                        style={{
                                                            fontSize: 11,
                                                            padding: "2px 8px",
                                                            background: "var(--border-light)",
                                                            borderRadius: 4,
                                                            color: "var(--text-secondary)",
                                                        }}
                                                    >
                                                        {tech.trim()}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: "flex", gap: 6, flexShrink: 0, marginLeft: 12 }}>
                                        <button onClick={() => handleEdit(item)} style={btnSecondary}>Edit</button>
                                        <button
                                            onClick={() => deleteMutation.mutate({ id: item.id })}
                                            disabled={deleteMutation.isPending}
                                            style={btnDanger}
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>
    );
}
