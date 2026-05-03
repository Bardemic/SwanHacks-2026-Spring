export interface PendingOutreach {
    messageId: string;
    recipientSlug: string | null;
    recipientName: string;
    recipientLinkedinUrl: string;
    messagePreview: string;
    sentAt: string;
}

export interface PendingResponse {
    pending: PendingOutreach[];
}

export interface MarkRespondedResponse {
    success: boolean;
    messageId?: string;
    error?: string;
}

export interface BulkUpdateItem {
    messageId: string;
    outcome: "response" | "meeting" | "referral" | "no_response";
}

export interface BulkUpdateResponse {
    results: { messageId: string; success: boolean }[];
}

export interface HeartbeatResponse {
    success: boolean;
    pendingCount: number;
}

export interface ExtensionConfig {
    apiToken: string;
    serverUrl: string;
    autoScan: boolean;
    showBadges: boolean;
}

export const DEFAULT_CONFIG: ExtensionConfig = {
    apiToken: "",
    serverUrl: "http://localhost:4200",
    autoScan: true,
    showBadges: true,
};
