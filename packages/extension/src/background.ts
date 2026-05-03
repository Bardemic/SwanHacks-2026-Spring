import { heartbeat, getPendingOutreach } from "./api.js";

// ── Set up periodic alarm ──
chrome.alarms.create("lorem-heartbeat", { periodInMinutes: 15 });
chrome.alarms.create("lorem-scan", { periodInMinutes: 30 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === "lorem-heartbeat") {
        try {
            const result = await heartbeat();
            // Update badge with pending count
            if (result.pendingCount > 0) {
                chrome.action.setBadgeText({ text: String(result.pendingCount) });
                chrome.action.setBadgeBackgroundColor({ color: "#C9A87C" });
            } else {
                chrome.action.setBadgeText({ text: "" });
            }
        } catch {
            // Token not set or server down - clear badge
            chrome.action.setBadgeText({ text: "" });
        }
    }

    if (alarm.name === "lorem-scan") {
        // Tell any active LinkedIn messaging tabs to re-scan
        const tabs = await chrome.tabs.query({
            url: "https://www.linkedin.com/messaging/*",
        });
        for (const tab of tabs) {
            if (tab.id) {
                chrome.tabs.sendMessage(tab.id, { type: "LOREM_SCAN" }).catch(() => {
                    // Tab might not have content script loaded
                });
            }
        }
    }
});

// ── Listen for messages from content script and popup ──
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "GET_PENDING") {
        getPendingOutreach()
            .then(data => sendResponse({ success: true, data }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true; // Keep channel open for async response
    }

    if (message.type === "HEARTBEAT") {
        heartbeat()
            .then(data => sendResponse({ success: true, data }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (message.type === "UPDATE_BADGE") {
        const count = message.count;
        if (count > 0) {
            chrome.action.setBadgeText({ text: String(count) });
            chrome.action.setBadgeBackgroundColor({ color: "#C9A87C" });
        } else {
            chrome.action.setBadgeText({ text: "" });
        }
    }
});

// ── On install/update ──
chrome.runtime.onInstalled.addListener(() => {
    console.log("Lorem extension installed/updated");
});
