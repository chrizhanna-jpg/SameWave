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
const LEFT_INSET = GRID * 6;
const TEXT_W = 457;
const CONTENT_W = TEXT_W - LEFT_INSET - GRID * 2;
const BASE = 112;
const SCALE = Math.min(3.6 * 1.3, TEXT_W / BASE, 4.31);
const LOGO_PX = Math.round(BASE * SCALE);

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"/>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #888; }
.card { width: 1080px; height: 1350px; display: flex; font-family: Inter, system-ui, sans-serif; }
.left { width: ${TEXT_W}px; background: #E7F3FB; position: relative; padding: 40px ${GRID * 2}px 40px ${LEFT_INSET}px; }
.logo-wrap { position: absolute; left: 0; width: ${TEXT_W}px; top: 40px; display: flex; justify-content: center; }
.logo-wrap img { width: ${LOGO_PX}px; height: ${LOGO_PX}px; object-fit: contain; }
.cap { position: absolute; left: ${LEFT_INSET}px; width: ${CONTENT_W}px; }
.cap-a { top: 500px; }
.cap-b { top: 960px; }
.place { font-size: 13px; letter-spacing: 1.2px; color: rgba(42,51,64,.62); text-transform: uppercase; margin-bottom: 8px; }
.topic { font-size: 28px; font-weight: 700; line-height: 34px; color: #2A3340; margin-bottom: 8px; }
.feel { font-size: 17px; color: #187346; margin-bottom: 16px; }
.wave-motif { display: block; width: 92%; height: 16px; margin-bottom: 8px; opacity: .35; }
.hero { position: absolute; left: ${LEFT_INSET}px; top: 657px; width: ${CONTENT_W}px; font-size: 30px; font-weight: 700; line-height: 36px; color: #0E62D0; white-space: nowrap; }
.seam { position: absolute; left: ${LEFT_INSET}px; right: ${GRID * 2}px; top: 674px; height: 2px; background: rgba(14,98,208,.22); }
.strap { position: absolute; left: ${LEFT_INSET}px; bottom: 40px; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; }
.strap span { font-size: 30px; font-weight: 700; color: #2A3340; }
.strap img { width: 48px; }
.photos { width: 623px; background: linear-gradient(180deg,#5a7a9a 0 49%,#6a8a5a 49% 100%); position: relative; }
.photos::after { content:''; position:absolute; left:0; right:0; top:48%; height:20px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='623' height='20'%3E%3Cpath d='M0 10 Q120 2 240 10 T480 10 T623 10' fill='none' stroke='%23fff' stroke-width='5'/%3E%3C/svg%3E") center no-repeat; }
</style></head><body>
<div class="card">
  <div class="left">
    <div class="logo-wrap"><img src="file://${icon}" alt=""/></div>
    <div class="cap cap-a">
      <div class="place">Paris, France</div>
      <div class="topic">Coffee &amp; tea</div>
      <div class="feel">feeling Calm</div>
      <svg class="wave-motif" viewBox="0 0 360 20"><path d="M0 12 Q90 4 180 12 T360 12" fill="none" stroke="rgba(14,98,208,.25)" stroke-width="4"/></svg>
    </div>
    <div class="hero">Same quarter. Same continent.</div>
    <div class="seam"></div>
    <div class="cap cap-b">
      <div class="place">Tokyo, Japan</div>
      <div class="topic">Family</div>
      <div class="feel">feeling Hope</div>
      <svg class="wave-motif" viewBox="0 0 360 20"><path d="M0 12 Q90 4 180 12 T360 12" fill="none" stroke="rgba(14,98,208,.25)" stroke-width="4"/></svg>
    </div>
    <div class="strap">
      <span>Send a ripple</span><img src="file://${glyph}" alt=""/>
      <span>catch a wave</span><img src="file://${glyph}" alt=""/>
    </div>
  </div>
  <div class="photos"></div>
</div>
<p style="position:fixed;bottom:8px;left:8px;font:12px monospace;color:#fff">logo scale ${SCALE.toFixed(2)}× (~${LOGO_PX}px)</p>
</body></html>`;

const htmlPath = path.join(outDir, "discover-share-card-v92.html");
writeFileSync(htmlPath, html);
const pngPath = path.join(outDir, "discover-share-card-v92.png");
execSync(
  `google-chrome-stable --headless=new --disable-gpu --hide-scrollbars --window-size=1080,1350 --screenshot="${pngPath}" "file://${htmlPath}"`,
  { stdio: "inherit" },
);
console.log(JSON.stringify({ scale: SCALE, logoPx: LOGO_PX, pngPath, htmlPath }));