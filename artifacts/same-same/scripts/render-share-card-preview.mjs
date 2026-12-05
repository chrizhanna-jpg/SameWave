/**
 * Faithful 1080×1350 share-card raster (layout constants mirror DiscoverShareCard.tsx).
 * Output: /opt/cursor/artifacts/discover-share-card-v92.png via headless Chrome.
 */
import { writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const outDir = "/opt/cursor/artifacts";
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const icon = path.join(repoRoot, "assets/images/icon.png");
const glyph = path.join(repoRoot, "assets/images/samewave-glyph.png");

const GRID = 8;
const TEXT_W = 457;
const TEXT_BLOCK_LEFT = GRID * 6;
const RIGHT_INSET = GRID * 2;
const TEXT_BLOCK_W = TEXT_W - TEXT_BLOCK_LEFT - RIGHT_INSET;
const BASE = 112;
const SCALE = 3.6;
const LOCKUP_PX = Math.round(BASE * SCALE);
const ICON_ASSET = 512;
const ICON_OPAQUE = { top: 59, width: 370, height: 371, bottom: 430 };
const UNIT = LOCKUP_PX / ICON_ASSET;
const VISIBLE_TOP_TRIM = ICON_OPAQUE.top * UNIT;
const VISIBLE_W = ICON_OPAQUE.width * UNIT;
const VISIBLE_H = ICON_OPAQUE.height * UNIT;
const VISIBLE_BOTTOM_IN_LOCKUP = ICON_OPAQUE.bottom * UNIT;

const HEADER_TOP_GAP = GRID * 2;
const LOGO_TO_TAGLINE_GAP = GRID;
const TAGLINE_WIDE = "having a similar moment.";
const charFactor = 0.56;
const maxTagPx = Math.floor((1 * VISIBLE_W) / (TAGLINE_WIDE.length * charFactor));
const minTagPx = Math.ceil((0.95 * VISIBLE_W) / (TAGLINE_WIDE.length * charFactor));
let TAGLINE_FONT = maxTagPx;
for (let px = minTagPx; px <= maxTagPx; px++) {
  const r = (TAGLINE_WIDE.length * px * charFactor) / VISIBLE_W;
  if (r >= 0.95 && r <= 1) TAGLINE_FONT = px;
}
let TAGLINE_LH = Math.max(GRID * 4, Math.round((TAGLINE_FONT * 1.28) / GRID) * GRID);
let TAGLINE_BLOCK = TAGLINE_LH * 2;
const CAPTION_BLOCK_H = 18 + 8 + 34 + 8 + 24 + 8 + 56;
const CLOSENESS_TOP = 675 - Math.round(25 * 1.2) / 2;
const CLOSENESS_CAP = CLOSENESS_TOP - GRID * 3 - CAPTION_BLOCK_H / 2;

const VISIBLE_BOTTOM_Y = HEADER_TOP_GAP - VISIBLE_TOP_TRIM + VISIBLE_BOTTOM_IN_LOCKUP;
const LOGO_WRAP_TOP = HEADER_TOP_GAP - Math.round(VISIBLE_TOP_TRIM);
const TAGLINE_TOP = VISIBLE_BOTTOM_Y + LOGO_TO_TAGLINE_GAP;
const TAGLINE_LEFT = (TEXT_W - Math.round(VISIBLE_W)) / 2;
const headerAnchor = () =>
  VISIBLE_BOTTOM_Y + LOGO_TO_TAGLINE_GAP + TAGLINE_BLOCK + GRID * 3 + CAPTION_BLOCK_H / 2;
while (TAGLINE_FONT > 17 && headerAnchor() > CLOSENESS_CAP) {
  TAGLINE_FONT -= 1;
  TAGLINE_LH = Math.max(GRID * 4, Math.round((TAGLINE_FONT * 1.28) / GRID) * GRID);
  TAGLINE_BLOCK = TAGLINE_LH * 2;
}
const TAGLINE_BOTTOM = TAGLINE_TOP + TAGLINE_BLOCK;
const mineAnchorFromHeader = TAGLINE_BOTTOM + GRID * 3 + CAPTION_BLOCK_H / 2;
const mineAnchorFromCloseness = CLOSENESS_TOP - GRID * 3 - CAPTION_BLOCK_H / 2;
const mineAnchorMid =
  (TAGLINE_BOTTOM + GRID * 3 + CLOSENESS_TOP - GRID * 3) / 2;
const MINE_ANCHOR_Y = Math.min(
  mineAnchorFromCloseness,
  Math.max(mineAnchorFromHeader + GRID * 6, mineAnchorMid),
);
const CAP_A_TOP = MINE_ANCHOR_Y - CAPTION_BLOCK_H / 2;

const CLOSENESS_LONGEST = "Same quarter. Same continent.";
const HERO_MAX = 30;
const HERO_MIN = 22;
const heroSize = Math.max(
  HERO_MIN,
  Math.min(HERO_MAX, Math.floor(TEXT_BLOCK_W / (CLOSENESS_LONGEST.length * 0.54))),
);
const heroLh = Math.round(heroSize * 1.2);

const RIPPLE_MARK = 60;
const WAVE_MARK_W = 68;
const WAVE_MARK_H = Math.round(WAVE_MARK_W / (974 / 444));
const rippleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${RIPPLE_MARK}" height="${RIPPLE_MARK}" viewBox="0 0 48 48">
  <ellipse cx="24" cy="30" rx="18" ry="5.5" fill="none" stroke="#0E62D0" stroke-width="2.2" opacity="0.95"/>
  <ellipse cx="24" cy="28" rx="14" ry="4.2" fill="none" stroke="#0E62D0" stroke-width="1.8" opacity="0.72"/>
  <ellipse cx="24" cy="26" rx="10" ry="3" fill="none" stroke="#0E62D0" stroke-width="1.5" opacity="0.5"/>
  <ellipse cx="24" cy="24" rx="6" ry="1.8" fill="none" stroke="#0E62D0" stroke-width="1.2" opacity="0.35"/>
</svg>`;
const rippleData = `data:image/svg+xml,${encodeURIComponent(rippleSvg)}`;

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"/>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #888; }
.card { width: 1080px; height: 1350px; display: flex; font-family: Inter, system-ui, sans-serif; }
.left { width: ${TEXT_W}px; background: #E7F3FB; position: relative; padding: 40px ${RIGHT_INSET}px 40px 0; overflow: hidden; }
.logo-wrap { position: absolute; left: 0; width: ${TEXT_W}px; top: ${LOGO_WRAP_TOP}px; display: flex; justify-content: center; align-items: flex-start; overflow: visible; }
.logo-wrap img { width: ${LOCKUP_PX}px; height: ${LOCKUP_PX}px; object-fit: contain; }
.home-tagline { position: absolute; left: ${TAGLINE_LEFT}px; width: ${Math.round(VISIBLE_W)}px; top: ${TAGLINE_TOP}px; text-align: center; font-size: ${TAGLINE_FONT}px; line-height: ${TAGLINE_LH}px; font-weight: 400; color: #2A3340; margin: 0; overflow-wrap: break-word; }
.cap, .hero, .strap { position: absolute; left: ${TEXT_BLOCK_LEFT}px; width: ${TEXT_BLOCK_W}px; }
.cap-a { top: ${CAP_A_TOP}px; }
.cap-b { top: 960px; }
.place { font-size: 13px; letter-spacing: 1.2px; color: rgba(42,51,64,.62); text-transform: uppercase; margin-bottom: 8px; }
.topic { font-size: 28px; font-weight: 700; line-height: 34px; color: #2A3340; margin-bottom: 8px; }
.stack { display: inline-block; max-width: 100%; margin-bottom: 8px; }
.feel { font-size: 17px; font-weight: 700; color: #187346; display: block; }
.motif { display: block; width: ${TEXT_BLOCK_W}px; height: 56px; margin-top: 8px; }
.hero { top: 657px; font-size: ${heroSize}px; font-weight: 700; line-height: ${heroLh}px; color: #0E62D0; white-space: nowrap; overflow: hidden; }
.strap { bottom: 40px; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; overflow: visible; }
.strap span { font-size: 30px; font-weight: 700; line-height: 39px; color: #2A3340; }
.strap .ripple { display: block; width: ${RIPPLE_MARK}px; height: ${RIPPLE_MARK}px; flex-shrink: 0; }
.strap .wave { display: block; width: ${WAVE_MARK_W}px; height: ${WAVE_MARK_H}px; object-fit: contain; flex-shrink: 0; }
.photos { width: 623px; background: linear-gradient(180deg,#5a7a9a 0 49%,#6a8a5a 49% 100%); position: relative; }
.photos::after { content:''; position:absolute; left:0; right:0; top:48%; height:20px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='623' height='20'%3E%3Cpath d='M0 10 Q120 2 240 10 T480 10 T623 10' fill='none' stroke='%23fff' stroke-width='5'/%3E%3C/svg%3E") center no-repeat; }
</style></head><body>
<div class="card">
  <div class="left">
    <div class="logo-wrap"><img src="file://${icon}" alt=""/></div>
    <p class="home-tagline">Someone, somewhere is<br/>having a similar moment.</p>
    <div class="cap cap-a">
      <div class="stack">
        <div class="place">Paris, France</div>
        <div class="topic">Coffee &amp; tea</div>
        <span class="feel">feeling Calm</span>
        <svg class="motif" viewBox="0 0 ${TEXT_BLOCK_W} 56"><path d="M0 28 C${Math.round(TEXT_BLOCK_W * 0.25)} 8,${Math.round(TEXT_BLOCK_W * 0.5)} 48,${TEXT_BLOCK_W} 28" fill="none" stroke="rgba(14,98,208,0.07)" stroke-width="5" stroke-linecap="round"/></svg>
      </div>
    </div>
    <div class="hero">${CLOSENESS_LONGEST}</div>
    <div class="cap cap-b">
      <div class="stack">
        <div class="place">Tokyo, Japan</div>
        <div class="topic">Family</div>
        <span class="feel">feeling Hope</span>
        <svg class="motif" viewBox="0 0 ${TEXT_BLOCK_W} 56"><path d="M0 28 C${Math.round(TEXT_BLOCK_W * 0.25)} 8,${Math.round(TEXT_BLOCK_W * 0.5)} 48,${TEXT_BLOCK_W} 28" fill="none" stroke="rgba(14,98,208,0.07)" stroke-width="5" stroke-linecap="round"/></svg>
      </div>
    </div>
    <div class="strap">
      <span>Send a ripple</span><img class="ripple" src="${rippleData}" alt=""/>
      <span>catch a wave</span><img class="wave" src="file://${glyph}" alt=""/>
    </div>
  </div>
  <div class="photos"></div>
</div>
</body></html>`;

const htmlPath = path.join(outDir, "discover-share-card-v92.html");
writeFileSync(htmlPath, html);
const pngPath = path.join(outDir, "discover-share-card-v92.png");
execSync(
  `google-chrome-stable --headless=new --disable-gpu --hide-scrollbars --window-size=1080,1350 --screenshot="${pngPath}" "file://${htmlPath}"`,
  { stdio: "inherit" },
);
console.log(
  JSON.stringify({
    scale: SCALE,
    lockupPx: LOCKUP_PX,
    visibleIconWidth: Math.round(VISIBLE_W),
    taglinePx: TAGLINE_FONT,
    taglineLineWidth: Math.round(TAGLINE_WIDE.length * TAGLINE_FONT * charFactor),
    heroSize,
    pngPath,
    htmlPath,
  }),
);