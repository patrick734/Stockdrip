import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { LAUNCH } from "@/config/launch";
import { feeBreakdown } from "@/lib/econ";

export const alt = `${LAUNCH.brand.name} ($${LAUNCH.brand.ticker})`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when the site's link is shared on X, Telegram and elsewhere. */
export default async function OpengraphImage() {
  // Inter (OFL), bundled in web/assets, so the card matches the site.
  const [semibold, medium] = await Promise.all([
    readFile(path.join(process.cwd(), "assets", "InterDisplay-SemiBold.otf")),
    readFile(path.join(process.cwd(), "assets", "Inter-Medium.otf")),
  ]);
  const f = feeBreakdown();
  const name = LAUNCH.brand.name;
  const cut = name.toLowerCase().endsWith("drip") ? name.length - 4 : name.length;
  const chips: [string, string][] = [
    [`${f.holders.toFixed(2)}% to holders`, "#34D399"],
    [`${f.buyback.toFixed(2)}% buyback & burn`, "#22D3EE"],
    ["on every trade", "#7D8A96"],
  ];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 70,
          background: "#050607",
          backgroundImage: "linear-gradient(rgba(52,211,153,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(52,211,153,0.07) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          color: "#E6EDF3",
          fontFamily: "Inter",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <svg width="84" height="84" viewBox="0 0 64 64" fill="none">
            <path d="M32 5C32 5 12 29 12 41a20 20 0 0 0 40 0C52 29 32 5 32 5z" stroke="#34D399" strokeWidth="4" strokeLinejoin="round" />
            <path d="M21 47l8-8 6 5 9-11" stroke="#22D3EE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M38 33h6v6" stroke="#22D3EE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 600, letterSpacing: -1.5 }}>
              <span>{name.slice(0, cut)}</span>
              <span style={{ color: "#34D399" }}>{name.slice(cut)}</span>
            </div>
            <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: "#7D8A96", letterSpacing: 2 }}>{`$${LAUNCH.brand.ticker} · MONTRA · ELYSIUM`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 62, fontWeight: 600, lineHeight: 1.12, letterSpacing: -1.5 }}>
          <span>Hold the coin.</span>
          <div style={{ display: "flex" }}>
            <span>Earn&nbsp;</span>
            <span style={{ color: "#34D399" }}>{LAUNCH.payout.symbol}</span>
            <span>&nbsp;+ auto&nbsp;</span>
            <span style={{ color: "#22D3EE" }}>buyback & burn</span>
            <span>.</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 24, fontWeight: 500 }}>
          {chips.map(([t, c]) => (
            <div key={t} style={{ display: "flex", border: `2px solid ${c}`, color: c, padding: "8px 16px" }}>
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Inter", data: semibold, weight: 600, style: "normal" },
        { name: "Inter", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
