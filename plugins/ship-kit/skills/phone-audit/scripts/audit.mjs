// Phone audit: every page at several phone widths. Reports horizontal overflow, small tap
// targets, inputs under 16px (iOS zooms on focus), console errors and HTTP status.
// Configure with env vars; see ../SKILL.md.
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Resolve Playwright from the project being audited, not from this plugin folder.
async function loadPlaywright() {
  const req = createRequire(join(process.cwd(), "noop.js"));
  for (const name of ["playwright", "@playwright/test"]) {
    try {
      return await import(pathToFileURL(req.resolve(name)).href);
    } catch {}
    try {
      return await import(name);
    } catch {}
  }
  throw new Error("Playwright not found. Install it in the project (npm i -D @playwright/test).");
}

const pw = await loadPlaywright();
const { chromium, devices } = pw.default?.chromium ? pw.default : pw;

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const PAGES = (process.env.PAGES ?? "/").split(",").map((s) => s.trim()).filter(Boolean);
const DEVICES = (process.env.DEVICES ?? "iPhone SE,iPhone 15,iPhone 15 Pro Max").split(",").map((s) => s.trim());
const COOKIES = process.env.COOKIES ? JSON.parse(process.env.COOKIES) : [];
const TAP_MIN = Number(process.env.TAP_MIN ?? 24);

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
let problems = 0;
for (const name of DEVICES) {
  const device = devices[name];
  if (!device) {
    console.log(`unknown device "${name}" - skipped`);
    continue;
  }
  const ctx = await browser.newContext({ ...device });
  if (COOKIES.length) await ctx.addCookies(COOKIES.map((c) => ({ ...c, url: BASE })));
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 140)));
    let status = 0;
    try {
      const r = await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 60000 });
      status = r?.status() ?? 0;
    } catch (e) {
      errors.push("goto: " + String(e.message).slice(0, 80));
    }
    const m = await page.evaluate((tapMin) => {
      const vw = document.documentElement.clientWidth;
      const overflow = document.documentElement.scrollWidth - vw;
      const wide = [];
      if (overflow > 0) {
        for (const el of document.querySelectorAll("body *")) {
          const r = el.getBoundingClientRect();
          if (r.right > vw + 1 && r.width > 0 && getComputedStyle(el).position !== "fixed") {
            let p = el.parentElement;
            let clipped = false;
            while (p) {
              const o = getComputedStyle(p).overflowX;
              if (o === "auto" || o === "hidden" || o === "scroll" || o === "clip") {
                clipped = true;
                break;
              }
              p = p.parentElement;
            }
            if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)}`);
          }
          if (wide.length > 4) break;
        }
      }
      const small = [];
      let under44 = 0;
      for (const el of document.querySelectorAll("a[href], button, [role=tab], [role=button], input, select, summary")) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const st = getComputedStyle(el);
        if (st.visibility === "hidden") continue;
        if (el.tagName === "A" && st.display === "inline" && el.closest("p,li")) continue; // WCAG inline exception
        if (r.height < 44 || r.width < 44) under44 += 1;
        if (r.height < tapMin || r.width < tapMin) {
          const label = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 24);
          small.push(`${el.tagName.toLowerCase()} "${label}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
      const zoom = [];
      for (const el of document.querySelectorAll(
        "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), select, textarea",
      )) {
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 16) zoom.push(`${el.tagName.toLowerCase()}[${el.name || el.type}] ${fs}px`);
      }
      return { overflow, wide, small, under44, zoom };
    }, TAP_MIN);
    const flags = [];
    if (status !== 200) flags.push(`HTTP ${status}`);
    if (m.overflow > 0) flags.push(`overflow ${m.overflow}px: ${m.wide.join(" | ")}`);
    if (m.zoom.length) flags.push(`iOS zoom (<16px): ${m.zoom.join(", ")}`);
    if (m.small.length) flags.push(`tap < ${TAP_MIN}px (${m.small.length}): ${m.small.slice(0, 6).join(", ")}`);
    const uniq = [...new Set(errors)].slice(0, 4);
    if (uniq.length) flags.push(`errors: ${uniq.join(" || ")}`);
    problems += flags.length;
    const note = m.under44 ? ` (${m.under44} targets under 44px)` : "";
    console.log(`[${name}] ${path} ${flags.length ? "\n   " + flags.join("\n   ") : "ok"}${note}`);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
process.exit(problems ? 1 : 0);
