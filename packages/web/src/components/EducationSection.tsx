import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";
import { inputStyle, cardStyle, sectionHeader, btnPrimary, btnSecondary, btnDanger, itemCard } from "./profileStyles";

interface Education {
    id: string;
    school: string;
    degree: string | null;
    fieldOfStudy: string | null;
    startYear: string | null;
    endYear: string | null;
}

interface FormData {
    school: string;
    degree: string;
    fieldOfStudy: string;
    startYear: string;
    endYear: string;
}

const emptyForm: FormData = { school: "", degree: "", fieldOfStudy: "", startYear: "", endYear: "" };

export default function EducationSection({ items }: { items: Education[] }) {
    const trpc = useTRPC();
    const queryClient = useQueryClient();
    const [isAdding, setIsAdding] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<FormData>(emptyForm);

    const profileKey = trpc.user.getProfile.queryOptions().queryKey;

    const addMutation = useMutation(
        trpc.user.addEducation.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
                setIsAdding(false);
                setForm(emptyForm);
            },
        }),
    );

    const updateMutation = useMutation(
        trpc.user.updateEducation.mutationOptions({
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: profileKey });
                setEditingId(null);
                setForm(emptyForm);
            },
        }),
    );

    const deleteMutation = useMutation(
        trpc.user.deleteEducation.mutationOptions({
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

    const handleEdit = (item: Education) => {
        setIsAdding(false);
        setEditingId(item.id);
        setForm({
            school: item.school,
            degree: item.degree ?? "",
            fieldOfStudy: item.fieldOfStudy ?? "",
            startYear: item.startYear ?? "",
            endYear: item.endYear ?? "",
        });
    };

    const handleSave = () => {
        if (!form.school.trim()) return;
        const data = {
            school: form.school,
            degree: form.degree || undefined,
            fieldOfStudy: form.fieldOfStudy || undefined,
            startYear: form.startYear || undefined,
            endYear: form.endYear || undefined,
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
                placeholder="School *"
                value={form.school}
                onChange={(e) => setForm({ ...form, school: e.target.value })}
                style={{ ...inputStyle, marginBottom: 8 }}
            />
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                    type="text"
                    placeholder="Degree (e.g. B.S.)"
                    value={form.degree}
                    onChange={(e) => setForm({ ...form, degree: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
                <input
                    type="text"
                    placeholder="Field of study"
                    value={form.fieldOfStudy}
                    onChange={(e) => setForm({ ...form, fieldOfStudy: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <input
                    type="text"
                    placeholder="Start year"
                    value={form.startYear}
                    onChange={(e) => setForm({ ...form, startYear: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
                <input
                    type="text"
                    placeholder="End year"
                    value={form.endYear}
                    onChange={(e) => setForm({ ...form, endYear: e.target.value })}
                    style={{ ...inputStyle, flex: 1 }}
                />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
                <button onClick={handleSave} disabled={isSaving || !form.school.trim()} style={btnPrimary}>
                    {isSaving ? "Saving..." : "Save"}
                </button>
                <button onClick={handleCancel} style={btnSecondary}>Cancel</button>
            </div>
        </div>
    );

    return (
        <div style={{ ...cardStyle, marginBottom: 24 }}>
            <div style={sectionHeader}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Education</h2>
                {!isAdding && !editingId && (
                    <button onClick={handleAdd} style={btnSecondary}>Add</button>
                )}
            </div>

            {isAdding && renderForm()}

            {items.length === 0 && !isAdding ? (
                <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
                    No education added yet.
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
                                            {item.school}
                                        </p>
                                        {(item.degree || item.fieldOfStudy) && (
                                            <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                                                {[item.degree, item.fieldOfStudy].filter(Boolean).join(" in ")}
                                            </p>
                                        )}
                                        {(item.startYear || item.endYear) && (
                                            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                                                {[item.startYear, item.endYear].filter(Boolean).join(" - ")}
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
