async function init() {
    const serverUrl = document.getElementById("server-url") as HTMLInputElement;
    const apiToken = document.getElementById("api-token") as HTMLInputElement;
    const autoScan = document.getElementById("auto-scan") as HTMLInputElement;
    const showBadges = document.getElementById("show-badges") as HTMLInputElement;
    const testBtn = document.getElementById("test-connection")!;
    const connectionStatus = document.getElementById("connection-status")!;
    const saveBtn = document.getElementById("save")!;
    const saveStatus = document.getElementById("save-status")!;

    // Load existing settings
    const config = await chrome.storage.sync.get([
        "serverUrl",
        "apiToken",
        "autoScan",
        "showBadges",
    ]);

    serverUrl.value = config.serverUrl || "http://localhost:4200";
    apiToken.value = config.apiToken || "";
    autoScan.checked = config.autoScan !== false;
    showBadges.checked = config.showBadges !== false;

    // Test connection
    testBtn.addEventListener("click", async () => {
        connectionStatus.textContent = "Testing...";
        connectionStatus.className = "status-text";

        const testUrl = serverUrl.value || "http://localhost:4200";
        const testToken = apiToken.value;

        if (!testToken) {
            connectionStatus.textContent = "Please enter an API token first";
            connectionStatus.className = "status-text error";
            return;
        }

        try {
            const response = await fetch(`${testUrl}/api/extension/heartbeat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${testToken}`,
                },
            });

            if (response.ok) {
                const data = await response.json();
                connectionStatus.textContent = `Connected! ${data.pendingCount} pending messages.`;
                connectionStatus.className = "status-text success";
            } else if (response.status === 401) {
                connectionStatus.textContent = "Invalid token";
                connectionStatus.className = "status-text error";
            } else {
                connectionStatus.textContent = `Server error: ${response.status}`;
                connectionStatus.className = "status-text error";
            }
        } catch {
            connectionStatus.textContent = "Could not reach server";
            connectionStatus.className = "status-text error";
        }
    });

    // Save settings
    saveBtn.addEventListener("click", async () => {
        await chrome.storage.sync.set({
            serverUrl: serverUrl.value || "http://localhost:4200",
            apiToken: apiToken.value,
            autoScan: autoScan.checked,
            showBadges: showBadges.checked,
        });

        saveStatus.textContent = "Saved!";
        saveStatus.className = "status-text success";

        setTimeout(() => {
            saveStatus.textContent = "";
        }, 2000);
    });
}

document.addEventListener("DOMContentLoaded", init);
