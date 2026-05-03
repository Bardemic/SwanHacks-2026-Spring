import { useTRPC } from "../lib/trpc";
import { useQuery } from "@tanstack/react-query";

export default function Analytics() {
    const trpc = useTRPC();
    const { data, isLoading } = useQuery(trpc.outreach.getAnalytics.queryOptions());

    if (isLoading) {
        return (
            <div style={{ textAlign: "center", marginTop: 80 }}>
                <p style={{ color: "var(--text-muted)" }}>Loading analytics...</p>
            </div>
        );
    }

    if (!data || data.totalSent === 0) {
        return (
            <div style={{ textAlign: "center", marginTop: 80 }}>
                <h2 style={headingStyle}>Analytics</h2>
                <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
                    No outreach messages sent yet. Start sending messages to see your analytics here.
                </p>
            </div>
        );
    }

    const responseRatePercent = Math.round(data.responseRate * 100);

    return (
        <div style={pageStyle}>
            <h2 style={headingStyle}>Outreach Analytics</h2>

            {/* Top stats row */}
            <div style={statsRowStyle}>
                <div style={statCardStyle}>
                    <div style={statValueStyle}>{data.totalSent}</div>
                    <div style={statLabelStyle}>Messages Sent</div>
                </div>
                <div style={statCardStyle}>
                    <div style={{ ...statValueStyle, color: responseRatePercent > 20 ? "#4A7C59" : "var(--text)" }}>
                        {responseRatePercent}%
                    </div>
                    <div style={statLabelStyle}>Response Rate</div>
                </div>
                <div style={statCardStyle}>
                    <div style={statValueStyle}>
                        {data.outcomeDistribution.response + data.outcomeDistribution.meeting + data.outcomeDistribution.referral}
                    </div>
                    <div style={statLabelStyle}>Positive Outcomes</div>
                </div>
                <div style={statCardStyle}>
                    <div style={statValueStyle}>{data.outcomeDistribution.pending}</div>
                    <div style={statLabelStyle}>Pending</div>
                </div>
            </div>

            {/* Outcome Distribution */}
            <div style={sectionContainerStyle}>
                <h3 style={sectionHeadingStyle}>Outcome Distribution</h3>
                <div style={barChartStyle}>
                    {Object.entries(data.outcomeDistribution).map(([outcome, count]) => {
                        const percentage = data.totalSent > 0 ? (count / data.totalSent) * 100 : 0;
                        return (
                            <div key={outcome} style={barRowStyle}>
                                <div style={barLabelStyle}>
                                    <span style={outcomeBadgeStyle(outcome)}>{formatOutcome(outcome)}</span>
                                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{count}</span>
                                </div>
                                <div style={barTrackStyle}>
                                    <div style={{
                                        ...barFillStyle,
                                        width: `${Math.max(percentage, 2)}%`,
                                        background: outcomeColor(outcome),
                                    }} />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Weekly Trend */}
            <div style={sectionContainerStyle}>
                <h3 style={sectionHeadingStyle}>Weekly Activity</h3>
                <div style={trendGridStyle}>
                    {data.weeklyTrend.map((week, i) => {
                        const maxCount = Math.max(...data.weeklyTrend.map(w => w.count), 1);
                        const height = (week.count / maxCount) * 100;
                        return (
                            <div key={i} style={trendBarContainerStyle}>
                                <div style={trendBarWrapperStyle}>
                                    <div style={{
                                        ...trendBarStyle,
                                        height: `${Math.max(height, 4)}%`,
                                    }}>
                                        {week.positiveCount > 0 && (
                                            <div style={{
                                                position: "absolute",
                                                bottom: 0,
                                                left: 0,
                                                right: 0,
                                                height: `${(week.positiveCount / week.count) * 100}%`,
                                                background: "#4A7C59",
                                                borderRadius: "3px 3px 0 0",
                                            }} />
                                        )}
                                    </div>
                                </div>
                                <div style={trendLabelStyle}>
                                    {week.count > 0 ? week.count : ""}
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 2, background: "var(--primary)" }} />
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Sent</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 2, background: "#4A7C59" }} />
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Positive response</span>
                    </div>
                </div>
            </div>

            {/* Top Strategies */}
            {data.topStrategies.length > 0 && (
                <div style={sectionContainerStyle}>
                    <h3 style={sectionHeadingStyle}>Top Performing Strategies</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {data.topStrategies.map((strategy, i) => (
                            <div key={i} style={strategyCardStyle}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <div>
                                        <span style={strategyTypeStyle}>{strategy.type}</span>
                                        <span style={strategyValueStyle}>{strategy.value}</span>
                                    </div>
                                    <div style={{ textAlign: "right" }}>
                                        <div style={{ fontSize: 14, fontWeight: 600 }}>
                                            {Math.round(strategy.successRate * 100)}%
                                        </div>
                                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                            {strategy.total} messages
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Recent Messages */}
            <div style={sectionContainerStyle}>
                <h3 style={sectionHeadingStyle}>Recent Messages</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {data.recentMessages.map((msg) => (
                        <div key={msg.id} style={messageRowStyle}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{
                                    margin: 0,
                                    fontSize: 13,
                                    color: "var(--text-secondary)",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}>
                                    {msg.rawText}
                                </p>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                                {msg.effectivenessScore !== null && (
                                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                        Score: {Math.round(msg.effectivenessScore)}
                                    </span>
                                )}
                                <span style={outcomeBadgeStyle(msg.outcome)}>
                                    {formatOutcome(msg.outcome)}
                                </span>
                                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                    {new Date(msg.sentAt).toLocaleDateString()}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function formatOutcome(outcome: string): string {
    return outcome.replace("_", " ").replace(/\b\w/g, l => l.toUpperCase());
}

function outcomeColor(outcome: string): string {
    const colors: Record<string, string> = {
        pending: "#C9A87C",
        no_response: "#B8A99A",
        response: "#4A7C59",
        meeting: "#2E6B3E",
        referral: "#1B5E30",
    };
    return colors[outcome] ?? "#C9A87C";
}

function outcomeBadgeStyle(outcome: string): React.CSSProperties {
    const isPositive = outcome === "response" || outcome === "meeting" || outcome === "referral";
    return {
        fontSize: 11,
        fontWeight: 500,
        padding: "2px 8px",
        borderRadius: 4,
        background: isPositive ? "#D4E8D9" : outcome === "pending" ? "#F0EDE8" : "#EDE4DB",
        color: isPositive ? "#2E6B3E" : outcome === "pending" ? "#8B8378" : "#6B5E4F",
        textTransform: "capitalize",
    };
}

/* ── Styles ── */

const pageStyle: React.CSSProperties = {
    maxWidth: 900,
    margin: "0 auto",
};

const headingStyle: React.CSSProperties = {
    fontFamily: "var(--font-heading)",
    fontSize: 24,
    fontWeight: 400,
    marginBottom: 24,
};

const statsRowStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: 16,
    marginBottom: 28,
};

const statCardStyle: React.CSSProperties = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: "20px 16px",
    textAlign: "center",
};

const statValueStyle: React.CSSProperties = {
    fontSize: 28,
    fontWeight: 600,
    marginBottom: 4,
};

const statLabelStyle: React.CSSProperties = {
    fontSize: 12,
    color: "var(--text-muted)",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
};

const sectionContainerStyle: React.CSSProperties = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 20,
    marginBottom: 20,
};

const sectionHeadingStyle: React.CSSProperties = {
    fontFamily: "var(--font-heading)",
    fontSize: 16,
    fontWeight: 400,
    margin: "0 0 16px",
};

const barChartStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: 10,
};

const barRowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 12,
};

const barLabelStyle: React.CSSProperties = {
    width: 140,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
};

const barTrackStyle: React.CSSProperties = {
    flex: 1,
    height: 20,
    background: "var(--bg)",
    borderRadius: 4,
    overflow: "hidden",
};

const barFillStyle: React.CSSProperties = {
    height: "100%",
    borderRadius: 4,
    transition: "width 0.3s ease",
};

const trendGridStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "flex-end",
    gap: 8,
    height: 120,
};

const trendBarContainerStyle: React.CSSProperties = {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    height: "100%",
};

const trendBarWrapperStyle: React.CSSProperties = {
    flex: 1,
    width: "100%",
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "center",
};

const trendBarStyle: React.CSSProperties = {
    width: "70%",
    background: "var(--primary)",
    borderRadius: 4,
    position: "relative",
    minHeight: 4,
};

const trendLabelStyle: React.CSSProperties = {
    fontSize: 11,
    color: "var(--text-muted)",
    marginTop: 4,
    height: 16,
};

const strategyCardStyle: React.CSSProperties = {
    padding: "12px 14px",
    background: "var(--bg)",
    border: "1px solid var(--border-light)",
    borderRadius: 8,
};

const strategyTypeStyle: React.CSSProperties = {
    fontSize: 10,
    fontWeight: 600,
    textTransform: "uppercase",
    color: "var(--text-muted)",
    letterSpacing: "0.5px",
    marginRight: 8,
};

const strategyValueStyle: React.CSSProperties = {
    fontSize: 13,
    fontWeight: 500,
    textTransform: "capitalize",
};

const messageRowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "10px 12px",
    background: "var(--bg)",
    border: "1px solid var(--border-light)",
    borderRadius: 8,
};
