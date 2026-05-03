import "dotenv/config";
import puppeteer from "puppeteer";
import type { Cookie, Browser, Page, HTTPResponse } from "puppeteer";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { createRedisConnection } from "../queue/connection.js";

export interface LinkedInPerson {
    name: string;
    headline: string;
    location: string;
    profileUrl: string;
}

export interface ParsedProxy {
    server: string;
    username: string;
    password: string;
}

export const USER_AGENT =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
    "AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/124.0.0.0 Safari/537.36";

export const COOKIE_PATH = join(import.meta.dir, "../../.linkedin-cookies.json");

export function parseProxy(raw: string): ParsedProxy {
    const url = new URL(raw);
    return {
        server: `${url.hostname}:${url.port}`,
        username: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
    };
}

const PARSED_PROXIES: ParsedProxy[] = (process.env.PROXY_URLS || "")
    .split(",")
    .filter(Boolean)
    .map(parseProxy);

if (PARSED_PROXIES.length === 0) {
    console.warn("[Scraper] PROXY_URLS is empty — scraping will fail");
}

const redis = createRedisConnection();

async function cacheGet(key: string): Promise<string | null> {
    try { return await redis.get(key); } catch { return null; }
}

async function cacheSet(key: string, value: string): Promise<void> {
    try { await redis.set(key, value); } catch { }
}

function shuffledProxies(): ParsedProxy[] {
    const arr = [...PARSED_PROXIES];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function loadCookies(): Cookie[] | null {
    try {
        if (!existsSync(COOKIE_PATH)) return null;
        const raw = readFileSync(COOKIE_PATH, "utf-8");
        const cookies: Cookie[] = JSON.parse(raw);
        const liAt = cookies.find((c) => c.name === "li_at");
        if (!liAt) return null;
        if (liAt.expires && liAt.expires > 0 && liAt.expires < Date.now() / 1000) return null;
        return cookies;
    } catch {
        return null;
    }
}

export function saveCookies(cookies: Cookie[]) {
    writeFileSync(COOKIE_PATH, JSON.stringify(cookies, null, 2));
}

function launchBrowser(proxy: ParsedProxy) {
    return puppeteer.launch({
        headless: true,
        args: [
            `--proxy-server=http://${proxy.server}`,
            "--disable-blink-features=AutomationControlled",
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
        ],
    });
}

async function setupPage(browser: Browser, cookies: Cookie[], proxy: ParsedProxy): Promise<Page> {
    const page = await browser.newPage();
    await page.authenticate({ username: proxy.username, password: proxy.password });
    await page.setViewport({ width: 1280, height: 900 });
    await page.setUserAgent(USER_AGENT);
    await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
    });

    const client = await page.createCDPSession();
    await Promise.all(
        cookies.map((c) =>
            client.send("Network.setCookie", {
                name: c.name,
                value: c.value,
                domain: c.domain,
                path: c.path || "/",
                secure: c.secure ?? true,
                httpOnly: c.httpOnly ?? false,
                sameSite: c.sameSite || "None",
                expires: c.expires && c.expires > 0 ? c.expires : undefined,
            }),
        ),
    );

    return page;
}

type NavStatus = "ok" | "rate_limited" | "auth_failed";

async function navigateSafe(page: Page, url: string, timeout = 30_000): Promise<NavStatus> {
    let response: HTTPResponse | null;
    try {
        response = await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    } catch (err) {
        const msg = (err as Error).message;
        if (msg.includes("ERR_TOO_MANY_REDIRECTS") || msg.includes("ERR_HTTP_RESPONSE_CODE_FAILURE")) {
            return "rate_limited";
        }
        throw err;
    }

    if (response?.status() === 429) return "rate_limited";

    await page.waitForSelector("body", { timeout: 5_000 }).catch(() => {});

    const currentUrl = page.url();
    if (currentUrl.includes("chrome-error")) return "rate_limited";
    if (currentUrl.includes("/login") || currentUrl.includes("/authwall")) return "auth_failed";

    return "ok";
}

async function resolveEntityId(page: Page, name: string, type: "COMPANY" | "SCHOOL"): Promise<string | null> {
    const cacheKey = `linkedin:${type.toLowerCase()}:${name.toLowerCase().trim()}`;

    const cached = await cacheGet(cacheKey);
    if (cached) {
        console.log(`[Scraper] Cache hit: ${type} "${name}" → ${cached}`);
        return cached;
    }

    const searchType = type === "COMPANY" ? "companies" : "schools";
    const searchUrl =
        `https://www.linkedin.com/search/results/${searchType}/` +
        `?keywords=${encodeURIComponent(name)}&origin=SWITCH_SEARCH_VERTICAL`;

    console.log(`[Scraper] Resolving ${type} "${name}"...`);

    try {
        await page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    } catch (err) {
        console.log(`[Scraper] Navigation error resolving ${type}: ${(err as Error).message.substring(0, 100)}`);
        return null;
    }

    await page.waitForSelector("[data-chameleon-result-urn]", { timeout: 10_000 }).catch(() => {});

    const entityId = await page.evaluate(() => {
        const el = document.querySelector("[data-chameleon-result-urn]");
        if (!el) return null;
        const urn = el.getAttribute("data-chameleon-result-urn") || "";
        const match = urn.match(/:(\d+)$/);
        return match ? match[1] : null;
    });

    if (entityId) {
        console.log(`[Scraper] Resolved ${type} "${name}" → ${entityId}`);
        await cacheSet(cacheKey, entityId);
    } else {
        console.log(`[Scraper] No ${type} result for "${name}"`);
    }

    return entityId;
}

function buildSearchUrl(companyId: string | null, schoolId: string | null, school: string, company: string): string {
    if (companyId || schoolId) {
        const params = new URLSearchParams({ origin: "GLOBAL_SEARCH_HEADER" });
        if (companyId) params.set("currentCompany", JSON.stringify([companyId]));
        if (schoolId) params.set("schoolFilter", JSON.stringify([schoolId]));
        return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
    }

    const keywords = `${school} ${company}`;
    return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(keywords)}&origin=GLOBAL_SEARCH_HEADER`;
}

async function trySearch(
    school: string,
    company: string,
    cookies: Cookie[],
    proxy: ParsedProxy,
): Promise<{ result: LinkedInPerson | null; status: NavStatus }> {
    const browser = await launchBrowser(proxy);
    try {
        const page = await setupPage(browser, cookies, proxy);

        const feedStatus = await navigateSafe(page, "https://www.linkedin.com/feed/");
        if (feedStatus !== "ok") return { result: null, status: feedStatus };

        const companyId = await resolveEntityId(page, company, "COMPANY");
        const schoolId = await resolveEntityId(page, school, "SCHOOL");

        const searchUrl = buildSearchUrl(companyId, schoolId, school, company);
        console.log(`[Scraper] Search (companyId=${companyId}, schoolId=${schoolId})`);

        const searchStatus = await navigateSafe(page, searchUrl, 45_000);
        if (searchStatus !== "ok") return { result: null, status: searchStatus };

        await page
            .waitForSelector(".reusable-search__result-container, [data-chameleon-result-urn], .entity-result", { timeout: 15_000 })
            .catch(() => console.log("[Scraper] No result containers found"));

        const person = await page.evaluate((): LinkedInPerson | null => {
            const card =
                document.querySelector(".reusable-search__result-container") ||
                document.querySelector("[data-chameleon-result-urn]") ||
                document.querySelector(".entity-result");
            if (!card) return null;

            const nameEl =
                card.querySelector("span[dir='ltr'] > span[aria-hidden='true']") ||
                card.querySelector("a[href*='/in/'] span[aria-hidden='true']");

            const linkEl = card.querySelector("a[href*='/in/']") as HTMLAnchorElement | null;

            const headlineEl =
                card.querySelector("div.t-14.t-black.t-normal") ||
                card.querySelector(".entity-result__primary-subtitle");

            let locationEl: Element | null = null;
            for (const el of card.querySelectorAll("div.t-14.t-normal")) {
                if (!el.classList.contains("t-black")) { locationEl = el; break; }
            }
            locationEl ??= card.querySelector(".entity-result__secondary-subtitle");

            return {
                name: nameEl?.textContent?.trim() || "Unknown",
                headline: headlineEl?.textContent?.trim() || "",
                location: locationEl?.textContent?.trim() || "",
                profileUrl: linkEl?.href || "",
            };
        });

        return { result: person, status: "ok" };
    } finally {
        await browser.close();
    }
}

export async function searchLinkedIn(school: string, company: string): Promise<LinkedInPerson | null> {
    const cookies = loadCookies();
    if (!cookies) {
        throw new Error("No LinkedIn session cookies. Run `bun run src/scraper/login.ts` first.");
    }

    for (const proxy of shuffledProxies()) {
        const label = proxy.server;
        console.log(`[Scraper] Trying ${label}...`);

        try {
            const { result, status } = await trySearch(school, company, cookies, proxy);

            if (status === "rate_limited") {
                console.log(`[Scraper] ${label} → rate limited, trying next`);
                continue;
            }
            if (status === "auth_failed") {
                throw new Error("LinkedIn session expired. Run `bun run src/scraper/login.ts` again.");
            }

            console.log("[Scraper] Result:", result);
            return result;
        } catch (err) {
            const msg = (err as Error).message;
            if (msg.includes("session expired")) throw err;
            console.log(`[Scraper] ${label} → ${msg.substring(0, 100)}, trying next`);
        }
    }

    throw new Error("All proxies rate-limited. Wait ~15 min and try again.");
}
