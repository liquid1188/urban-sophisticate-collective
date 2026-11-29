import { HtmlBasePlugin } from "@11ty/eleventy";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

/* Every photograph in src/images is also written as WebP at 640 and 960 pixels wide and at its own full width
   (into /img/), so a phone is not sent a desktop-sized file and no picture is ever shown below its real quality.
   The original JPEG stays as the fallback. New photos added through the editor are picked up on the next build. */
const WIDTHS = [640, 960];
const dims = {};
async function buildImages({ dir: dirs } = {}) {
  const dir = "src/images", out = path.join((dirs && dirs.output) || "_site", "img"), cache = ".cache/img";
  fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(cache, { recursive: true });
  for (const f of fs.readdirSync(dir)) {
    if (!/\.jpe?g$/i.test(f)) continue;
    const src = path.join(dir, f), name = f.replace(/\.[^.]+$/, "");
    const meta = await sharp(src).metadata(), size = fs.statSync(src).size;
    const widths = [...WIDTHS.filter((w) => w < meta.width), meta.width];
    dims["/images/" + f] = { w: meta.width, h: meta.height, widths, name };
    for (const w of widths) {
      const cached = path.join(cache, `${name}-${size}-${w}.webp`);
      if (!fs.existsSync(cached)) await sharp(src).resize({ width: w }).webp({ quality: 82 }).toFile(cached);
      fs.copyFileSync(cached, path.join(out, `${name}-${w}.webp`));
    }
  }
}
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(HtmlBasePlugin);
  eleventyConfig.addPassthroughCopy({ "src/css": "css", "src/js": "js", "src/admin": "admin", "src/images": "images", "src/video": "video" });
  eleventyConfig.addGlobalData("buildId", () => Date.now().toString(36));
  eleventyConfig.addGlobalData("today", () => new Date().toISOString().slice(0, 10));
  eleventyConfig.addFilter("year", (iso) => iso.slice(0, 4));
  eleventyConfig.on("eleventy.before", buildImages);

  // {% pic "/images/x.jpg", "alt text", "(min-width: 900px) 50vw, 100vw", { class: "c", eager: true } %}
  eleventyConfig.addShortcode("pic", (src, alt = "", sizes = "100vw", opts = {}) => {
    const d = dims[src], cls = opts.class ? ` class="${opts.class}"` : "";
    const load = opts.eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"';
    if (!d) return `<img src="${src}" alt="${esc(alt)}"${cls}${load}>`;
    const set = d.widths.map((w) => `/img/${d.name}-${w}.webp ${w}w`).join(", ");
    return `<picture><source type="image/webp" srcset="${set}" sizes="${sizes}"><img src="${src}" alt="${esc(alt)}" width="${d.w}" height="${d.h}"${cls}${load}></picture>`;
  });

  // A look's caption as Halie wrote it: an opening remark, then the pieces, one credit per item.
  // "From the shoot. Blazer Banana Republic · Shirt Target" -> { note: "From the shoot.", items: ["Blazer Banana Republic", "Shirt Target"] }
  eleventyConfig.addFilter("credits", (credit) => {
    const c = String(credit || "").trim();
    if (!c.includes(" · ")) return { note: c, items: [] };
    const parts = c.split(" · "); let note = ""; const dot = parts[0].lastIndexOf(". ");
    if (dot > -1) { note = parts[0].slice(0, dot + 1); parts[0] = parts[0].slice(dot + 2); }
    return { note, items: parts.map((p) => p.trim()).filter(Boolean) };
  });
  eleventyConfig.addFilter("inStory", (items, slug) => (items || []).filter((l) => l.story === slug));
  // Several photographs of one outfit share one set of credits: the credits are printed under the first of them only.
  eleventyConfig.addFilter("outfits", (items) => {
    const shown = [];
    return (items || []).map((l) => {
      const c = String(l.credit || "");
      if (!c.includes(" · ")) return { ...l, showCredits: false };
      const parts = c.split(" · "), dot = parts[0].lastIndexOf(". ");
      if (dot >= 0) parts[0] = parts[0].slice(dot + 2);
      const set = parts.map((x) => x.trim());
      const repeat = shown.some((prev) => set.every((x) => prev.includes(x)));
      if (!repeat) shown.push(set);
      return { ...l, showCredits: !repeat };
    });
  });
  eleventyConfig.addFilter("kickers", (notes) => [...new Set((notes || []).map((n) => n.kicker).filter(Boolean))]);
  eleventyConfig.addFilter("bySrc", (items, src) => (items || []).find((l) => l.src === src));
  eleventyConfig.addFilter("without", (items, slug) => (items || []).filter((n) => n.slug !== slug));
  // only real entries: a name that is not the "Logo here" placeholder, or an uploaded logo
  eleventyConfig.addFilter("realLogos", (items) => (items || []).filter((t) => t.logo || (t.name && t.name.trim().toLowerCase() !== "logo here")));
  eleventyConfig.addFilter("confirmed", (items) => (items || []).filter((p) => p.status !== "proposed"));
  eleventyConfig.addFilter("live", (items) => (items || []).filter((r) => r.src));
  eleventyConfig.addFilter("json", (v) => JSON.stringify(v));
  return { dir: { input: "src", includes: "_includes", output: "_site" } };
}
