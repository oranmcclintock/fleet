#!/usr/bin/env node
/**
 * Reusable Gate B Low-Token Local Visual UI, iOS PWA & GEO Audit (STYLE_BIBLE.md v1)
 * Usage (from the app root):
 *   node <harness>/templates/ui-kit/playwright-audit.mjs <baseUrl> \
 *     [--serve="<local dev command>"] [--ready-timeout=30000] \
 *     [--routes=/,/settings] [--themes=light] [--full-page] \
 *     [--pwa] [--expect-sw] [--geo] [--no-style-checks] \
 *     [--interactions=./audit-interactions.mjs] [--allow-no-axe] [--out=./.audit-screenshots]
 *
 * Resolves playwright / playwright-core from the app's node_modules first, then
 * falls back to $FLEET_PLAYWRIGHT_DIR or ~/.cache/fleet-playwright using system Chromium.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const baseUrl = args.find((a) => !a.startsWith("--"));
if (!baseUrl) {
  console.error(
    "Usage: node playwright-audit.mjs <baseUrl> [--serve='<cmd>'] [--routes=/] [--themes=light] [--full-page] [--pwa] [--expect-sw] [--geo] [--no-style-checks] [--interactions=./hook.mjs] [--allow-no-axe] [--out=./.audit-screenshots]"
  );
  process.exit(2);
}

const getArg = (prefix, fallback = null) => {
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};

const routes = (getArg("--routes=", "/") || "/").split(",").filter(Boolean);
const themes = (getArg("--themes=", "light") || "light")
  .split(",")
  .map((t) => t.trim().toLowerCase())
  .filter((t) => t === "light" || t === "dark");
if (!themes.length) themes.push("light");

const serveCmd = getArg("--serve=");
const readyTimeoutMs = Number(getArg("--ready-timeout=", "30000")) || 30000;
const fullPage = args.includes("--full-page");
const checkPwa = args.includes("--pwa");
const expectSw = args.includes("--expect-sw");
const checkGeo = args.includes("--geo");
const noStyleChecks = args.includes("--no-style-checks");
const allowNoAxe = args.includes("--allow-no-axe");
const interactionsArg = getArg("--interactions=");
const outDir = getArg("--out=", "./.audit-screenshots");
fs.mkdirSync(outDir, { recursive: true });

// Resolve playwright/playwright-core and @axe-core/playwright from app CWD first,
// then fall back to shared ~/.cache/fleet-playwright so non-Node apps work with zero bloat.
const sharedCacheDir = process.env.FLEET_PLAYWRIGHT_DIR || path.join(os.homedir(), ".cache", "fleet-playwright");
const requireRoots = [
  path.join(process.cwd(), "package.json"),
  path.join(sharedCacheDir, "package.json"),
];

function resolveFromRoots(pkgNames) {
  for (const root of requireRoots) {
    let req;
    try {
      req = createRequire(root);
    } catch {
      continue;
    }
    for (const pkg of pkgNames) {
      try {
        return { mod: req(pkg), pkg };
      } catch {
        // try next
      }
    }
  }
  return null;
}

const pwResolved = resolveFromRoots(["playwright", "playwright-core"]);
if (!pwResolved) {
  console.error(
    `ERROR: playwright/playwright-core not resolvable from ${process.cwd()} or ${sharedCacheDir}.\n` +
      `Bootstrap once: mkdir -p ~/.cache/fleet-playwright && npm --prefix ~/.cache/fleet-playwright i playwright-core @axe-core/playwright`
  );
  process.exit(2);
}
const { chromium } = pwResolved.mod;

let AxeBuilder = null;
const axeResolved = resolveFromRoots(["@axe-core/playwright"]);
if (axeResolved) {
  AxeBuilder = axeResolved.mod.AxeBuilder ?? axeResolved.mod.default ?? axeResolved.mod;
} else {
  if (!allowNoAxe) {
    console.error(
      `ERROR: @axe-core/playwright not installed in ${process.cwd()} or ${sharedCacheDir}. ` +
        `Install it or pass --allow-no-axe (forces CONDITIONAL PASS).`
    );
    process.exit(2);
  }
  console.warn("WARN: @axe-core/playwright bypassed via --allow-no-axe; WCAG AA audit is UNVERIFIED.");
}

let runInteractions = null;
if (interactionsArg) {
  const hookPath = path.resolve(process.cwd(), interactionsArg);
  const mod = await import(pathToFileURL(hookPath).href);
  if (typeof mod.default !== "function") {
    console.error(`ERROR: --interactions module ${hookPath} must export a default async function(page, ctx).`);
    process.exit(2);
  }
  runInteractions = mod.default;
}

// Auto-detect system Chromium when using playwright-core or when env override is set.
function detectChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const candidates = ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"];
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return null;
}

async function isReachable(url) {
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(1500) });
    return res.status < 500;
  } catch {
    return false;
  }
}

let serverChild = null;
const serverLogs = [];

async function ensureServer() {
  if (await isReachable(baseUrl)) return;
  if (!serveCmd) {
    console.error(`ERROR: ${baseUrl} is not reachable and no --serve="<cmd>" was provided.`);
    process.exit(2);
  }
  serverChild = spawn(serveCmd, {
    shell: true,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const pushLog = (chunk) => {
    const text = chunk.toString().trim();
    if (!text) return;
    serverLogs.push(text);
    if (serverLogs.length > 15) serverLogs.shift();
  };
  serverChild.stdout?.on("data", pushLog);
  serverChild.stderr?.on("data", pushLog);

  const deadline = Date.now() + readyTimeoutMs;
  while (Date.now() < deadline) {
    if (serverChild.exitCode !== null) {
      console.error(`ERROR: --serve exited early (code ${serverChild.exitCode}):\n${serverLogs.join("\n")}`);
      process.exit(2);
    }
    if (await isReachable(baseUrl)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  console.error(`ERROR: --serve did not become ready at ${baseUrl} within ${readyTimeoutMs}ms:\n${serverLogs.join("\n")}`);
  stopServer();
  process.exit(2);
}

function stopServer() {
  if (!serverChild || serverChild.exitCode !== null) return;
  try {
    process.kill(-serverChild.pid, "SIGTERM");
  } catch {
    try {
      serverChild.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
  setTimeout(() => {
    try {
      if (serverChild && serverChild.exitCode === null) process.kill(-serverChild.pid, "SIGKILL");
    } catch {
      // ignore
    }
  }, 500).unref();
}

process.on("SIGINT", () => {
  stopServer();
  process.exit(130);
});
process.on("SIGTERM", () => {
  stopServer();
  process.exit(143);
});

await ensureServer();

const viewports = [
  { name: "desktop", width: 1440, height: 900, hasTouch: false },
  { name: "mobile", width: 390, height: 844, hasTouch: true },
];

const failures = [];
const capturedTiles = [];

const detectedExe = detectChromiumExecutable();
const launchOpts =
  pwResolved.pkg === "playwright-core" || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? detectedExe
      ? { executablePath: detectedExe }
      : {}
    : {};

let browser;
try {
  try {
    browser = await chromium.launch(launchOpts);
  } catch (err) {
    if (detectedExe && !launchOpts.executablePath) {
      browser = await chromium.launch({ executablePath: detectedExe });
    } else {
      throw err;
    }
  }

  let checkedLlmsTxt = false;

  for (const theme of themes) {
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        colorScheme: theme,
      });

      for (const route of routes) {
        const page = await context.newPage();
        const url = new URL(route, baseUrl).toString();
        const consoleErrors = [];
        const pageErrors = [];
        const httpErrors = [];

        page.on("console", (msg) => {
          if (msg.type() === "error") consoleErrors.push(msg.text());
        });
        page.on("pageerror", (err) => pageErrors.push(String(err)));
        page.on("response", (res) => {
          if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
        });

        await page.goto(url, { waitUntil: "load", timeout: 30000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(250);

        const metrics = await page.evaluate(
          async ({ isMobile, isPwa, shouldCheckSw, isGeo, skipStyle }) => {
            const doc = document.documentElement;
            const overflow = doc.scrollWidth > window.innerWidth + 1;
            const rootStyle = getComputedStyle(doc);
            const bgToken = rootStyle.getPropertyValue("--background").trim();

            const isVisible = (el) => {
              const st = getComputedStyle(el);
              if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            };

            const describeEl = (el) => {
              const tag = el.tagName.toLowerCase();
              const id = el.id ? `#${el.id}` : "";
              const txt = (el.textContent || "").trim().slice(0, 24).replace(/\s+/g, " ");
              return `${tag}${id}${txt ? `("${txt}")` : ""}`;
            };

            // 1. Blank / unrendered screen check
            const bodyText = (document.body?.innerText || "").trim();
            const hasVisualMedia = Boolean(document.querySelector("canvas, svg, img"));
            const isBlankScreen = bodyText.length === 0 && !hasVisualMedia;

            // 2. Broken images
            const brokenImages = [];
            for (const img of document.querySelectorAll("img")) {
              if (!isVisible(img)) continue;
              if (!img.complete || img.naturalWidth === 0) {
                brokenImages.push(img.getAttribute("src") || describeEl(img));
              }
            }

            // 3. Text <12px floor, clipped text without ellipsis, STYLE_BIBLE checks
            const sub12Text = [];
            const clippedText = [];
            const shadowEls = [];
            const gradientEls = [];
            const invisibleText = [];

            for (const el of document.querySelectorAll("body, body *")) {
              if (!isVisible(el)) continue;
              const st = getComputedStyle(el);

              if (!skipStyle) {
                if (st.boxShadow && st.boxShadow !== "none") {
                  shadowEls.push(describeEl(el));
                }
                if (st.backgroundImage && /gradient\(/i.test(st.backgroundImage)) {
                  gradientEls.push(describeEl(el));
                }
              }

              const hasDirectText = Array.from(el.childNodes).some(
                (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
              );
              if (!hasDirectText) continue;

              const fsPx = parseFloat(st.fontSize);
              if (fsPx < 12) sub12Text.push(`${describeEl(el)}:${fsPx}px`);

              // Invisible same-color text when element has an opaque backgroundColor
              if (
                st.backgroundColor &&
                st.backgroundColor !== "rgba(0, 0, 0, 0)" &&
                st.backgroundColor !== "transparent" &&
                st.color === st.backgroundColor
              ) {
                invisibleText.push(describeEl(el));
              }

              // Clipped text without ellipsis
              const clipX = st.overflowX === "hidden" && el.scrollWidth > el.clientWidth + 2 && st.textOverflow !== "ellipsis";
              const clipY = st.overflowY === "hidden" && el.scrollHeight > el.clientHeight + 2 && st.textOverflow !== "ellipsis";
              if (clipX || clipY) {
                clippedText.push(describeEl(el));
              }
            }

            // 4. Emoji check in visible text (STYLE_BIBLE anti-slop)
            const emojiMatches = skipStyle
              ? []
              : Array.from(bodyText.matchAll(/\p{Extended_Pictographic}/gu), (m) => m[0]).slice(0, 5);

            // 5. Interactive element off-screen & occlusion/overlap checks
            const offscreenControls = [];
            const occludedControls = [];
            const interactiveEls = Array.from(
              document.querySelectorAll("button, a[href], input, select, textarea, [role='button']")
            ).filter(isVisible);

            for (const el of interactiveEls) {
              const r = el.getBoundingClientRect();
              if (r.right > window.innerWidth + 1 || r.left < -1) {
                offscreenControls.push(`${describeEl(el)}(x=${Math.round(r.left)}..${Math.round(r.right)})`);
              }
              // Only hit-test controls currently inside the viewport
              if (r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth) {
                const cx = r.left + r.width / 2;
                const cy = r.top + r.height / 2;
                const topEl = document.elementFromPoint(cx, cy);
                if (topEl && topEl !== el && !el.contains(topEl) && !topEl.contains(el)) {
                  occludedControls.push(`${describeEl(el)} covered by ${describeEl(topEl)}`);
                }
              }
            }

            // 6. Mobile iOS / PWA checks
            const smallInputs = [];
            const smallTargets = [];
            const nonZoomTypes = new Set(["hidden", "checkbox", "radio", "range", "file", "color", "submit", "button"]);
            if (isMobile) {
              for (const el of document.querySelectorAll("input, select, textarea")) {
                if (!isVisible(el)) continue;
                if (el.tagName === "INPUT" && nonZoomTypes.has((el.type || "text").toLowerCase())) continue;
                const fsPx = parseFloat(getComputedStyle(el).fontSize);
                if (fsPx < 16) smallInputs.push(`${describeEl(el)}:${fsPx}px`);
              }
              if (isPwa) {
                for (const el of document.querySelectorAll("button, [role='button'], nav a, header a")) {
                  if (!isVisible(el)) continue;
                  const r = el.getBoundingClientRect();
                  if (r.width < 44 || r.height < 44) {
                    smallTargets.push(`${describeEl(el)}(${Math.round(r.width)}x${Math.round(r.height)})`);
                  }
                }
              }
            }

            let swCount = null;
            if (shouldCheckSw && "serviceWorker" in navigator) {
              const regs = await navigator.serviceWorker.getRegistrations();
              swCount = regs.length;
            }

            let geoIssues = [];
            if (isGeo) {
              if (!document.title || !document.title.trim()) geoIssues.push("missing <title>");
              const desc = document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim();
              if (!desc) geoIssues.push('missing meta[name="description"]');
              const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim();
              if (!canonical) geoIssues.push('missing link[rel="canonical"]');
              const h1Count = document.querySelectorAll("h1").length;
              if (h1Count !== 1) geoIssues.push(`expected 1 <h1>, found ${h1Count}`);
              if (!document.querySelector("main")) geoIssues.push("missing <main> landmark");
              const ldScripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
              if (!ldScripts.length) {
                geoIssues.push('missing script[type="application/ld+json"]');
              } else {
                for (const s of ldScripts) {
                  try {
                    const parsed = JSON.parse(s.textContent || "");
                    const items = Array.isArray(parsed) ? parsed : [parsed];
                    for (const item of items) {
                      if (!item["@context"] || !item["@type"]) geoIssues.push("JSON-LD missing @context or @type");
                    }
                  } catch {
                    geoIssues.push("invalid JSON in application/ld+json");
                  }
                }
              }
            }

            const vpMeta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "";
            const touchIcon = document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href") || "";
            const manifestHref = document.querySelector('link[rel="manifest"]')?.getAttribute("href") || "";

            return {
              isBlankScreen,
              brokenImages: brokenImages.slice(0, 8),
              overflow,
              scrollWidth: doc.scrollWidth,
              innerWidth: window.innerWidth,
              sub12Text: sub12Text.slice(0, 8),
              clippedText: clippedText.slice(0, 8),
              invisibleText: invisibleText.slice(0, 8),
              shadowEls: shadowEls.slice(0, 5),
              gradientEls: gradientEls.slice(0, 5),
              emojiMatches,
              offscreenControls: offscreenControls.slice(0, 8),
              occludedControls: occludedControls.slice(0, 8),
              hasBgToken: Boolean(bgToken),
              smallInputs: smallInputs.slice(0, 8),
              smallTargets: smallTargets.slice(0, 8),
              vpMeta,
              touchIcon,
              manifestHref,
              swCount,
              geoIssues,
            };
          },
          {
            isMobile: vp.name === "mobile",
            isPwa: checkPwa,
            shouldCheckSw: expectSw,
            isGeo: checkGeo,
            skipStyle: noStyleChecks,
          }
        );

        const tag = `[${theme}/${vp.name} ${route}]`;
        if (metrics.isBlankScreen) failures.push(`${tag} blank/unrendered screen`);
        if (metrics.brokenImages.length) failures.push(`${tag} broken images: ${metrics.brokenImages.join(", ")}`);
        if (metrics.overflow) {
          failures.push(`${tag} horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`);
        }
        if (metrics.sub12Text.length) failures.push(`${tag} text <12px floor: ${metrics.sub12Text.join(", ")}`);
        if (metrics.clippedText.length) failures.push(`${tag} clipped text (no ellipsis): ${metrics.clippedText.join(", ")}`);
        if (metrics.invisibleText.length) failures.push(`${tag} invisible same-color text: ${metrics.invisibleText.join(", ")}`);
        if (metrics.offscreenControls.length) failures.push(`${tag} off-screen controls: ${metrics.offscreenControls.join(", ")}`);
        if (metrics.occludedControls.length) failures.push(`${tag} overlapping/occluded controls: ${metrics.occludedControls.join(", ")}`);
        if (!noStyleChecks) {
          if (!metrics.hasBgToken) failures.push(`${tag} missing --background CSS token`);
          if (metrics.shadowEls.length) failures.push(`${tag} STYLE_BIBLE box-shadow violation: ${metrics.shadowEls.join(", ")}`);
          if (metrics.gradientEls.length) failures.push(`${tag} STYLE_BIBLE gradient violation: ${metrics.gradientEls.join(", ")}`);
          if (metrics.emojiMatches.length) failures.push(`${tag} STYLE_BIBLE emoji in UI: ${metrics.emojiMatches.join(" ")}`);
        }

        if (checkGeo && vp.name === "desktop" && theme === themes[0]) {
          for (const issue of metrics.geoIssues) failures.push(`[geo ${route}] ${issue}`);
          if (!checkedLlmsTxt) {
            checkedLlmsTxt = true;
            const llmsUrl = new URL("/llms.txt", baseUrl).toString();
            const res = await page.request.get(llmsUrl);
            if (res.status() !== 200) {
              failures.push(`[geo /llms.txt] HTTP ${res.status()} at ${llmsUrl}`);
            } else {
              const body = (await res.text()).trim();
              if (!body.startsWith("#")) failures.push(`[geo /llms.txt] expected Markdown starting with '#' H1`);
            }
          }
        }

        if (vp.name === "mobile" && checkPwa) {
          if (!metrics.vpMeta.includes("viewport-fit=cover")) failures.push(`${tag} missing viewport-fit=cover`);
          if (!metrics.touchIcon) failures.push(`${tag} missing link[rel="apple-touch-icon"]`);
          if (!metrics.manifestHref) {
            failures.push(`${tag} missing link[rel="manifest"]`);
          } else {
            const manifestUrl = new URL(metrics.manifestHref, url).toString();
            const res = await page.request.get(manifestUrl);
            if (res.status() !== 200) {
              failures.push(`${tag} manifest HTTP ${res.status()} at ${manifestUrl}`);
            } else {
              try {
                const json = await res.json();
                if (!json.display || !json.start_url) failures.push(`${tag} manifest missing display/start_url`);
              } catch {
                failures.push(`${tag} manifest invalid JSON at ${manifestUrl}`);
              }
            }
          }
          if (metrics.smallInputs.length) failures.push(`${tag} inputs <16px (iOS auto-zoom): ${metrics.smallInputs.join(", ")}`);
          if (metrics.smallTargets.length) failures.push(`${tag} tap targets <44x44px: ${metrics.smallTargets.join(", ")}`);
        }

        if (expectSw && (!metrics.swCount || metrics.swCount < 1)) {
          failures.push(`${tag} --expect-sw set but 0 service workers registered`);
        }

        if (runInteractions) {
          try {
            await runInteractions(page, { viewport: vp.name, theme, route, baseUrl });
          } catch (err) {
            failures.push(`${tag} interaction hook failed: ${err instanceof Error ? err.message : String(err)}`);
          }
        }

        if (consoleErrors.length) failures.push(`${tag} console.error: ${consoleErrors.join(" | ")}`);
        if (pageErrors.length) failures.push(`${tag} pageerror: ${pageErrors.join(" | ")}`);
        if (httpErrors.length) failures.push(`${tag} HTTP >=400: ${httpErrors.join(" | ")}`);

        if (AxeBuilder) {
          const axeResults = await new AxeBuilder({ page }).analyze();
          const serious = axeResults.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
          if (serious.length) {
            failures.push(`${tag} axe-core violations: ${serious.map((v) => `${v.id}(${v.impact})`).join(", ")}`);
          }
        }

        const safeRoute = route === "/" ? "root" : route.replace(/[^a-z0-9]+/gi, "_");
        const shotPath = path.join(outDir, `${theme}_${vp.name}_${safeRoute}.png`);
        await page.screenshot({ path: shotPath, fullPage });
        capturedTiles.push({ label: `${theme} ${vp.name} ${route}`, path: shotPath });
        await page.close();
      }
      await context.close();
    }
  }
} finally {
  if (browser) await browser.close();
  stopServer();
}

// Stitch all captured tiles into 1 compact labeled contact-sheet.jpg (<=1280px wide, Q75)
// so vision verification costs 1 single image read instead of N full-res PNG reads.
const contactSheetPath = path.join(outDir, "contact-sheet.jpg");
let contactSheetCreated = false;
if (capturedTiles.length > 0) {
  const magickArgs = ["montage"];
  for (const tile of capturedTiles) {
    magickArgs.push("-label", tile.label, tile.path);
  }
  magickArgs.push(
    "-tile",
    "2x",
    "-geometry",
    "620x420+8+8",
    "-background",
    "#f4f4f2",
    "-fill",
    "#18181b",
    "-pointsize",
    "14",
    "-quality",
    "75",
    contactSheetPath
  );
  const res = spawnSync("magick", magickArgs, { encoding: "utf8" });
  if (res.status === 0 && fs.existsSync(contactSheetPath)) {
    contactSheetCreated = true;
  }
}

const sheetInfo = contactSheetCreated
  ? `${contactSheetPath} (${Math.round(fs.statSync(contactSheetPath).size / 1024)} KB)`
  : `${outDir} (${capturedTiles.length} PNGs; install imagemagick for contact-sheet.jpg)`;

if (failures.length) {
  console.error(`PLAYWRIGHT AUDIT FAILED (${failures.length} issue${failures.length === 1 ? "" : "s"}):`);
  for (const f of failures.slice(0, 20)) console.error(" - " + f);
  if (failures.length > 20) console.error(` ... and ${failures.length - 20} more`);
  console.error(`CONTACT_SHEET: ${sheetInfo}`);
  process.exit(1);
}

console.log(
  `PLAYWRIGHT AUDIT PASSED (${routes.length} routes x ${viewports.length} viewports x ${themes.length} themes, axe=${Boolean(AxeBuilder)}, pwa=${checkPwa}, geo=${checkGeo}, style=${!noStyleChecks}).`
);
console.log(`CONTACT_SHEET: ${sheetInfo}`);
