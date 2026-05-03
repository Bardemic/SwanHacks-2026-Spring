import { getPendingOutreach, markResponded } from "./api.js";
import type { PendingOutreach } from "./types.js";

// ── State ──
let pendingOutreach: PendingOutreach[] = [];
let isScanning = false;
let badgeElements: Map<string, HTMLElement> = new Map();
let alreadyReported: Set<string> = new Set();

// ── Slug extraction ──
function extractSlug(url: string): string | null {
    const match = url.match(/\/in\/([^/?#]+)/);
    return match ? match[1].toLowerCase() : null;
}

// ── Normalize name for fuzzy matching ──
function normalizeName(name: string): string {
    return name.toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s+/g, " ").trim();
}

// ── Build lookup maps ──
function buildSlugMap(pending: PendingOutreach[]): Map<string, PendingOutreach> {
    const map = new Map<string, PendingOutreach>();
    for (const p of pending) {
        if (p.recipientSlug) {
            map.set(p.recipientSlug.toLowerCase(), p);
        }
    }
    return map;
}

function buildNameMap(pending: PendingOutreach[]): Map<string, PendingOutreach> {
    const map = new Map<string, PendingOutreach>();
    for (const p of pending) {
        const norm = normalizeName(p.recipientName);
        if (norm) {
            map.set(norm, p);
        }
    }
    return map;
}

// ── Match a conversation item to a pending outreach ──
// Validated: conversation list items have ZERO profile links inside them.
// Matching is name-based only.
function matchConversation(
    item: Element,
    nameMap: Map<string, PendingOutreach>,
): PendingOutreach | null {
    // Validated selectors (May 2026 LinkedIn DOM):
    //   .msg-conversation-listitem__participant-names → works
    //   .msg-conversation-card__participant-names → works (same text)
    const nameEl = item.querySelector([
        ".msg-conversation-listitem__participant-names",
        ".msg-conversation-card__participant-names",
    ].join(", "));

    if (!nameEl) return null;

    const rawName = nameEl.textContent?.trim() || "";
    if (!rawName) return null;

    const norm = normalizeName(rawName);

    // Exact match
    if (nameMap.has(norm)) {
        return nameMap.get(norm)!;
    }

    // Fuzzy: "John Doe" ↔ "John Doe, MBA" or "John Doe 🎓"
    for (const p of pendingOutreach) {
        const pNorm = normalizeName(p.recipientName);
        if (pNorm && (norm.includes(pNorm) || pNorm.includes(norm))) {
            return p;
        }
    }

    return null;
}

// ── Check if the last message in a sidebar conversation is from the recipient ──
// Validated: LinkedIn prefixes user's messages with "You: " in the snippet preview.
function isLastMessageFromRecipient(item: Element): boolean {
    // Validated selector: .msg-conversation-card__message-snippet → 9 hits
    const snippet = item.querySelector(".msg-conversation-card__message-snippet");
    if (!snippet) return false;

    const previewText = snippet.textContent?.trim() || "";
    if (previewText.length === 0) return false;

    return !previewText.startsWith("You:");
}

// ── Scan the messaging sidebar for conversations ──
async function scanMessaging() {
    if (isScanning) return;
    isScanning = true;

    try {
        const response = await getPendingOutreach();
        pendingOutreach = response.pending;

        if (pendingOutreach.length === 0) {
            cleanupBadges();
            isScanning = false;
            return;
        }

        const slugMap = buildSlugMap(pendingOutreach);
        const nameMap = buildNameMap(pendingOutreach);

        // Validated: li.msg-conversation-listitem → 17 hits
        const conversationItems = document.querySelectorAll("li.msg-conversation-listitem");
        const respondedMessageIds: string[] = [];

        for (const item of conversationItems) {
            const matchedOutreach = matchConversation(item, nameMap);
            if (!matchedOutreach) continue;
            if (alreadyReported.has(matchedOutreach.messageId)) {
                injectBadge(item as HTMLElement, matchedOutreach, "responded");
                continue;
            }

            if (isLastMessageFromRecipient(item)) {
                respondedMessageIds.push(matchedOutreach.messageId);
                injectBadge(item as HTMLElement, matchedOutreach, "responded");
            } else {
                injectBadge(item as HTMLElement, matchedOutreach, "pending");
            }
        }

        // Also scan the open conversation thread
        const threadResponded = scanOpenThread(slugMap, nameMap);
        if (threadResponded && !alreadyReported.has(threadResponded)) {
            respondedMessageIds.push(threadResponded);
        }

        // Report responses back to the server
        for (const messageId of respondedMessageIds) {
            try {
                await markResponded(messageId);
                alreadyReported.add(messageId);
                console.log(`[Lorem] Marked message ${messageId} as responded`);
            } catch (err) {
                console.error(`[Lorem] Failed to mark message ${messageId}:`, err);
            }
        }

        // Update badge count
        const stillPending = pendingOutreach.filter(
            p => !alreadyReported.has(p.messageId) && !respondedMessageIds.includes(p.messageId)
        ).length;
        chrome.runtime.sendMessage({
            type: "UPDATE_BADGE",
            count: stillPending,
        }).catch(() => {});

    } catch (err) {
        console.error("[Lorem] Scan error:", err);
    }

    isScanning = false;
}

// ── Scan the currently open conversation thread ──
// Validated selectors from live LinkedIn DOM probing:
//   .msg-s-message-list-container → 1 hit (thread container)
//   .msg-s-event-listitem → 40 hits (individual messages)
//   .msg-s-event-listitem--other → CSS class on messages FROM the recipient
//   .msg-s-message-group__profile-link → profile links on message groups
//   .msg-s-message-group__name → sender name text
function scanOpenThread(
    slugMap: Map<string, PendingOutreach>,
    nameMap: Map<string, PendingOutreach>,
): string | null {
    const threadContainer = document.querySelector(".msg-s-message-list-container");
    if (!threadContainer) return null;

    // ── Identify who this thread is with ──
    let matchedOutreach: PendingOutreach | null = null;

    // Strategy 1: Find a profile link in message groups (from the other person's messages)
    // These are profile links on message bubbles, not in the header
    const profileLinks = threadContainer.querySelectorAll(".msg-s-message-group__profile-link");
    for (const link of profileLinks) {
        const href = (link as HTMLAnchorElement).href;
        if (!href) continue;
        const slug = extractSlug(href);
        if (slug && slugMap.has(slug)) {
            matchedOutreach = slugMap.get(slug)!;
            break;
        }
    }

    // Strategy 2: Match by sender name in thread message groups
    if (!matchedOutreach) {
        const senderNames = threadContainer.querySelectorAll(".msg-s-message-group__name");
        for (const nameEl of senderNames) {
            const rawName = nameEl.textContent?.trim() || "";
            if (!rawName) continue;
            const norm = normalizeName(rawName);

            // Exact match
            if (nameMap.has(norm)) {
                matchedOutreach = nameMap.get(norm)!;
                break;
            }
            // Fuzzy match
            for (const p of pendingOutreach) {
                const pNorm = normalizeName(p.recipientName);
                if (pNorm && (norm.includes(pNorm) || pNorm.includes(norm))) {
                    matchedOutreach = p;
                    break;
                }
            }
            if (matchedOutreach) break;
        }
    }

    if (!matchedOutreach) return null;
    if (alreadyReported.has(matchedOutreach.messageId)) return null;

    // ── Check if the last message is from the recipient ──
    // Get all actual message items (not child elements like __body or __message-bubble)
    // Use the exact class, not [class*=] which matches children too
    const allEvents = threadContainer.querySelectorAll(".msg-s-message-list__event");
    // Fallback: direct .msg-s-event-listitem if message-list__event has few results
    const messageItems = allEvents.length > 0
        ? allEvents
        : threadContainer.querySelectorAll(":scope > * .msg-s-event-listitem");

    if (messageItems.length === 0) return null;

    // Walk backwards from the last message to find the last actual message event
    // (skip system events, date headers, etc.)
    for (let i = messageItems.length - 1; i >= 0; i--) {
        const item = messageItems[i];

        // Check if this is a real message (has a message bubble)
        const hasBubble = item.querySelector(".msg-s-event-listitem__message-bubble") ||
                          item.classList.contains("msg-s-event-listitem");
        if (!hasBubble) continue;

        // KEY FINDING: LinkedIn adds "msg-s-event-listitem--other" class
        // to messages from the OTHER person (not the current user).
        // Check the item itself and its children for this class.
        const isFromOther = item.classList.contains("msg-s-event-listitem--other") ||
                            item.querySelector(".msg-s-event-listitem--other") !== null;

        if (isFromOther) {
            return matchedOutreach.messageId;
        }

        // If we found a message but it's NOT --other, it's from the user → no response yet
        return null;
    }

    return null;
}

// ── Visual badge injection ──
function injectBadge(container: HTMLElement, outreach: PendingOutreach, status: "pending" | "responded") {
    const existingBadge = badgeElements.get(outreach.messageId);
    if (existingBadge) {
        // Update existing badge if status changed
        if (existingBadge.dataset.status === status) return;
        existingBadge.remove();
    }

    const badge = document.createElement("div");
    badge.className = "lorem-outreach-badge";
    badge.dataset.status = status;
    badge.style.cssText = `
        position: absolute;
        top: 8px;
        right: 8px;
        padding: 2px 8px;
        border-radius: 12px;
        font-size: 11px;
        font-weight: 600;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        z-index: 100;
        pointer-events: none;
        ${status === "responded"
            ? "background: #E8F5E9; color: #2E7D32; border: 1px solid #A5D6A7;"
            : "background: #FFF8E1; color: #F57F17; border: 1px solid #FFE082;"
        }
    `;
    badge.textContent = status === "responded" ? "Response detected" : "Tracking";

    const containerPosition = getComputedStyle(container).position;
    if (containerPosition === "static") {
        container.style.position = "relative";
    }

    container.appendChild(badge);
    badgeElements.set(outreach.messageId, badge);
}

// ── Cleanup badges ──
function cleanupBadges() {
    for (const badge of badgeElements.values()) {
        badge.remove();
    }
    badgeElements.clear();
}

// ── MutationObserver for SPA navigation ──
let observer: MutationObserver | null = null;
let scanTimeout: ReturnType<typeof setTimeout> | null = null;

function setupObserver() {
    const target = document.querySelector("#main") || document.body;

    observer = new MutationObserver(() => {
        if (scanTimeout) clearTimeout(scanTimeout);
        scanTimeout = setTimeout(() => {
            scanMessaging();
        }, 2000);
    });

    observer.observe(target, {
        childList: true,
        subtree: true,
    });
}

// ── Listen for messages from background script ──
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "LOREM_SCAN") {
        scanMessaging().then(() => sendResponse({ success: true }));
        return true;
    }
});

// ── Initialize ──
async function init() {
    const config = await new Promise<{ apiToken?: string; autoScan?: boolean }>((resolve) => {
        chrome.storage.sync.get(["apiToken", "autoScan"], resolve);
    });

    if (!config.apiToken) {
        console.log("[Lorem] Extension not configured — no API token set");
        return;
    }

    if (config.autoScan === false) {
        console.log("[Lorem] Auto-scan disabled — waiting for manual trigger");
        setupObserver();
        return;
    }

    console.log("[Lorem] Content script initialized on LinkedIn messaging");

    // Initial scan after a short delay to let the page finish loading
    setTimeout(() => {
        scanMessaging();
    }, 3000);

    setupObserver();
}

init();
