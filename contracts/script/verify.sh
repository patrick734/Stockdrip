#!/usr/bin/env bash
# Verifies a deployed BuybackAndBurnVault on the Elysium explorer (Blockscout), using the same deploy.env.
#
#   ./script/verify.sh <vault address>
#   ./script/verify.sh disperse <StockdripDisperse address>
#   ./script/verify.sh swap <StockdripSwap address>   (PAYOUT_* overrides as for DeployDisperse)
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = "disperse" ]; then
  D=${2:?Usage: ./script/verify.sh disperse <address>}
  forge verify-contract "$D" src/StockdripDisperse.sol:StockdripDisperse \
    --chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch
  echo "Explorer: https://elysium.kinetiq.xyz/explorer/address/$D"
  exit 0
fi
if [ "${1:-}" = "swap" ]; then
  S=${2:?Usage: ./script/verify.sh swap <address>}
  PM=${POOL_MANAGER:-0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1}
  KEY="(0x0000000000000000000000000000000000000000,${PAYOUT_STOCK:-0x11265018bF2d5a99fb71EFaE73aD670203C1dF44},${PAYOUT_POOL_FEE:-3000},${PAYOUT_POOL_SPACING:-60},${PAYOUT_POOL_HOOKS:-0x0000000000000000000000000000000000000000})"
  ARGS=$(cast abi-encode "constructor(address,(address,address,uint24,int24,address))" "$PM" "$KEY")
  forge verify-contract "$S" src/StockdripSwap.sol:StockdripSwap \
    --chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --constructor-args "$ARGS" --watch
  echo "Explorer: https://elysium.kinetiq.xyz/explorer/address/$S"
  exit 0
fi
set -a; . ./deploy.env; set +a
VAULT=${1:?Usage: ./script/verify.sh <vault address>}
PM=${POOL_MANAGER:-0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1}
QUOTE=${QUOTE:-0x0000000000000000000000000000000000000000}
HOOKS=${HOOKS:-0x0000000000000000000000000000000000000000}
lc() { printf '%s' "$1" | tr 'A-F' 'a-f'; }
if [[ "$(lc "$TOKEN")" < "$(lc "$QUOTE")" ]]; then C0=$TOKEN; C1=$QUOTE; else C0=$QUOTE; C1=$TOKEN; fi
ARGS=$(cast abi-encode "constructor(address,(address,address,uint24,int24,address),address,address,(uint256,uint256,uint32,uint16,uint256,uint16))" \
  "$PM" "($C0,$C1,$POOL_FEE,$TICK_SPACING,$HOOKS)" "$TOKEN" "$OWNER" \
  "(${THRESHOLD},${MAX_BATCH:-0},${COOLDOWN:-0},${BOUNTY_BPS:-50},${BOUNTY_CAP:-0},${MAX_IMPACT_BPS:-300})")
forge verify-contract "$VAULT" src/BuybackAndBurnVault.sol:BuybackAndBurnVault \
  --chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ \
  --constructor-args "$ARGS" --watch
echo "Explorer: https://elysium.kinetiq.xyz/explorer/address/$VAULT"
