import "dotenv/config";
import { loadCookies, parseProxy, USER_AGENT } from "./linkedin.js";
import puppeteer from "puppeteer";

const PROFILE_URL = process.argv[2] || "https://www.linkedin.com/in/williamhgates";

async function main() {
    const cookies = loadCookies();
    if (!cookies) {
        console.error("No cookies. Run login.ts first.");
        process.exit(1);
    }

    const proxyRaw = (process.env.PROXY_URLS || "").split(",").filter(Boolean)[0];
    if (!proxyRaw) {
        console.error("No PROXY_URLS configured.");
        process.exit(1);
    }
    const proxy = parseProxy(proxyRaw);

    console.log(`Launching browser via ${proxy.server}...`);
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            `--proxy-server=http://${proxy.server}`,
            "--disable-blink-features=AutomationControlled",
            "--no-sandbox",
        ],
    });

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

    // Navigate to feed first to verify auth
    console.log("Navigating to feed...");
    await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 30000 });
    const feedUrl = page.url();
    console.log(`Feed URL: ${feedUrl}`);
    if (feedUrl.includes("/login") || feedUrl.includes("/authwall")) {
        console.error("Auth failed — redirected to login.");
        await browser.close();
        process.exit(1);
    }
    console.log("Auth OK.\n");

    // Navigate to profile
    console.log(`Navigating to ${PROFILE_URL}...`);
    await page.goto(PROFILE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });

    // Wait for content to load, then scroll to trigger lazy sections
    await page.waitForSelector("main", { timeout: 10000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2000));

    // Scroll down and back up to load lazy sections
    await page.evaluate(async () => {
        const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
        for (let i = 0; i < 10; i++) {
            window.scrollBy(0, 600);
            await delay(400);
        }
        window.scrollTo(0, 0);
        await delay(500);
    });
    await new Promise((r) => setTimeout(r, 2000));

    const currentUrl = page.url();
    console.log(`Current URL: ${currentUrl}\n`);

    // Dump diagnostics
    const diagnostics = await page.evaluate(() => {
        const results: string[] = [];

        // 1. What's in <main>?
        const main = document.querySelector("main");
        if (!main) {
            results.push("=== NO <main> FOUND ===");
        } else {
            results.push(`=== <main> has ${main.children.length} direct children ===`);
        }

        // 2. All h1 elements
        const h1s = document.querySelectorAll("h1");
        results.push(`\n=== h1 elements (${h1s.length}) ===`);
        h1s.forEach((h1, i) => {
            results.push(`  [${i}] text="${h1.textContent?.trim()}" classes="${h1.className}"`);
            // parent chain for context
            let parent = h1.parentElement;
            const chain: string[] = [];
            for (let j = 0; j < 3 && parent; j++) {
                chain.push(`${parent.tagName}.${parent.className.split(" ").slice(0, 3).join(".")}`);
                parent = parent.parentElement;
            }
            results.push(`       parents: ${chain.join(" > ")}`);
        });

        // 3. All <section> elements — look for section headings
        const sections = document.querySelectorAll("section");
        results.push(`\n=== sections (${sections.length}) ===`);
        sections.forEach((sec, i) => {
            const h2 = sec.querySelector("h2");
            const id = sec.id || "(no id)";
            const h2Text = h2?.textContent?.trim() || "(no h2)";
            const childCount = sec.children.length;
            results.push(`  [${i}] id="${id}" h2="${h2Text}" children=${childCount} classes="${sec.className.substring(0, 80)}"`);
        });

        // 4. Profile top card — try various selectors
        results.push("\n=== Top card selector probing ===");

        const probes = [
            "h1",
            ".text-body-medium",
            ".text-body-small",
            ".pv-top-card",
            ".pv-text-details__about-this-profile-entrypoint",
            "[data-generated-suggestion-chip]",
            ".artdeco-entity-lockup__title",
            ".artdeco-entity-lockup__subtitle",
            ".mt2 .text-body-medium",
            ".ph5 h1",
            ".ph5 .text-body-medium",
        ];

        for (const sel of probes) {
            const els = document.querySelectorAll(sel);
            if (els.length > 0) {
                const texts = Array.from(els).slice(0, 3).map(e => `"${e.textContent?.trim().substring(0, 80)}"`);
                results.push(`  ${sel} → ${els.length} matches: ${texts.join(", ")}`);
            } else {
                results.push(`  ${sel} → 0 matches`);
            }
        }

        // 5. Dump the first section's inner HTML (usually the top card)
        if (sections.length > 0) {
            results.push(`\n=== First section inner structure (first 3000 chars) ===`);
            const firstSection = sections[0];
            // Get a simplified DOM view
            function simplifyDom(el: Element, depth: number = 0): string {
                if (depth > 5) return "";
                const indent = "  ".repeat(depth);
                const tag = el.tagName.toLowerCase();
                const cls = el.className ? `.${el.className.toString().split(" ").filter(c => c && !c.startsWith("ember")).slice(0, 4).join(".")}` : "";
                const id = el.id ? `#${el.id}` : "";
                const text = el.childNodes.length === 1 && el.childNodes[0].nodeType === 3
                    ? ` "${el.textContent?.trim().substring(0, 60)}"` : "";
                let result = `${indent}<${tag}${id}${cls}>${text}\n`;
                for (const child of el.children) {
                    result += simplifyDom(child, depth + 1);
                }
                return result;
            }
            results.push(simplifyDom(firstSection).substring(0, 3000));
        }

        // 6. Experience section structure
        const expSection = (() => {
            for (const sec of document.querySelectorAll("section")) {
                const h2 = sec.querySelector("h2");
                if (h2 && h2.textContent?.trim().toLowerCase().startsWith("experience")) return sec;
            }
            return null;
        })();
        if (expSection) {
            results.push("\n=== Experience section: first <li> structure ===");
            const firstLi = expSection.querySelector("li");
            if (firstLi) {
                function simplifyDom2(el: Element, depth: number = 0): string {
                    if (depth > 5) return "";
                    const indent = "  ".repeat(depth);
                    const tag = el.tagName.toLowerCase();
                    const cls = el.className ? `.${el.className.toString().split(" ").filter(c => c && !c.startsWith("ember")).slice(0, 4).join(".")}` : "";
                    const ariaHidden = el.getAttribute("aria-hidden") ? `[aria-hidden]` : "";
                    const text = el.childNodes.length === 1 && el.childNodes[0].nodeType === 3
                        ? ` "${el.textContent?.trim().substring(0, 80)}"` : "";
                    let result = `${indent}<${tag}${cls}${ariaHidden}>${text}\n`;
                    for (const child of el.children) {
                        result += simplifyDom2(child, depth + 1);
                    }
                    return result;
                }
                results.push(simplifyDom2(firstLi).substring(0, 2000));
            } else {
                results.push("  No <li> found in experience section");
            }
        } else {
            results.push("\n=== No experience section found ===");
        }

        // 7. About section
        const aboutSection = (() => {
            for (const sec of document.querySelectorAll("section")) {
                const h2 = sec.querySelector("h2");
                if (h2 && h2.textContent?.trim().toLowerCase().startsWith("about")) return sec;
            }
            return null;
        })();
        if (aboutSection) {
            results.push("\n=== About section found ===");
            const spans = aboutSection.querySelectorAll("span");
            results.push(`  Total spans: ${spans.length}`);
            spans.forEach((sp, i) => {
                if (i < 5) {
                    const ah = sp.getAttribute("aria-hidden");
                    results.push(`  span[${i}] aria-hidden=${ah} text="${sp.textContent?.trim().substring(0, 100)}"`);
                }
            });
        } else {
            results.push("\n=== No about section found ===");
        }

        // 8. Education section
        const eduSection2 = (() => {
            for (const sec of document.querySelectorAll("section")) {
                const h2 = sec.querySelector("h2");
                if (h2 && h2.textContent?.trim().toLowerCase().startsWith("education")) return sec;
            }
            return null;
        })();
        if (eduSection2) {
            results.push("\n=== Education section: first <li> detailed ===");
            const firstLi = eduSection2.querySelector("li");
            if (firstLi) {
                function simplifyDom3(el: Element, depth: number = 0): string {
                    if (depth > 6) return "";
                    const indent = "  ".repeat(depth);
                    const tag = el.tagName.toLowerCase();
                    const cls = el.className ? `.${el.className.toString().split(" ").filter(c => c && !c.startsWith("ember")).slice(0, 4).join(".")}` : "";
                    const ariaHidden = el.getAttribute("aria-hidden") ? `[aria-hidden]` : "";
                    const text = el.childNodes.length === 1 && el.childNodes[0].nodeType === 3
                        ? ` "${el.textContent?.trim().substring(0, 80)}"` : "";
                    let result = `${indent}<${tag}${cls}${ariaHidden}>${text}\n`;
                    for (const child of el.children) {
                        result += simplifyDom3(child, depth + 1);
                    }
                    return result;
                }
                results.push(simplifyDom3(firstLi).substring(0, 2500));
            }
        } else {
            results.push("\n=== No education section found ===");
        }

        // 9. Top card section (the one with the person's name as h2) — full structure
        const knownHeadings = ["about", "experience", "education", "skills", "languages", "featured", "activity", "interests", "publications", "certifications", "people you may know", "you might like", "courses", "volunteer", "honors", "recommendations", "projects"];
        let topCardSection: Element | null = null;
        for (const sec of document.querySelectorAll("section")) {
            const h2 = sec.querySelector("h2");
            if (!h2) continue;
            const text = h2.textContent?.trim().toLowerCase() || "";
            if (text.includes("notification")) continue;
            if (knownHeadings.some(h => text.startsWith(h))) continue;
            topCardSection = sec;
            break;
        }
        if (topCardSection) {
            results.push("\n=== Top card section (full structure, 4000 chars) ===");
            function simplifyDom4(el: Element, depth: number = 0): string {
                if (depth > 7) return "";
                const indent = "  ".repeat(depth);
                const tag = el.tagName.toLowerCase();
                const cls = el.className ? `.${el.className.toString().split(" ").filter(c => c && !c.startsWith("ember")).slice(0, 3).join(".")}` : "";
                const ariaHidden = el.getAttribute("aria-hidden") ? `[ah]` : "";
                const role = el.getAttribute("role") ? `[role=${el.getAttribute("role")}]` : "";
                const href = (el as HTMLAnchorElement).href && tag === "a" ? `[href]` : "";
                const src = (el as HTMLImageElement).src && tag === "img" ? `[src="${(el as HTMLImageElement).src.substring(0, 60)}..."]` : "";
                const text = el.childNodes.length === 1 && el.childNodes[0].nodeType === 3
                    ? ` "${el.textContent?.trim().substring(0, 80)}"` : "";
                let result = `${indent}<${tag}${cls}${ariaHidden}${role}${href}${src}>${text}\n`;
                for (const child of el.children) {
                    result += simplifyDom4(child, depth + 1);
                }
                return result;
            }
            results.push(simplifyDom4(topCardSection).substring(0, 4000));
        } else {
            results.push("\n=== Could not identify top card section ===");
        }

        // 10. Dump ALL text content from all sections with their h2 headings
        results.push("\n=== All section text snippets ===");
        for (const sec of document.querySelectorAll("section")) {
            const h2 = sec.querySelector("h2");
            const heading = h2?.textContent?.trim() || "(no heading)";
            const allText = sec.textContent?.trim().substring(0, 200) || "";
            results.push(`  "${heading}": ${allText.replace(/\s+/g, " ").substring(0, 180)}`);
        }

        // 11. All <p> elements in top card with their text (to find headline/location)
        if (topCardSection) {
            results.push("\n=== All <p> elements in top card section ===");
            const ps = topCardSection.querySelectorAll("p");
            ps.forEach((p, i) => {
                const text = p.textContent?.trim() || "";
                if (text) {
                    results.push(`  p[${i}] classes="${p.className.substring(0, 60)}" text="${text.substring(0, 120)}"`);
                }
            });

            results.push("\n=== All <span> in top card ===");
            const spans = topCardSection.querySelectorAll("span");
            spans.forEach((sp, i) => {
                const text = sp.textContent?.trim() || "";
                if (text && text.length > 1) {
                    const ah = sp.getAttribute("aria-hidden");
                    results.push(`  span[${i}] ah=${ah} classes="${sp.className.substring(0, 40)}" text="${text.substring(0, 100)}"`);
                }
            });
        }

        // 12. Full page text dump (first 2000 chars from main) for debugging
        results.push("\n=== Full main text (first 2000 chars, whitespace normalized) ===");
        const mainText = (document.querySelector("main")?.textContent || "")
            .replace(/\s+/g, " ").trim().substring(0, 2000);
        results.push(mainText);

        return results.join("\n");
    });

    console.log(diagnostics);

    // Now test the detail page URLs for experience/education
    const slug = PROFILE_URL.match(/\/in\/([^/?#]+)/)?.[1] || "";
    const detailPages = [
        { name: "experience", url: `https://www.linkedin.com/in/${slug}/details/experience/` },
        { name: "education", url: `https://www.linkedin.com/in/${slug}/details/education/` },
        { name: "skills", url: `https://www.linkedin.com/in/${slug}/details/skills/` },
    ];

    for (const dp of detailPages) {
        console.log(`\n\n========== DETAIL PAGE: ${dp.name} ==========`);
        console.log(`Navigating to ${dp.url}...`);
        await page.goto(dp.url, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 3000));

        // Scroll to load lazy content
        await page.evaluate(async () => {
            const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
            for (let i = 0; i < 5; i++) {
                window.scrollBy(0, 500);
                await delay(300);
            }
        });
        await new Promise((r) => setTimeout(r, 1500));

        const detailDiag = await page.evaluate(() => {
            const results: string[] = [];
            const curUrl = window.location.href;
            results.push(`Current URL: ${curUrl}`);

            // Check if redirected
            if (curUrl.includes("/login") || curUrl.includes("/authwall")) {
                results.push("REDIRECTED TO LOGIN/AUTHWALL");
                return results.join("\n");
            }

            const main = document.querySelector("main");
            results.push(`<main> present: ${!!main}`);

            // All sections
            const sections = document.querySelectorAll("section");
            results.push(`Sections: ${sections.length}`);
            sections.forEach((sec, i) => {
                const h2 = sec.querySelector("h2");
                results.push(`  [${i}] h2="${h2?.textContent?.trim() || "(none)"}"`);
            });

            // All list items
            const lis = document.querySelectorAll("li");
            results.push(`\nTotal <li>: ${lis.length}`);

            // Look for role=listitem or structured data
            const listItems = document.querySelectorAll("[role='listitem'], li");
            results.push(`listitem/li: ${listItems.length}`);

            // Dump full main text
            const mainText = (main?.textContent || "")
                .replace(/\s+/g, " ").trim();
            results.push(`\nFull text (2000 chars):\n${mainText.substring(0, 2000)}`);

            // Look for common detail page patterns
            const allPs = document.querySelectorAll("p");
            results.push(`\nAll <p> with text (first 20):`);
            let pCount = 0;
            allPs.forEach((p) => {
                const text = p.textContent?.trim();
                if (text && pCount < 20) {
                    results.push(`  p: "${text.substring(0, 120)}"`);
                    pCount++;
                }
            });

            return results.join("\n");
        });
        console.log(detailDiag);
    }

    await browser.close();
    console.log("\nDone.");
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
