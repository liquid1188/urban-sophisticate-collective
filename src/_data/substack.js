// The Urban Edit is Halie's Substack. Every build reads its feed, so a new post appears on the site at the next
// scheduled build without anyone touching the site. If Substack cannot be reached, the last good copy
// (substack-cache.json, saved beside this file) is used so the page never comes up empty.
import fs from "node:fs";
import crypto from "node:crypto";
const FEED = "https://theurbansophisticate.substack.com/feed";
const CACHE = new URL("./substack-cache.json", import.meta.url);
const ents = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…", eacute: "é" };
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ents[n] ?? m);
const text = (html) => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const day = (d) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" }).format(d);

function parse(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (tag) => { const r = m[1].match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`)); return r ? r[1].trim() : ""; };
    const body = g("content:encoded").replace(/<figure[\s\S]*?<\/figure>/g, "").replace(/<div class="(?:subscription|captioned|pullquote|button)[\s\S]*?<\/div>/g, "");
    // the opening of the piece: its first few real paragraphs, about a hundred words
    const paras = []; let words = 0;
    for (const p of body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)) {
      const t = text(p[1]); if (t.length < 40 || !/[.!?…”"]$/.test(t)) continue; // skips captions and in-text headings
      paras.push(t); words += t.split(" ").length;
      if (paras.length === 3 || words > 110) break;
    }
    const when = new Date(g("pubDate"));
    return { title: decode(g("title")), subtitle: text(g("description")), link: g("link"), iso: when.toISOString(), date: day(when), image: decode((m[1].match(/<enclosure[^>]*url="([^"]+)"/) || [])[1] || "").replace(",f_auto", ",w_1400,c_limit,f_auto"), paras };
  }).filter((p) => p.title && p.link);
}

// Each post's featured image is copied into the site at build time (served from /img/substack/), so the page does not
// depend on Substack's image host. If a copy fails, the post falls back to the image's Substack address.
const UA = { "User-Agent": "Mozilla/5.0 (compatible; urbansophisticatecollective.com site build)" };
async function localImages(posts) {
  const dir = ".cache/substack"; fs.mkdirSync(dir, { recursive: true });
  for (const p of posts) {
    if (!p.image) continue;
    const name = crypto.createHash("sha1").update(p.image).digest("hex").slice(0, 14) + ".jpg", file = `${dir}/${name}`;
    try {
      if (!fs.existsSync(file)) {
        const r = await fetch(p.image, { headers: UA, signal: AbortSignal.timeout(25000) });
        if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) continue;
        fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      p.photo = "/img/substack/" + name;
    } catch {}
  }
  return posts;
}

export default async function () {
  try {
    const res = await fetch(FEED, { headers: UA, signal: AbortSignal.timeout(20000) });
    const posts = parse(await res.text());
    if (posts.length) { try { fs.writeFileSync(CACHE, JSON.stringify(posts, null, 1)); } catch {} return localImages(posts); }
  } catch {}
  try { return localImages(JSON.parse(fs.readFileSync(CACHE, "utf8"))); } catch { return []; }
}
