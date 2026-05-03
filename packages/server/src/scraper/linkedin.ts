import "dotenv/config";
import puppeteer from "puppeteer";
import type { Cookie, Browser, Page, HTTPResponse } from "puppeteer";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { createRedisConnection } from "../queue/connection.js";
import { uploadProfilePicture } from "../storage/r2.js";

export interface LinkedInExperience {
    title: string;
    company: string;
    duration: string;
    description: string;
}

export interface LinkedInEducation {
    school: string;
    degree: string;
    duration: string;
    description: string;
}

export interface LinkedInPerson {
    name: string;
    headline: string;
    location: string;
    profileUrl: string;
    pfpUrl: string;
    about: string;
    experience: LinkedInExperience[];
    education: LinkedInEducation[];
    languages: string[];
}

interface BasicSearchResult {
    name: string;
    headline: string;
    location: string;
    profileUrl: string;
    linkedInPfpUrl: string;
}

export interface SearchProgress {
    loaded: number;
    total: number;
    people: LinkedInPerson[];
}

export type ProgressCallback = (progress: SearchProgress) => void | Promise<void>;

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

const MAX_RESULTS = 20;
const PROFILE_CACHE_TTL = 14 * 24 * 60 * 60;
const SEARCH_CACHE_TTL = 3 * 24 * 60 * 60;
const DELAY_MIN_MS = 2_000;
const DELAY_MAX_MS = 5_000;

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
    try {
        return await redis.get(key);
    } catch {
        return null;
    }
}

async function cacheSet(key: string, value: string, ttl?: number): Promise<void> {
    try {
        if (ttl) {
            await redis.set(key, value, "EX", ttl);
        } else {
            await redis.set(key, value);
        }
    } catch {}
}

function shuffledProxies(): ParsedProxy[] {
    const arr = [...PARSED_PROXIES];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function randomDelay(): Promise<void> {
    const ms = DELAY_MIN_MS + Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS);
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function getLinkedInSlug(profileUrl: string): string {
    const match = profileUrl.match(/\/in\/([^/?#]+)/);
    return match ? match[1] : "";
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

function buildSearchUrl(
    companyId: string | null,
    schoolId: string | null,
    school: string,
    company: string,
    page = 1,
): string {
    if (companyId || schoolId) {
        const params = new URLSearchParams({ origin: "GLOBAL_SEARCH_HEADER" });
        if (companyId) params.set("currentCompany", JSON.stringify([companyId]));
        if (schoolId) params.set("schoolFilter", JSON.stringify([schoolId]));
        if (page > 1) params.set("page", String(page));
        return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
    }

    const keywords = `${school} ${company}`;
    const params = new URLSearchParams({
        keywords,
        origin: "GLOBAL_SEARCH_HEADER",
    });
    if (page > 1) params.set("page", String(page));
    return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
}

async function extractSearchResults(page: Page): Promise<BasicSearchResult[]> {
    await page
        .waitForSelector(".reusable-search__result-container, [data-chameleon-result-urn], .entity-result", {
            timeout: 15_000,
        })
        .catch(() => console.log("[Scraper] No result containers found"));

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await new Promise((r) => setTimeout(r, 1_500));

    return page.evaluate((): BasicSearchResult[] => {
        const cards = document.querySelectorAll(
            ".reusable-search__result-container, [data-chameleon-result-urn], .entity-result",
        );
        const results: BasicSearchResult[] = [];

        for (const card of cards) {
            const nameEl =
                card.querySelector("span[dir='ltr'] > span[aria-hidden='true']") ||
                card.querySelector("a[href*='/in/'] span[aria-hidden='true']");

            if (!nameEl) continue;
            const name = nameEl.textContent?.trim() || "";
            if (!name || name === "LinkedIn Member") continue;

            const linkEl = card.querySelector("a[href*='/in/']") as HTMLAnchorElement | null;
            if (!linkEl?.href) continue;

            const headlineEl =
                card.querySelector("div.t-14.t-black.t-normal") ||
                card.querySelector(".entity-result__primary-subtitle");

            let locationEl: Element | null = null;
            for (const el of card.querySelectorAll("div.t-14.t-normal")) {
                if (!el.classList.contains("t-black")) {
                    locationEl = el;
                    break;
                }
            }
            locationEl ??= card.querySelector(".entity-result__secondary-subtitle");

            const imgEl =
                (card.querySelector(".presence-entity__image") as HTMLImageElement) ||
                (card.querySelector(".ivm-view-attr__img--centered") as HTMLImageElement) ||
                (card.querySelector("img[src*='media.licdn.com']") as HTMLImageElement);

            results.push({
                name,
                headline: headlineEl?.textContent?.trim() || "",
                location: locationEl?.textContent?.trim() || "",
                profileUrl: linkEl.href,
                linkedInPfpUrl: imgEl?.src || "",
            });
        }

        return results;
    });
}

async function downloadImageViaPage(
    page: Page,
    url: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
    if (!url || url.includes("ghost-person") || url.startsWith("data:")) return null;

    try {
        const result = await page.evaluate(async (imgUrl: string) => {
            try {
                const res = await fetch(imgUrl);
                if (!res.ok) return null;
                const ct = res.headers.get("content-type") || "image/jpeg";
                const buf = await res.arrayBuffer();
                return { data: Array.from(new Uint8Array(buf)), contentType: ct };
            } catch {
                return null;
            }
        }, url);

        if (!result) return null;
        return { buffer: Buffer.from(result.data), contentType: result.contentType };
    } catch {
        return null;
    }
}

interface ProfileScrapeResult {
    about: string;
    pfpUrl: string;
    experience: LinkedInExperience[];
    education: LinkedInEducation[];
    languages: string[];
}

function emptyProfileResult(): ProfileScrapeResult {
    return { about: "", pfpUrl: "", experience: [], education: [], languages: [] };
}

async function scrapeProfilePage(
    page: Page,
    profileUrl: string,
): Promise<ProfileScrapeResult> {
    try {
        const status = await navigateSafe(page, profileUrl, 30_000);
        if (status !== "ok") {
            console.log(`[Scraper] Profile nav status: ${status} for ${profileUrl}`);
            return emptyProfileResult();
        }

        await page
            .waitForSelector(".text-body-medium, .pv-top-card", { timeout: 10_000 })
            .catch(() => {});

        await new Promise((r) => setTimeout(r, 1_000));

        return page.evaluate(() => {
            function txt(el: Element | null | undefined): string {
                return el?.textContent?.trim() || "";
            }

            function sectionItems(id: string): Element[] {
                const heading = document.querySelector(`#${id}`);
                if (!heading) return [];
                const section = heading.closest("section");
                if (!section) return [];
                return Array.from(
                    section.querySelectorAll(
                        "li.artdeco-list__item, li.pvs-list__paged-list-item",
                    ),
                );
            }

            let about = "";
            const aboutSection = document.querySelector("#about");
            if (aboutSection) {
                const container = aboutSection.closest("section");
                const textEl =
                    container?.querySelector(
                        ".inline-show-more-text span[aria-hidden='true']",
                    ) ||
                    container?.querySelector(
                        ".pv-shared-text-with-see-more span[aria-hidden='true']",
                    ) ||
                    container?.querySelector(".full-width span[aria-hidden='true']");
                about = txt(textEl);
            }

            const pfpImg =
                (document.querySelector(
                    ".pv-top-card-profile-picture__image--show",
                ) as HTMLImageElement) ||
                (document.querySelector(
                    "img.profile-photo-edit__preview",
                ) as HTMLImageElement) ||
                (document.querySelector(
                    ".pv-top-card__photo img",
                ) as HTMLImageElement) ||
                (document.querySelector(
                    "img[src*='media.licdn.com'][width='200']",
                ) as HTMLImageElement);
            const pfpUrl = pfpImg?.src || "";

            const experience: Array<{
                title: string;
                company: string;
                duration: string;
                description: string;
            }> = [];
            for (const item of sectionItems("experience")) {
                const titleEl = item.querySelector(
                    ".t-bold > span[aria-hidden='true']",
                );
                if (!titleEl) continue;

                const normalSpans = item.querySelectorAll(
                    ".t-14.t-normal:not(.t-black--light) span[aria-hidden='true']",
                );
                const lightSpans = item.querySelectorAll(
                    ".t-14.t-normal.t-black--light span[aria-hidden='true']",
                );
                const descEl =
                    item.querySelector(
                        ".inline-show-more-text span[aria-hidden='true']",
                    ) ||
                    item.querySelector(
                        ".pv-shared-text-with-see-more span[aria-hidden='true']",
                    );

                experience.push({
                    title: txt(titleEl),
                    company: txt(normalSpans[0]),
                    duration: txt(lightSpans[0]),
                    description: txt(descEl),
                });
            }

            const education: Array<{
                school: string;
                degree: string;
                duration: string;
                description: string;
            }> = [];
            for (const item of sectionItems("education")) {
                const schoolEl = item.querySelector(
                    ".t-bold > span[aria-hidden='true']",
                );
                if (!schoolEl) continue;

                const normalSpans = item.querySelectorAll(
                    ".t-14.t-normal:not(.t-black--light) span[aria-hidden='true']",
                );
                const lightSpans = item.querySelectorAll(
                    ".t-14.t-normal.t-black--light span[aria-hidden='true']",
                );
                const descEl = item.querySelector(
                    ".inline-show-more-text span[aria-hidden='true']",
                );

                education.push({
                    school: txt(schoolEl),
                    degree: txt(normalSpans[0]),
                    duration: txt(lightSpans[0]),
                    description: txt(descEl),
                });
            }

            const languages: string[] = [];
            for (const item of sectionItems("languages")) {
                const langEl = item.querySelector(
                    ".t-bold > span[aria-hidden='true']",
                );
                if (!langEl) continue;
                const profEl = item.querySelector(
                    ".t-14.t-normal.t-black--light span[aria-hidden='true']",
                );
                const name = txt(langEl);
                const prof = txt(profEl);
                languages.push(prof ? `${name} (${prof})` : name);
            }

            return { about, pfpUrl, experience, education, languages };
        });
    } catch (err) {
        console.log(
            `[Scraper] Profile scrape error: ${(err as Error).message.substring(0, 100)}`,
        );
        return emptyProfileResult();
    }
}

async function trySearchAll(
    school: string,
    company: string,
    cookies: Cookie[],
    proxy: ParsedProxy,
    onProgress?: ProgressCallback,
): Promise<{ results: LinkedInPerson[]; status: NavStatus }> {
    const browser = await launchBrowser(proxy);
    try {
        const page = await setupPage(browser, cookies, proxy);

        const feedStatus = await navigateSafe(page, "https://www.linkedin.com/feed/");
        if (feedStatus !== "ok") return { results: [], status: feedStatus };

        const companyId = await resolveEntityId(page, company, "COMPANY");
        const schoolId = await resolveEntityId(page, school, "SCHOOL");
        console.log(`[Scraper] Search (companyId=${companyId}, schoolId=${schoolId})`);

        const searchUrl1 = buildSearchUrl(companyId, schoolId, school, company, 1);
        const status1 = await navigateSafe(page, searchUrl1, 45_000);
        if (status1 !== "ok") return { results: [], status: status1 };

        let basicResults = await extractSearchResults(page);
        console.log(`[Scraper] Page 1: found ${basicResults.length} people`);

        if (basicResults.length < MAX_RESULTS) {
            await randomDelay();
            const searchUrl2 = buildSearchUrl(companyId, schoolId, school, company, 2);
            const status2 = await navigateSafe(page, searchUrl2, 45_000);
            if (status2 === "ok") {
                const page2Results = await extractSearchResults(page);
                console.log(`[Scraper] Page 2: found ${page2Results.length} people`);
                basicResults = [...basicResults, ...page2Results];
            }
        }

        const seen = new Set<string>();
        basicResults = basicResults.filter((p) => {
            const slug = getLinkedInSlug(p.profileUrl);
            if (!slug || seen.has(slug)) return false;
            seen.add(slug);
            return true;
        });
        basicResults = basicResults.slice(0, MAX_RESULTS);

        const total = basicResults.length;
        console.log(`[Scraper] Will enrich ${total} profiles`);

        const people: LinkedInPerson[] = basicResults.map((b) => ({
            name: b.name,
            headline: b.headline,
            location: b.location,
            profileUrl: b.profileUrl,
            pfpUrl: b.linkedInPfpUrl,
            about: "",
            experience: [],
            education: [],
            languages: [],
        }));

        await onProgress?.({ loaded: 0, total, people: [...people] });

        for (let i = 0; i < basicResults.length; i++) {
            const basic = basicResults[i];
            const slug = getLinkedInSlug(basic.profileUrl);

            if (slug) {
                const cacheKey = `profile-cache:${slug}`;
                const cachedProfile = await cacheGet(cacheKey);

                if (cachedProfile) {
                    console.log(`[Scraper] Profile cache hit: ${basic.name}`);
                    people[i] = JSON.parse(cachedProfile) as LinkedInPerson;
                    await onProgress?.({ loaded: i + 1, total, people: [...people] });
                    continue;
                }
            }

            if (i > 0) await randomDelay();

            console.log(`[Scraper] Enriching ${i + 1}/${total}: ${basic.name}`);
            const profileData = await scrapeProfilePage(page, basic.profileUrl);

            let pfpUrl = people[i].pfpUrl;
            const pfpSourceUrl = profileData.pfpUrl || basic.linkedInPfpUrl;
            if (pfpSourceUrl && slug) {
                const imgData = await downloadImageViaPage(page, pfpSourceUrl);
                if (imgData) {
                    const ext = imgData.contentType.includes("png") ? "png" : "jpg";
                    const r2Url = await uploadProfilePicture(
                        `${slug}.${ext}`,
                        imgData.buffer,
                        imgData.contentType,
                    );
                    pfpUrl = r2Url || pfpSourceUrl;
                }
            }

            people[i] = {
                ...people[i],
                pfpUrl,
                about: profileData.about,
                experience: profileData.experience,
                education: profileData.education,
                languages: profileData.languages,
            };

            if (slug) {
                await cacheSet(`profile-cache:${slug}`, JSON.stringify(people[i]), PROFILE_CACHE_TTL);
            }

            await onProgress?.({ loaded: i + 1, total, people: [...people] });
        }

        return { results: people, status: "ok" };
    } finally {
        await browser.close();
    }
}

export async function searchLinkedIn(
    school: string,
    company: string,
    onProgress?: ProgressCallback,
): Promise<LinkedInPerson[]> {
    const searchCacheKey = `search-cache:${school.toLowerCase().trim()}:${company.toLowerCase().trim()}`;
    const cachedSearch = await cacheGet(searchCacheKey);
    if (cachedSearch) {
        console.log("[Scraper] Search cache hit");
        const results = JSON.parse(cachedSearch) as LinkedInPerson[];
        await onProgress?.({ loaded: results.length, total: results.length, people: results });
        return results;
    }

    const cookies = loadCookies();
    if (!cookies) {
        throw new Error("No LinkedIn session cookies. Run `bun run src/scraper/login.ts` first.");
    }

    for (const proxy of shuffledProxies()) {
        const label = proxy.server;
        console.log(`[Scraper] Trying ${label}...`);

        try {
            const { results, status } = await trySearchAll(school, company, cookies, proxy, onProgress);

            if (status === "rate_limited") {
                console.log(`[Scraper] ${label} → rate limited, trying next`);
                continue;
            }
            if (status === "auth_failed") {
                throw new Error("LinkedIn session expired. Run `bun run src/scraper/login.ts` again.");
            }

            if (results.length > 0) {
                await cacheSet(searchCacheKey, JSON.stringify(results), SEARCH_CACHE_TTL);
            }

            console.log(`[Scraper] Done: ${results.length} profiles enriched`);
            return results;
        } catch (err) {
            const msg = (err as Error).message;
            if (msg.includes("session expired")) throw err;
            console.log(`[Scraper] ${label} → ${msg.substring(0, 100)}, trying next`);
        }
    }

    throw new Error("All proxies rate-limited. Wait ~15 min and try again.");
}
