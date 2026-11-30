// Renders the Stockdrip X banner (3000×1000) and token image (1000×1000 and 512×512).
//   node brand/render.js
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const here = __dirname;
const b64 = (f) => fs.readFileSync(f).toString("base64");
const SEMI = b64(path.join(here, "../web/assets/InterDisplay-SemiBold.otf"));
const MED = b64(path.join(here, "../web/assets/Inter-Medium.otf"));
const MONO = b64(path.join(here, "JetBrainsMono.woff2"));
const mark = (size, glow) =>
  `<svg viewBox="0 0 64 64" width="${size}" height="${size}" fill="none" style="${glow ? "filter:drop-shadow(0 0 18px rgba(52,211,153,.55))" : ""}"><path d="M32 5C32 5 12 29 12 41a20 20 0 0 0 40 0C52 29 32 5 32 5z" stroke="#34D399" stroke-width="4" stroke-linejoin="round"/><path d="M21 47l8-8 6 5 9-11" stroke="#22D3EE" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 33h6v6" stroke="#22D3EE" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const base = `@font-face{font-family:S;src:url(data:font/otf;base64,${SEMI})}@font-face{font-family:M;src:url(data:font/otf;base64,${MED})}
@font-face{font-family:J;src:url(data:font/woff2;base64,${MONO}) format("woff2");font-weight:100 800}
*{box-sizing:border-box;margin:0}body{background:#050607;color:#E6EDF3;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(52,211,153,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(52,211,153,.07) 1px,transparent 1px)}`;

const banner = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:1500px;height:500px;background:radial-gradient(ellipse at 92% 12%,rgba(34,211,238,.16),transparent 45%),radial-gradient(ellipse at 75% 95%,rgba(52,211,153,.16),transparent 50%),#050607}
.grid{background-size:50px 50px}
.wrap{position:absolute;left:470px;top:62px}
.kick{font-family:J;font-weight:700;font-size:17px;letter-spacing:.2em;color:#22D3EE}
h1{font-family:S;font-size:66px;line-height:1.08;letter-spacing:-1.8px;margin-top:22px}
.e{color:#34D399}.c{color:#22D3EE}
.row{display:flex;align-items:center;gap:16px;margin-top:34px;font-family:S;font-size:30px}
.row b{color:#34D399;font-weight:inherit}
.tag{font-family:J;font-weight:700;font-size:15px;letter-spacing:.14em;color:#34D399;border:1.5px solid rgba(52,211,153,.5);padding:7px 12px;margin-left:8px}
.chips{position:absolute;right:56px;bottom:46px;display:flex;flex-direction:column;gap:10px;align-items:flex-end}
.chip{font-family:J;font-weight:700;font-size:15px;letter-spacing:.08em;padding:8px 14px;border:1.5px solid;background:rgba(5,6,7,.6)}
</style></head><body><div class="grid"></div>
<div class="wrap">
  <div class="kick">HYPE PAIR · PAID IN wNVDAx · MONTRA · ELYSIUM</div>
  <h1>Hold the coin.<br>Earn <span class="e">wNVDAx</span>.<br>Watch <span class="c">supply burn</span>.</h1>
  <div class="row">${mark(42)}<span>Stock<b>drip</b></span><span class="tag">$SDRIP</span></div>
</div>
<div class="chips">
  <div class="chip" style="color:#34D399;border-color:rgba(52,211,153,.55)">50% OF CREATOR FEES → HOLDERS</div>
  <div class="chip" style="color:#22D3EE;border-color:rgba(34,211,238,.55)">30% → BUYBACK &amp; BURN</div>
  <div class="chip" style="color:#7D8A96;border-color:#243039">PAYOUTS ON-CHAIN · NOTHING TO CLAIM</div>
</div>
</body></html>`;

const token = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:500px;height:500px;background:radial-gradient(circle at 50% 46%,rgba(52,211,153,.22),transparent 58%),#050607}
.grid{background-size:40px 40px;-webkit-mask-image:radial-gradient(circle,#000 30%,transparent 75%)}
.m{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%)}
.t{position:absolute;left:0;right:0;bottom:62px;text-align:center;font-family:J;font-weight:800;font-size:40px;letter-spacing:.12em;color:#E6EDF3}
.t span{color:#34D399}
</style></head><body><div class="grid"></div><div class="m">${mark(250, true)}</div><div class="t"><span>$</span>SDRIP</div></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const shot = async (html, w, h, scale, out) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(here, out) });
    await page.close();
    console.log(`Wrote brand/${out}`);
  };
  await shot(banner, 1500, 500, 2, "x-banner.png");
  await shot(token, 500, 500, 2, "token-1000.png");
  await shot(token, 500, 500, 512 / 500, "token-512.png");
  await browser.close();
})();
