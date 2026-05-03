import "dotenv/config";
import puppeteer from "puppeteer";
import { createInterface } from "readline";
import { saveCookies, COOKIE_PATH, parseProxy, USER_AGENT } from "./linkedin.js";

const PROXIES = (process.env.PROXY_URLS || "").split(",").filter(Boolean);

function prompt(question: string): Promise<string> {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        rl.question(question, (answer) => { rl.close(); resolve(answer); });
    });
}

async function main() {
    if (PROXIES.length === 0) {
        console.error("PROXY_URLS is not set in .env");
        process.exit(1);
    }

    console.log("Available proxies:");
    PROXIES.forEach((p, i) => {
        const url = new URL(p);
        console.log(`  ${i}: ${url.hostname}:${url.port}`);
    });
    const choice = await prompt(`\nPick a proxy [0-${PROXIES.length - 1}] (default 0): `);
    const proxy = parseProxy(PROXIES[parseInt(choice) || 0]);

    console.log(`\nOpening browser with proxy ${proxy.server}...`);
    console.log("Log into LinkedIn manually — solve any challenges that appear.");
    console.log("Once you're on the feed/home page, come back here and press Enter.\n");

    const browser = await puppeteer.launch({
        headless: false,
        args: [
            `--proxy-server=http://${proxy.server}`,
            "--disable-blink-features=AutomationControlled",
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
        ],
    });

    const page = await browser.newPage();
    await page.authenticate({ username: proxy.username, password: proxy.password });
    await page.setViewport({ width: 1280, height: 900 });
    await page.setUserAgent(USER_AGENT);
    await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
    });

    await page.goto("https://www.linkedin.com/login", {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
    });

    await prompt(">>> Press ENTER after you're logged in... ");

    const client = await page.createCDPSession();
    const { cookies } = await client.send("Network.getCookies", {
        urls: ["https://www.linkedin.com", "https://www.linkedin.com/feed/"],
    });

    const liAt = cookies.find((c) => c.name === "li_at");
    if (!liAt) {
        console.error("\nNo li_at cookie found — you may not be fully logged in. Try again.");
        await browser.close();
        process.exit(1);
    }

    const toSave = cookies.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path,
        expires: c.expires,
        httpOnly: c.httpOnly,
        secure: c.secure,
        sameSite: c.sameSite as "Strict" | "Lax" | "None" | undefined,
    }));

    saveCookies(toSave);
    console.log(`\nDone! ${cookies.length} cookies saved to ${COOKIE_PATH}`);
    console.log("The scraper will now use these cookies for all searches.");

    await browser.close();
}

main().catch(console.error);
