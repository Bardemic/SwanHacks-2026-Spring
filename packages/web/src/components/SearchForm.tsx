import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";
import { companies } from "../data/companies";

interface LinkedInPerson {
    name: string;
    headline: string;
    location: string;
    profileUrl: string;
    pfpUrl: string;
    about: string;
}

const LOGO_TOKEN = import.meta.env.VITE_LOGO_DEV_TOKEN || "";

function getLogoUrl(domain: string): string | null {
    if (!LOGO_TOKEN || !domain) return null;
    return `https://img.logo.dev/${domain}?token=${LOGO_TOKEN}&size=64`;
}

interface SchoolDropdownProps {
    value: string;
    onChange: (val: string) => void;
    userSchools: string[];
}

function SchoolDropdown({ value, onChange, userSchools }: SchoolDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isCustom, setIsCustom] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        if (!value && userSchools.length > 0 && !isCustom) {
            onChange(userSchools[0]);
        }
    }, [userSchools]);

    const handleSelect = (school: string) => {
        onChange(school);
        setIsCustom(false);
        setIsOpen(false);
    };

    const handleNewClick = () => {
        setIsCustom(true);
        onChange("");
        setIsOpen(false);
    };

    if (isCustom || userSchools.length === 0) {
        return (
            <div style={{ position: "relative" }}>
                <label style={labelStyle}>School</label>
                <div style={{ display: "flex", gap: 8 }}>
                    <input
                        type="text"
                        placeholder="Enter school name (e.g. Harvard University)"
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        style={{ ...inputStyle, flex: 1 }}
                    />
                    {userSchools.length > 0 && (
                        <button
                            type="button"
                            onClick={() => { setIsCustom(false); onChange(userSchools[0]); }}
                            style={cancelBtnStyle}
                        >
                            Cancel
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div ref={containerRef} style={{ position: "relative" }}>
            <label style={labelStyle}>School</label>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                style={dropdownBtnStyle}
            >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {value || "Select a school..."}
                </span>
                <span style={chevronStyle}>{isOpen ? "▲" : "▼"}</span>
            </button>

            {isOpen && (
                <div style={dropdownMenuStyle}>
                    {userSchools.map((school) => (
                        <button
                            key={school}
                            type="button"
                            onClick={() => handleSelect(school)}
                            style={{
                                ...dropdownItemStyle,
                                background: value === school ? "var(--border-light)" : "transparent",
                            }}
                        >
                            {school}
                        </button>
                    ))}
                    <div style={{ borderTop: "1px solid var(--border)", margin: "4px 0" }} />
                    <button
                        type="button"
                        onClick={handleNewClick}
                        style={{ ...dropdownItemStyle, color: "var(--primary)", fontWeight: 500 }}
                    >
                        + New school
                    </button>
                </div>
            )}
        </div>
    );
}

interface CompanyComboboxProps {
    value: string;
    onChange: (val: string) => void;
}

function CompanyCombobox({ value, onChange }: CompanyComboboxProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [highlightIndex, setHighlightIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filtered = useMemo(() => {
        if (!search.trim()) return companies.slice(0, 50);
        const query = search.toLowerCase();
        return companies
            .filter((c) => c.name.toLowerCase().includes(query))
            .slice(0, 50);
    }, [search]);


    const hasCustomOption = search.trim() && !filtered.find((c) => c.name.toLowerCase() === search.toLowerCase());

    const totalItems = filtered.length + (hasCustomOption ? 1 : 0);

    const selectedCompany = useMemo(
        () => companies.find((c) => c.name === value),
        [value],
    );


    useEffect(() => {
        setHighlightIndex(-1);
    }, [search]);


    const scrollToHighlight = useCallback((index: number) => {
        if (!listRef.current) return;
        const items = listRef.current.querySelectorAll("[data-option]");
        if (items[index]) {
            items[index].scrollIntoView({ block: "nearest" });
        }
    }, []);

    const handleSelect = (name: string) => {
        onChange(name);
        setSearch("");
        setIsOpen(false);
        setHighlightIndex(-1);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearch(e.target.value);
        onChange(e.target.value);
        if (!isOpen) setIsOpen(true);
    };

    const handleFocus = () => {
        setIsOpen(true);
        setSearch(value);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            e.preventDefault();
            if (isOpen && highlightIndex >= 0) {

                if (highlightIndex < filtered.length) {
                    handleSelect(filtered[highlightIndex].name);
                } else if (hasCustomOption) {
                    handleSelect(search);
                }
            } else {
                setIsOpen(false);
                inputRef.current?.blur();
            }
        } else if (e.key === "Escape") {
            setIsOpen(false);
            setHighlightIndex(-1);
            inputRef.current?.blur();
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!isOpen) {
                setIsOpen(true);
                return;
            }
            const next = highlightIndex < totalItems - 1 ? highlightIndex + 1 : 0;
            setHighlightIndex(next);
            scrollToHighlight(next);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!isOpen) return;
            const prev = highlightIndex > 0 ? highlightIndex - 1 : totalItems - 1;
            setHighlightIndex(prev);
            scrollToHighlight(prev);
        }
    };

    return (
        <div ref={containerRef} style={{ position: "relative" }}>
            <label style={labelStyle}>Company</label>
            <div style={{ position: "relative" }}>
                {selectedCompany && (
                    <img
                        src={getLogoUrl(selectedCompany.domain) || ""}
                        alt=""
                        style={inputLogoStyle}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                    />
                )}
                <input
                    ref={inputRef}
                    type="text"
                    placeholder="Search companies or type your own..."
                    value={isOpen ? search : value}
                    onChange={handleInputChange}
                    onFocus={handleFocus}
                    onKeyDown={handleKeyDown}
                    style={{
                        ...inputStyle,
                        paddingLeft: selectedCompany ? 38 : 14,
                    }}
                />
            </div>

            {isOpen && (
                <div ref={listRef} style={dropdownMenuStyle}>
                    {filtered.length === 0 && search.trim() && !hasCustomOption && (
                        <div style={{ padding: "10px 14px", fontSize: 13, color: "var(--text-muted)" }}>
                            No matches — press Search to use "{search}"
                        </div>
                    )}
                    {filtered.map((company, i) => (
                        <CompanyOption
                            key={company.domain}
                            company={company}
                            isSelected={value === company.name}
                            isHighlighted={highlightIndex === i}
                            onSelect={() => handleSelect(company.name)}
                            onMouseEnter={() => setHighlightIndex(i)}
                        />
                    ))}
                    {hasCustomOption && (
                        <>
                            <div style={{ borderTop: "1px solid var(--border)", margin: "4px 0" }} />
                            <button
                                type="button"
                                data-option
                                onClick={() => handleSelect(search)}
                                onMouseEnter={() => setHighlightIndex(filtered.length)}
                                style={{
                                    ...dropdownItemStyle,
                                    color: "var(--primary)",
                                    fontWeight: 500,
                                    background: highlightIndex === filtered.length ? "var(--border-light)" : "transparent",
                                }}
                            >
                                + Use "{search}"
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

function CompanyOption({ company, isSelected, isHighlighted, onSelect, onMouseEnter }: {
    company: { name: string; domain: string };
    isSelected: boolean;
    isHighlighted: boolean;
    onSelect: () => void;
    onMouseEnter: () => void;
}) {
    const [imgError, setImgError] = useState(false);
    const logoUrl = getLogoUrl(company.domain);

    let bg = "transparent";
    if (isHighlighted) bg = "var(--border-light)";
    else if (isSelected) bg = "var(--border-light)";

    return (
        <button
            type="button"
            data-option
            onClick={onSelect}
            onMouseEnter={onMouseEnter}
            style={{
                ...dropdownItemStyle,
                display: "flex",
                alignItems: "center",
                gap: 10,
                background: bg,
            }}
        >
            {logoUrl && !imgError ? (
                <img
                    src={logoUrl}
                    alt=""
                    style={{ width: 20, height: 20, borderRadius: 4, objectFit: "contain", flexShrink: 0 }}
                    onError={() => setImgError(true)}
                />
            ) : (
                <div style={{
                    width: 20,
                    height: 20,
                    borderRadius: 4,
                    background: "var(--border-light)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 10,
                    color: "var(--text-muted)",
                    flexShrink: 0,
                }}>
                    {company.name[0]}
                </div>
            )}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {company.name}
            </span>
        </button>
    );
}

export default function SearchForm() {
    const trpc = useTRPC();

    const [school, setSchool] = useState("");
    const [company, setCompany] = useState("");
    const [jobId, setJobId] = useState<string | null>(null);

    const profileQuery = useQuery(trpc.user.getProfile.queryOptions());
    const userSchools = useMemo(() => {
        const edu = profileQuery.data?.education ?? [];
        return [...new Set(edu.map((e) => e.school))];
    }, [profileQuery.data]);

    const startSearch = useMutation(
        trpc.search.startSearch.mutationOptions({
            onSuccess: (data) => setJobId(data.jobId),
        }),
    );

    const result = useQuery({
        ...trpc.search.getResult.queryOptions({ jobId: jobId! }),
        enabled: !!jobId,
        refetchInterval: (query) => {
            const d = query.state.data;
            if (d && (d.status === "completed" || d.status === "failed")) return false;
            return 1_500;
        },
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!school || !company) return;
        setJobId(null);
        startSearch.mutate({ school, company });
    };

    const data = result.data;
    const isSearching = startSearch.isPending || (!!jobId && (!data || data.status === "pending"));
    const isLoading = data?.status === "loading";
    const isComplete = data?.status === "completed";
    const isFailed = data?.status === "failed";
    const isBusy = isSearching || isLoading;

    let people: LinkedInPerson[] = [];
    let progress = { loaded: 0, total: 0 };

    if (data?.status === "loading") {
        people = data.people;
        progress = data.progress;
    } else if (data?.status === "completed") {
        people = data.results;
        progress = { loaded: people.length, total: people.length };
    }

    const showResults = (isLoading || isComplete) && (people.length > 0 || isComplete);

    return (
        <div style={containerStyle}>
            <h3 style={headingStyle}>Search LinkedIn</h3>

            <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: 14 }}>
                    <SchoolDropdown
                        value={school}
                        onChange={setSchool}
                        userSchools={userSchools}
                    />
                </div>
                <div style={{ marginBottom: 18 }}>
                    <CompanyCombobox
                        value={company}
                        onChange={setCompany}
                    />
                </div>
                <button
                    type="submit"
                    disabled={isBusy || !school || !company}
                    style={{
                        ...btnStyle,
                        background: isBusy ? "var(--border)" : "var(--primary)",
                        cursor: isBusy ? "not-allowed" : "pointer",
                    }}
                >
                    {isBusy ? "Searching..." : "Search"}
                </button>
            </form>

            {isSearching && (
                <div style={statusContainerStyle}>
                    <div style={spinnerStyle} />
                    <p style={statusTextStyle}>
                        Connecting to LinkedIn... this may take 15-30 seconds
                    </p>
                </div>
            )}

            {isLoading && progress.total > 0 && (
                <div style={{ marginTop: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{ fontSize: 13, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={spinnerSmallStyle} />
                            Loading profiles...
                        </span>
                        <span style={{ fontSize: 13, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                            {progress.loaded} of {progress.total}
                        </span>
                    </div>
                    <div style={progressBarBgStyle}>
                        <div
                            style={{
                                ...progressBarFillStyle,
                                width: `${(progress.loaded / progress.total) * 100}%`,
                            }}
                        />
                    </div>
                </div>
            )}

            {isFailed && (
                <p style={{ marginTop: 16, color: "#c0392b", fontSize: 14 }}>
                    {data && "error" in data ? data.error : "Search failed"}
                </p>
            )}

            {isComplete && people.length === 0 && (
                <p style={{ marginTop: 20, color: "var(--text-secondary)", fontSize: 14 }}>
                    No results found for that school + company combo.
                </p>
            )}

            {showResults && people.length > 0 && (
                <div style={{ marginTop: 20 }}>
                    {isComplete && (
                        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12, marginTop: 0 }}>
                            Found {people.length} {people.length === 1 ? "person" : "people"}
                        </p>
                    )}

                    <div style={{ display: "flex", flexDirection: "column" }}>
                        {people.map((person, i) => (
                            <PersonCard key={person.profileUrl || i} person={person} />
                        ))}
                    </div>
                </div>
            )}

            {isLoading && progress.total === 0 && (
                <div style={statusContainerStyle}>
                    <div style={spinnerStyle} />
                    <p style={statusTextStyle}>
                        Searching for people...
                    </p>
                </div>
            )}
        </div>
    );
}

function PersonCard({ person }: { person: LinkedInPerson }) {
    const [imgError, setImgError] = useState(false);
    const initials = person.name
        ? person.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)
        : "?";

    return (
        <div style={cardStyle}>
            <div style={{ display: "flex", gap: 14 }}>
                <div style={{ flexShrink: 0 }}>
                    {person.pfpUrl && !imgError ? (
                        <img
                            src={person.pfpUrl}
                            alt={person.name}
                            style={avatarImgStyle}
                            onError={() => setImgError(true)}
                        />
                    ) : (
                        <div style={avatarFallbackStyle}>{initials}</div>
                    )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <p style={nameStyle}>{person.name}</p>
                    </div>
                    {person.headline && (
                        <p style={headlineStyle}>{person.headline}</p>
                    )}
                    {person.location && (
                        <p style={locationStyle}>{person.location}</p>
                    )}
                    {person.about && (
                        <p style={aboutStyle}>
                            {person.about.length > 160
                                ? person.about.slice(0, 160) + "..."
                                : person.about}
                        </p>
                    )}
                </div>

                <div style={{ flexShrink: 0, display: "flex", alignItems: "flex-start", paddingTop: 2 }}>
                    {person.profileUrl && (
                        <a
                            href={person.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={viewProfileLinkStyle}
                        >
                            View Profile
                        </a>
                    )}
                </div>
            </div>
        </div>
    );
}

const containerStyle: React.CSSProperties = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 28,
};

const headingStyle: React.CSSProperties = {
    fontFamily: "var(--font-heading)",
    fontSize: 22,
    fontWeight: 400,
    marginTop: 0,
    marginBottom: 20,
};

const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 13,
    fontWeight: 500,
    color: "var(--text-secondary)",
    marginBottom: 6,
};

const inputStyle: React.CSSProperties = {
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

const inputLogoStyle: React.CSSProperties = {
    position: "absolute",
    left: 10,
    top: "50%",
    transform: "translateY(-50%)",
    width: 20,
    height: 20,
    borderRadius: 4,
    objectFit: "contain",
};

const dropdownBtnStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 14px",
    fontSize: 14,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--surface)",
    color: "var(--text)",
    outline: "none",
    boxSizing: "border-box",
    cursor: "pointer",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    textAlign: "left",
};

const chevronStyle: React.CSSProperties = {
    fontSize: 10,
    color: "var(--text-muted)",
    marginLeft: 8,
};

const dropdownMenuStyle: React.CSSProperties = {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    marginTop: 4,
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
    zIndex: 100,
    maxHeight: 260,
    overflowY: "auto",
    padding: "4px 0",
};

const dropdownItemStyle: React.CSSProperties = {
    width: "100%",
    padding: "8px 14px",
    fontSize: 14,
    border: "none",
    background: "transparent",
    color: "var(--text)",
    cursor: "pointer",
    textAlign: "left",
    display: "block",
};

const cancelBtnStyle: React.CSSProperties = {
    padding: "8px 14px",
    fontSize: 13,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "transparent",
    color: "var(--text-secondary)",
    cursor: "pointer",
    whiteSpace: "nowrap",
};

const btnStyle: React.CSSProperties = {
    padding: "10px 24px",
    fontSize: 14,
    fontWeight: 500,
    color: "var(--text)",
    border: "none",
    borderRadius: 8,
};

const statusContainerStyle: React.CSSProperties = {
    marginTop: 20,
    display: "flex",
    alignItems: "center",
    gap: 12,
};

const statusTextStyle: React.CSSProperties = {
    color: "var(--text-secondary)",
    fontSize: 14,
    margin: 0,
};

const spinnerStyle: React.CSSProperties = {
    width: 18,
    height: 18,
    border: "2px solid var(--border)",
    borderTopColor: "var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    flexShrink: 0,
};

const spinnerSmallStyle: React.CSSProperties = {
    width: 14,
    height: 14,
    border: "2px solid var(--border-light)",
    borderTopColor: "var(--primary)",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    flexShrink: 0,
};

const progressBarBgStyle: React.CSSProperties = {
    height: 4,
    background: "var(--border-light)",
    borderRadius: 2,
    overflow: "hidden",
};

const progressBarFillStyle: React.CSSProperties = {
    height: "100%",
    background: "var(--primary)",
    borderRadius: 2,
    transition: "width 0.4s ease",
};

const cardStyle: React.CSSProperties = {
    padding: "16px 0",
    borderBottom: "1px solid var(--border-light)",
};

const avatarImgStyle: React.CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: "50%",
    objectFit: "cover",
};

const avatarFallbackStyle: React.CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: "50%",
    background: "var(--primary)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text)",
    flexShrink: 0,
};

const nameStyle: React.CSSProperties = {
    margin: 0,
    fontWeight: 600,
    fontSize: 14,
    color: "var(--text)",
};

const headlineStyle: React.CSSProperties = {
    margin: "2px 0 0",
    fontSize: 13,
    color: "var(--text-secondary)",
    lineHeight: 1.4,
};

const locationStyle: React.CSSProperties = {
    margin: "2px 0 0",
    fontSize: 12,
    color: "var(--text-muted)",
};

const aboutStyle: React.CSSProperties = {
    margin: "6px 0 0",
    fontSize: 12,
    color: "var(--text-secondary)",
    lineHeight: 1.5,
    fontStyle: "italic",
};

const viewProfileLinkStyle: React.CSSProperties = {
    fontSize: 12,
    color: "var(--text-secondary)",
    textDecoration: "none",
    padding: "4px 10px",
    border: "1px solid var(--border)",
    borderRadius: 6,
    whiteSpace: "nowrap",
};
