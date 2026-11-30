# Stockdrip brand files

| File | Use |
|---|---|
| `logo.svg` | The mark: a drop with a rising chart (emerald #34D399, cyan #22D3EE). Scales to any size. |
| `app-icon.svg` | The mark on a dark rounded tile (favicon, app icons). |
| `x-profile.png` | X profile picture, 800×800 (X shows it as a circle). |
| `x-banner.png` | X header, 3000×1000: HYPE pair, paid in wNVDAx. Text sits clear of the profile picture's corner. |
| `token-1000.png`, `token-512.png` | Token image for the Montra launch and explorers. |
| `stockdrip-how-to.mp4` | 45-second walkthrough of the site (1920×1080), recorded on a local test copy of the contracts with `howto.js`. |
| `share-card.png` | The preview card shown when the site's link is shared (1200×630). The site generates it live. |

Colours: background #050607, panel #0A0D10, emerald #34D399, cyan #22D3EE, text #E6EDF3.
Fonts: Inter (headings and text) and JetBrains Mono (numbers and labels).

Re-render the banner and token images with `node brand/render.js` (needs Playwright).
