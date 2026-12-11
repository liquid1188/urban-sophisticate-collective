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
  // featured images copied from The Urban Edit's feed (see src/_data/substack.js) go out with the site
  eleventyConfig.on("eleventy.after", ({ dir }) => { if (fs.existsSync(".cache/substack")) fs.cpSync(".cache/substack", path.join(dir.output, "img", "substack"), { recursive: true }); });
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
  // Fashion credits as a two-column list: the piece on the left, who made it on the right.
  // "Blazer Banana Republic" -> { piece: "Blazer", maker: "Banana Republic" }. A new maker can be written "Piece: Maker".
  const MAKERS = ["Van Cleef & Arpels", "Banana Republic", "Bottega Veneta", "Marc Jacobs", "Mulberry Silk", "Ferragamo", "Valentino", "Burberry", "PopSugar", "Miu Miu", "Ray-Ban", "Cartier", "Hermès", "Chanel", "Celine", "Target", "J.Crew", "Levi's", "Levi’s", "Alaïa", "Gucci", "Prada", "Mango", "Loft", "YSL"];
  const pair = (entry) => {
    const e = String(entry).trim();
    if (e.includes(": ")) { const i = e.indexOf(": "); return { piece: e.slice(0, i), maker: e.slice(i + 2) }; }
    if (/^vintage /i.test(e)) { const r = e.slice(8); return { piece: r.charAt(0).toUpperCase() + r.slice(1), maker: "Vintage" }; }
    for (const m of MAKERS) { const i = e.indexOf(" " + m); if (i > 0) return { piece: e.slice(0, i), maker: e.slice(i + 1) }; }
    const i = e.indexOf(" "); return i > 0 ? { piece: e.slice(0, i), maker: e.slice(i + 1) } : { piece: e, maker: "" };
  };
  // Credits as one line, the way a magazine caption runs them: "Banana Republic blazer, Target shirt, Hermès bag".
  const lineOf = (pairs, only) => (pairs || []).filter((p) => !only || only.includes(p.piece)).map((p) => {
    let piece = p.piece.charAt(0).toLowerCase() + p.piece.slice(1), maker = p.maker, aside = "";
    const last = piece.lastIndexOf(", "); if (last > -1) piece = piece.slice(0, last) + " and " + piece.slice(last + 2); // "coat, hat, shoes" -> "coat, hat and shoes"
    const c = maker.indexOf(", "); if (c > -1) { aside = " (" + maker.slice(c + 2) + ")"; maker = maker.slice(0, c); }      // "Mango, bought in Trevi" -> "Mango ... (bought in Trevi)"
    if (maker === "Vintage") maker = "vintage";
    return (maker ? maker + " " + piece : p.piece) + aside;
  }).join(", ").replace(/^./, (ch) => ch.toUpperCase());
  eleventyConfig.addFilter("creditLine", lineOf);
  eleventyConfig.addFilter("setLine", (set) => lineOf((set || []).map(pair)));
  eleventyConfig.addFilter("creditPairs", (credit) => { const c = String(credit || ""); if (!c.includes(" · ")) return []; const parts = c.split(" · "), dot = parts[0].lastIndexOf(". "); if (dot >= 0) parts[0] = parts[0].slice(dot + 2); return parts.map((x) => x.trim()).filter(Boolean).map(pair); });
  // The lookbook is arranged by outfit. Photographs of one outfit sit together around a lead photograph and share one credit list;
  // a photograph with no credits of its own belongs to the outfit before it. Outfits with a single photograph are gathered into a looser row.
  const words = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9à-ÿ ]/g, " ").split(/\s+/).filter(Boolean);
  const STOP = new Set(["ootd", "a", "an", "the", "and", "in", "at", "of", "out", "with", "for", "from"]);
  eleventyConfig.addFilter("lookBlocks", (items) => {
    const groups = [];
    for (const l of items || []) {
      const raw = String(l.credit || "").trim(); let set = [], note = raw;
      if (raw.includes(" · ")) { const parts = raw.split(" · "), dot = parts[0].lastIndexOf(". "); note = ""; if (dot >= 0) { note = parts[0].slice(0, dot + 1); parts[0] = parts[0].slice(dot + 2); } set = parts.map((x) => x.trim()).filter(Boolean); }
      const prev = groups[groups.length - 1];
      if (prev && (!raw || (set.length && prev.set.length && set.every((x) => prev.set.includes(x))))) { prev.rest.push(l); continue; }
      let detail = set.length ? "" : note; const t = String(l.note || "").replace(/[.\s]+$/, "");
      if (detail && t && detail.toLowerCase().startsWith(t.toLowerCase())) detail = detail.slice(t.length).replace(/^[.\s]+/, "");
      if (detail && words(detail).every((w) => STOP.has(w) || words(l.note).includes(w))) detail = "";
      groups.push({ lead: l, rest: [], set, pairs: set.map(pair), title: l.note || "", detail, wide: (dims[l.src] || {}).w > (dims[l.src] || {}).h });
    }
    const blocks = [];
    for (const g of groups) {
      if (g.rest.length) { blocks.push({ type: "outfit", ...g }); continue; }
      const last = blocks[blocks.length - 1];
      if (last && last.type === "singles") last.items.push(g); else blocks.push({ type: "singles", items: [g] });
    }
    return blocks;
  });
  eleventyConfig.addFilter("bySlugs", (notes, slugs) => (slugs || []).map((s) => (notes || []).find((n) => n.slug === s)).filter(Boolean));
  eleventyConfig.addFilter("notIn", (notes, slugs) => (notes || []).filter((n) => !(slugs || []).includes(n.slug)));
  eleventyConfig.addFilter("firstPara", (body) => String(body || "").split("\n\n")[0]);
  eleventyConfig.addFilter("kickers", (notes) => [...new Set((notes || []).map((n) => n.kicker).filter(Boolean))]);
  eleventyConfig.addFilter("bySrc", (items, src) => (items || []).find((l) => l.src === src));
  eleventyConfig.addFilter("without", (items, slug) => (items || []).filter((n) => n.slug !== slug));
  // only real entries: a name that is not the "Logo here" placeholder, or an uploaded logo
  eleventyConfig.addFilter("realLogos", (items) => (items || []).filter((t) => t.logo || (t.name && t.name.trim().toLowerCase() !== "logo here")));
  eleventyConfig.addFilter("confirmed", (items) => (items || []).filter((p) => p.status !== "proposed"));
  eleventyConfig.addFilter("live", (items) => (items || []).filter((r) => r.src && !r.placeholder));
  eleventyConfig.addFilter("json", (v) => JSON.stringify(v));
  return { dir: { input: "src", includes: "_includes", output: "_site" } };
}
