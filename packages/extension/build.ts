const isWatch = process.argv.includes("--watch");

async function build() {
    // Bundle each entry point separately
    // Background service worker uses ESM (manifest declares "type": "module")
    // Content scripts and page scripts use IIFE (no module support in content scripts)
    const entrypoints = [
        { in: "src/background.ts", out: "background.js", format: "esm" as const },
        { in: "src/content.ts", out: "content.js", format: "iife" as const },
        { in: "src/popup.ts", out: "popup.js", format: "iife" as const },
        { in: "src/options.ts", out: "options.js", format: "iife" as const },
    ];

    for (const entry of entrypoints) {
        await Bun.build({
            entrypoints: [entry.in],
            outdir: "dist",
            naming: entry.out,
            target: "browser",
            minify: false,
            format: entry.format,
        });
    }

    // Copy static files to dist
    const staticFiles = [
        "src/popup.html",
        "src/popup.css",
        "src/options.html",
        "src/options.css",
        "manifest.json",
    ];

    for (const file of staticFiles) {
        const content = await Bun.file(file).text();
        const outName = file.includes("/") ? file.split("/").pop()! : file;
        await Bun.write(`dist/${outName}`, content);
    }

    console.log("Extension built to dist/");
}

build();

if (isWatch) {
    console.log("Watching for changes...");
    // In watch mode, rebuild on changes using fs.watch
    const { watch } = await import("fs");
    watch("src", { recursive: true }, () => {
        console.log("Rebuilding...");
        build();
    });
}
