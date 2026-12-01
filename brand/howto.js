// Records the "How Stockdrip works" video: drives the real site in a browser against a local test copy of the
// contracts (after one payout round), with a visible cursor and step captions, and encodes a 1920×1080 MP4.
//
//   Start anvil (chain 99901) with contracts/script/local/LocalScenario.s.sol, run one `npm run distribute` round
//   against it, build the site with those addresses and NEXT_PUBLIC_ELYSIUM_RPC_URL pointed at anvil, serve it on
//   :4700, then:   node brand/howto.js          -> brand/stockdrip-how-to.mp4
//
// The wallet is a test wallet that forwards to the local node, where the anvil dev accounts are unlocked.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");

const URL = process.env.URL || "http://127.0.0.1:4700";
const RPC = process.env.RPC || "http://127.0.0.1:8611";
const SITE = process.env.SITE || ""; // the site's domain for the end card, once there is one
const ACCOUNT = process.env.ACCOUNT || "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65"; // a holder in the local scenario
const W = 1280;
const H = 720;
const here = __dirname;
const b64 = (f) => fs.readFileSync(f).toString("base64");
const FONT_S = b64(path.join(here, "../web/assets/InterDisplay-SemiBold.otf"));
const FONT_M = b64(path.join(here, "../web/assets/Inter-Medium.otf"));
const FONT_J = b64(path.join(here, "JetBrainsMono.woff2"));

// Cursor, click ripple, caption bar, title cards and a "demo data" tag, drawn on top of the site.
const overlay = ({ s, m, j, site }) => {
  const css = `
@font-face{font-family:HS;src:url(data:font/otf;base64,${s})}@font-face{font-family:HM;src:url(data:font/otf;base64,${m})}
@font-face{font-family:HJ;src:url(data:font/woff2;base64,${j}) format("woff2");font-weight:100 800}
#hc{position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;transition:transform .75s cubic-bezier(.2,.7,.2,1);filter:drop-shadow(0 3px 6px rgba(0,0,0,.6))}
.hr{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #34D399;z-index:2147483646;pointer-events:none;animation:hr .6s ease-out forwards}
@keyframes hr{from{transform:scale(.4);opacity:1}to{transform:scale(3.4);opacity:0}}
#hb{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(16px);opacity:0;transition:all .45s ease;z-index:2147483645;pointer-events:none;
 display:flex;align-items:center;gap:14px;padding:12px 22px 12px 12px;background:rgba(10,13,16,.94);border:1px solid rgba(52,211,153,.5);box-shadow:0 20px 60px -20px rgba(0,0,0,.9)}
#hb.on{opacity:1;transform:translateX(-50%) translateY(0)}
#hb i{font-style:normal;font-family:HJ;font-weight:800;font-size:18px;color:#03140d;background:#34D399;min-width:38px;height:38px;display:grid;place-items:center}
#hb span{font-family:HS;font-size:22px;color:#E6EDF3;white-space:nowrap}
#hb small{display:block;font-family:HM;font-size:15.5px;color:#B4C0CB;margin-top:3px;white-space:nowrap}
#hd{position:fixed;right:14px;bottom:14px;z-index:2147483644;pointer-events:none;font-family:HJ;font-weight:700;font-size:10.5px;letter-spacing:.14em;color:#7D8A96;border:1px solid #243039;background:rgba(5,6,7,.85);padding:5px 8px}
#ht{position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transition:opacity .6s ease;pointer-events:none;text-align:center;color:#E6EDF3;
 background:radial-gradient(ellipse at 85% 10%,rgba(34,211,238,.15),transparent 50%),radial-gradient(ellipse at 10% 95%,rgba(52,211,153,.17),transparent 50%),#050607}
#ht.on{opacity:1}
#ht .w{font-family:HS;font-size:54px;letter-spacing:-1.5px;margin-top:22px}#ht .w b{color:#34D399;font-weight:inherit}
#ht h1{font-family:HS;font-size:66px;letter-spacing:-2px;margin:22px 0 0;line-height:1.05;font-weight:400}
#ht h1 em{font-style:normal;color:#34D399}#ht h1 u{text-decoration:none;color:#22D3EE}
#ht p{font-family:HM;font-size:24px;color:#B4C0CB;margin:20px 0 0}
#ht .n{font-family:HJ;font-weight:700;font-size:14px;letter-spacing:.16em;color:#7D8A96;margin-top:34px}
#ht .u{font-family:HJ;font-weight:800;font-size:30px;letter-spacing:.1em;color:#34D399;margin-top:34px;padding:12px 24px;border:1.5px solid rgba(52,211,153,.5)}`;
  const mark = `<svg viewBox="0 0 64 64" width="120" height="120" fill="none" style="filter:drop-shadow(0 0 22px rgba(52,211,153,.5))"><path d="M32 5C32 5 12 29 12 41a20 20 0 0 0 40 0C52 29 32 5 32 5z" stroke="#34D399" stroke-width="4" stroke-linejoin="round"/><path d="M21 47l8-8 6 5 9-11" stroke="#22D3EE" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 33h6v6" stroke="#22D3EE" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const install = () => {
    if (document.getElementById("hc")) return;
    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);
    const c = document.createElement("div");
    c.id = "hc";
    c.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2.5l15 9.2-6.6 1.5 3.8 7.3-2.8 1.4-3.8-7.3L4.8 19z" fill="#fff" stroke="#050607" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    c.style.transform = `translate(${innerWidth * 0.6}px, ${innerHeight * 0.5}px)`;
    document.body.appendChild(c);
    const b = document.createElement("div");
    b.id = "hb";
    b.innerHTML = "<i></i><div><span></span><small></small></div>";
    document.body.appendChild(b);
    const d = document.createElement("div");
    d.id = "hd";
    d.textContent = "DEMO · TEST DATA";
    document.body.appendChild(d);
    const t = document.createElement("div");
    t.id = "ht";
    document.body.appendChild(t);
    window.__h = {
      cursor: (x, y) => (c.style.transform = `translate(${x - 4}px, ${y - 2}px)`),
      ripple: (x, y) => {
        const r = document.createElement("div");
        r.className = "hr";
        r.style.left = x + "px";
        r.style.top = y + "px";
        document.body.appendChild(r);
        setTimeout(() => r.remove(), 700);
      },
      caption: (n, text, sub) => {
        if (!text) return b.classList.remove("on");
        b.querySelector("i").textContent = n;
        b.querySelector("span").textContent = text;
        b.querySelector("small").textContent = sub || "";
        b.querySelector("small").style.display = sub ? "block" : "none";
        b.classList.add("on");
      },
      title: (kind) => {
        if (!kind) return t.classList.remove("on");
        t.innerHTML =
          kind === "intro"
            ? `${mark}<div class="w">Stock<b>drip</b></div><h1>How it works</h1><p>Hold $SDRIP. Get paid in wNVDAx. Watch the supply burn.</p><div class="n">SHOWN ON A TEST COPY OF THE CONTRACTS</div>`
            : `${mark}<div class="w">Stock<b>drip</b></div><h1>Hold the coin. Earn <em>wNVDAx</em>.<br>Watch <u>supply burn</u>.</h1>${site ? `<div class="u">${site}</div>` : `<p>$SDRIP · Montra · Elysium</p>`}`;
        t.classList.add("on");
      },
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
};

// A browser wallet that forwards every request to the local node, where the account is unlocked.
const wallet = ({ account, rpc }) => {
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return [account];
      if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") return null;
      if (method === "wallet_requestPermissions" || method === "wallet_getPermissions") return [{ parentCapability: "eth_accounts" }];
      const r = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      const j = await r.json();
      if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code, data: j.error.data });
      return j.result;
    },
    on: () => {},
    removeListener: () => {},
  };
};

(async () => {
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), "stockdrip-howto-"));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 });
  await page.addInitScript(wallet, { account: ACCOUNT, rpc: RPC });
  await page.addInitScript(overlay, { s: FONT_S, m: FONT_M, j: FONT_J, site: SITE });
  const wait = (ms) => page.waitForTimeout(ms);
  const h = (fn, ...args) => page.evaluate(([f, a]) => window.__h[f](...a), [fn, args]);

  const cdp = await page.context().newCDPSession(page);
  const shots = [];
  cdp.on("Page.screencastFrame", async (f) => {
    const file = path.join(frames, `f${String(shots.length).padStart(6, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    shots.push({ file, t: f.metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });

  let cx = W * 0.6;
  let cy = H * 0.5;
  async function point(locator, { dx = 0.5, dy = 0.5, pause = 850 } = {}) {
    const b = await locator.boundingBox();
    cx = b.x + b.width * dx;
    cy = b.y + b.height * dy;
    await h("cursor", cx, cy);
    await wait(pause);
  }
  async function click(locator, opts = {}) {
    await point(locator, opts);
    await h("ripple", cx, cy);
    await wait(120);
    await locator.click();
    await wait(opts.after ?? 900);
  }
  // Smooth scroll so a section sits just under the sticky header.
  async function scrollTo(selector, offset = 112) {
    await page.evaluate(
      ([sel, off]) => window.scrollTo({ top: document.querySelector(sel).getBoundingClientRect().top + window.scrollY - off, behavior: "smooth" }),
      [selector, offset],
    );
    await wait(1300);
  }
  await page.goto(`${URL}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.locator("text=Stock dividends paid").first().waitFor();
  await wait(1500);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
  // Keeps frames coming while nothing moves (a 0.1% cursor opacity flicker forces a repaint), so pauses last as long as they should.
  const tick = setInterval(() => page.evaluate(() => { const c = document.getElementById("hc"); if (c) c.style.opacity = c.style.opacity === "0.999" ? "1" : "0.999"; }).catch(() => {}), 100);

  // Intro.
  await h("title", "intro");
  await wait(3600);
  await h("title", "");
  await wait(900);

  // 1. The dashboard.
  await h("caption", "1", "Everything is live on-chain", "Dividends paid, supply burned and volume, read straight from Elysium");
  await point(page.locator("text=Stock dividends paid").first(), { pause: 1500 });
  await point(page.locator("text=Supply burned").first(), { pause: 1300 });
  await scrollTo("#metrics .panel");
  await point(page.locator("#metrics .panel").first(), { dx: 0.3, pause: 2400 });

  // 2. Buy.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await wait(1000);
  await h("caption", "2", "Buy $SDRIP on Montra with HYPE", "It's paired with HYPE on Elysium. Then just hold it in your wallet");
  await point(page.getByRole("link", { name: /Trade on Montra/ }).first(), { pause: 2600 });

  // 3. Connect.
  await h("caption", "3", "Connect your wallet", "MetaMask, Rabby or OKX Wallet. The site adds Elysium for you");
  await click(page.getByRole("button", { name: "Connect wallet" }).first(), { after: 1800 });

  // 4. Dividends.
  await h("caption", "4", "Dividends arrive in wNVDAx", "Each payout round, pro rata to your $SDRIP, straight to your wallet. Nothing to claim");
  await scrollTo("#dividends");
  await page.locator("#dividends", { hasText: "Dividends received" }).waitFor();
  await wait(1200);
  await point(page.locator("#dividends").getByText("Dividends received"), { pause: 1600 });
  await point(page.locator("#dividends").getByText(/Last payout/), { dx: 0.3, pause: 2600 });

  // 5. Burn.
  await h("caption", "5", "Anyone can run the next burn", "The vault buys $SDRIP with HYPE and sends it all to the dead address");
  await scrollTo("#burn");
  await point(page.locator("#burn").getByText("In the vault"), { pause: 1400 });
  await click(page.getByRole("button", { name: "Trigger burn" }), { after: 300 });
  await page.locator("#burn").getByText(/Burned about/).waitFor({ timeout: 30_000 });
  await wait(1400);
  await point(page.locator("#burn").getByText(/Burned about/), { dx: 0.2, pause: 1800 });
  await wait(600);

  // 6. Vote.
  await h("caption", "6", "Vote on the next payout stock", "Sign a free message, weighted by your $SDRIP. No transaction");
  await scrollTo("#vote");
  await point(page.locator("#vote").getByText("Wrapped NVIDIA xStock").first(), { dx: 0.3, pause: 1500 });
  await point(page.locator("#vote").getByText("EQX Tokenized TSLA").first(), { dx: 0.3, pause: 1500 });

  // 7. Proof.
  await h("caption", "7", "Check every contract yourself", "Token, vault, swap and payout contracts, all verified on the Elysium explorer");
  await scrollTo("#proof");
  await point(page.locator("#proof").getByText(/StockdripSwap/), { dx: 0.2, pause: 1600 });
  await point(page.locator("#proof").getByText("Dividend payouts (StockdripDisperse)"), { dx: 0.2, pause: 2200 });

  // Outro.
  await h("caption", "");
  await h("title", "outro");
  await wait(4200);

  clearInterval(tick);
  await cdp.send("Page.stopScreencast");
  await wait(300);
  await browser.close();

  const list = shots.map((s, i) => `file '${s.file}'\nduration ${Math.max(0.001, (shots[i + 1]?.t ?? s.t + 0.5) - s.t).toFixed(4)}`).join("\n");
  const listFile = path.join(frames, "list.txt");
  fs.writeFileSync(listFile, `${list}\nfile '${shots[shots.length - 1].file}'\n`);
  const out = path.join(here, "stockdrip-how-to.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile,
    "-vf", "scale=1920:1080:flags=lanczos,fps=30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", out]);
  fs.rmSync(frames, { recursive: true, force: true });
  console.log(`Wrote ${out} (${shots.length} frames)`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
