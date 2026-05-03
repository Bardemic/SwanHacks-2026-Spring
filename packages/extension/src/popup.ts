async function init() {
    const statusDot = document.getElementById("status-dot")!;
    const notConfigured = document.getElementById("not-configured")!;
    const configured = document.getElementById("configured")!;
    const pendingCount = document.getElementById("pending-count")!;
    const trackedCount = document.getElementById("tracked-count")!;
    const scanBtn = document.getElementById("scan-now")!;
    const openOptions = document.getElementById("open-options")!;
    const openApp = document.getElementById("open-app")! as HTMLAnchorElement;
    const openSettings = document.getElementById("open-settings")!;

    // Load config
    const config = await chrome.storage.sync.get(["apiToken", "serverUrl"]);
    const serverUrl = config.serverUrl || "http://localhost:4200";

    openApp.href = serverUrl;
    openApp.addEventListener("click", (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: serverUrl });
    });

    openSettings.addEventListener("click", (e) => {
        e.preventDefault();
        chrome.runtime.openOptionsPage();
    });

    openOptions.addEventListener("click", () => {
        chrome.runtime.openOptionsPage();
    });

    if (!config.apiToken) {
        notConfigured.style.display = "block";
        configured.style.display = "none";
        return;
    }

    notConfigured.style.display = "none";
    configured.style.display = "block";

    // Test connection and get status
    try {
        const response = await new Promise<{ success: boolean; data?: { pendingCount: number }; error?: string }>((resolve) => {
            chrome.runtime.sendMessage({ type: "HEARTBEAT" }, resolve);
        });

        if (response.success && response.data) {
            statusDot.className = "status-dot online";
            pendingCount.textContent = String(response.data.pendingCount);
            trackedCount.textContent = String(response.data.pendingCount);
        } else {
            statusDot.className = "status-dot error";
            pendingCount.textContent = "?";
            trackedCount.textContent = "?";
        }
    } catch {
        statusDot.className = "status-dot error";
    }

    // Scan button
    scanBtn.addEventListener("click", async () => {
        scanBtn.classList.add("scanning");
        scanBtn.textContent = "Scanning...";

        const tabs = await chrome.tabs.query({
            url: "https://www.linkedin.com/messaging/*",
            active: true,
        });

        if (tabs.length > 0 && tabs[0].id) {
            try {
                await chrome.tabs.sendMessage(tabs[0].id, { type: "LOREM_SCAN" });
            } catch {
                // Content script might not be loaded
            }
        } else {
            // If no messaging tab is active, try all LinkedIn messaging tabs
            const allTabs = await chrome.tabs.query({
                url: "https://www.linkedin.com/messaging/*",
            });
            for (const tab of allTabs) {
                if (tab.id) {
                    try {
                        await chrome.tabs.sendMessage(tab.id, { type: "LOREM_SCAN" });
                    } catch {
                        // ignore
                    }
                }
            }
        }

        setTimeout(() => {
            scanBtn.classList.remove("scanning");
            scanBtn.textContent = "Scan Now";
        }, 3000);
    });
}

document.addEventListener("DOMContentLoaded", init);
