import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";
import { inputStyle, cardStyle, sectionHeader, btnPrimary, btnSecondary, btnDanger, itemCard } from "./profileStyles";

interface Experience {
    id: string;
    company: string;
    title: string;
    description: string | null;
    startDate: string | null;
    endDate: string | null;
    isCurrent: boolean;
}

interface FormData {
    company: string;
    title: string;
    description: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
}

const emptyForm: FormData = {
    company: "", title: "", description: "",
    startDate: "", endDate: "", isCurrent: false,
};

export default function ExperienceSection({ items }: { items: Experience[] }) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const [isAdding, setIsAdding] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<FormData>(emptyForm);

    const profileKey = trpc.user.getProfile.queryOptions().queryKey;

    const addMutation = useMutation(
        trpc.user.addExperience.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
                setIsAdding(false);
                setForm(emptyForm);
            },
        }),
    );

    const updateMutation = useMutation(
        trpc.user.updateExperience.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
                setEditingId(null);
                setForm(emptyForm);
            },
        }),
    );

    const deleteMutation = useMutation(
        trpc.user.deleteExperience.mutationOptions({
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

    const handleEdit = (item: Experience) => {
        setIsAdding(false);
        setEditingId(item.id);
        setForm({
            company: item.company,
            title: item.title,
            description: item.description ?? "",
            startDate: item.startDate ?? "",
            endDate: item.endDate ?? "",
            isCurrent: item.isCurrent,
        });
    };

    const handleSave = () => {
        if (!form.company.trim() || !form.title.trim()) return;
        const data = {
            company: form.company,
            title: form.title,
            description: form.description || undefined,
            startDate: form.startDate || undefined,
            endDate: form.isCurrent ? undefined : (form.endDate || undefined),
            isCurrent: form.isCurrent,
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
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                    type="text"
                    placeholder="Company *"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
                <input
                    type="text"
                    placeholder="Title *"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
            </div>
            <textarea
                placeholder="Description (what you did, technologies used, etc.)"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
                style={{ ...inputStyle, resize: "vertical", marginBottom: 8 }}
            />
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                    type="text"
                    placeholder="Start date (e.g. Jun 2024)"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
                <input
                    type="text"
                    placeholder="End date"
                    value={form.endDate}
                    disabled={form.isCurrent}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    style={{ ...inputStyle, flex: 1, opacity: form.isCurrent ? 0.5 : 1 }}
                />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 12, cursor: "pointer" }}>
                <input
                    type="checkbox"
                    checked={form.isCurrent}
                    onChange={(e) => setForm({ ...form, isCurrent: e.target.checked, endDate: "" })}
                />
                I currently work here
            </label>
            <div style={{ display: "flex", gap: 8 }}>
                <button onClick={handleSave} disabled={isSaving || !form.company.trim() || !form.title.trim()} style={btnPrimary}>
                    {isSaving ? "Saving..." : "Save"}
                </button>
                <button onClick={handleCancel} style={btnSecondary}>Cancel</button>
            </div>
        </div>
    );

    return (
        <div style={{ ...cardStyle, marginBottom: 24 }}>
            <div style={sectionHeader}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Experience</h2>
                {!isAdding && !editingId && (
                    <button onClick={handleAdd} style={btnSecondary}>Add</button>
                )}
            </div>

            {isAdding && renderForm()}

            {items.length === 0 && !isAdding ? (
                <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
                    No experience added yet.
                </p>
            ) : (
                items.map((item) => (
                    <div key={item.id}>
                        {editingId === item.id ? (
                            renderForm()
                        ) : (
                            <div style={itemCard}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                    <div>
                                        <p style={{ margin: 0, fontWeight: 500, fontSize: 14 }}>
                                            {item.title}
                                        </p>
                                        <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                                            {item.company}
                                        </p>
                                        {(item.startDate || item.endDate || item.isCurrent) && (
                                            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                                                {item.startDate ?? ""}
                                                {(item.startDate && (item.endDate || item.isCurrent)) ? " - " : ""}
                                                {item.isCurrent ? "Present" : (item.endDate ?? "")}
                                            </p>
                                        )}
                                        {item.description && (
                                            <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                                                {item.description}
                                            </p>
                                        )}
                                    </div>
                                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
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
