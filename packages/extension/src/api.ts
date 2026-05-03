import type {
    PendingResponse,
    MarkRespondedResponse,
    BulkUpdateItem,
    BulkUpdateResponse,
    HeartbeatResponse,
    ExtensionConfig,
} from "./types.js";

async function getConfig(): Promise<ExtensionConfig> {
    return new Promise((resolve) => {
        chrome.storage.sync.get(["apiToken", "serverUrl", "autoScan", "showBadges"], (result) => {
            resolve({
                apiToken: result.apiToken || "",
                serverUrl: result.serverUrl || "http://localhost:4200",
                autoScan: result.autoScan !== false,
                showBadges: result.showBadges !== false,
            });
        });
    });
}

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
    const config = await getConfig();

    if (!config.apiToken) {
        throw new Error("No API token configured. Please set your token in the extension options.");
    }

    const url = `${config.serverUrl}/api/extension${path}`;
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${config.apiToken}`,
            ...options?.headers,
        },
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: response.statusText }));
        throw new Error(error.error || `API error: ${response.status}`);
    }

    return response.json();
}

export async function getPendingOutreach(): Promise<PendingResponse> {
    return apiRequest<PendingResponse>("/pending");
}

export async function markResponded(messageId: string): Promise<MarkRespondedResponse> {
    return apiRequest<MarkRespondedResponse>("/mark-responded", {
        method: "POST",
        body: JSON.stringify({ messageId }),
    });
}

export async function bulkUpdate(updates: BulkUpdateItem[]): Promise<BulkUpdateResponse> {
    return apiRequest<BulkUpdateResponse>("/bulk-update", {
        method: "POST",
        body: JSON.stringify({ updates }),
    });
}

export async function heartbeat(): Promise<HeartbeatResponse> {
    return apiRequest<HeartbeatResponse>("/heartbeat", {
        method: "POST",
    });
}

export async function testConnection(): Promise<boolean> {
    try {
        await heartbeat();
        return true;
    } catch {
        return false;
    }
}
