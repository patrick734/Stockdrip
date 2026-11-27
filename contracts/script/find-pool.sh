#!/usr/bin/env bash
# Prints the exact Uniswap v4 pool key of a Montra launch, read from the launch transaction's Initialize event.
#
#   ./script/find-pool.sh <launch tx hash>
#
# Uses ELYSIUM_RPC_URL (default: the public Elysium RPC) and POOL_MANAGER from deploy.env if present.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f deploy.env ] && set -a && . ./deploy.env && set +a
RPC=${ELYSIUM_RPC_URL:-https://rpc.elysium.kinetiq.xyz}
PM=$(printf '%s' "${POOL_MANAGER:-0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1}" | tr 'A-F' 'a-f')
TX=${1:?Usage: ./script/find-pool.sh <launch tx hash>}
# Initialize(bytes32 indexed id, address indexed currency0, address indexed currency1, uint24 fee, int24 tickSpacing, address hooks, uint160 sqrtPriceX96, int24 tick)
TOPIC=$(cast keccak "Initialize(bytes32,address,address,uint24,int24,address,uint160,int24)")

cast receipt "$TX" --rpc-url "$RPC" --json | python3 -c '
import json, sys
pm, topic = sys.argv[1], sys.argv[2]
r = json.load(sys.stdin)
for log in r["logs"]:
    if log["address"].lower() != pm or log["topics"][0] != topic:
        continue
    data = log["data"][2:]
    words = [data[i:i + 64] for i in range(0, len(data), 64)]
    fee = int(words[0], 16)
    spacing = int(words[1], 16)
    if spacing >= 2**255: spacing -= 2**256
    hooks = "0x" + words[2][24:]
    print("Pool id:     " + log["topics"][1])
    print("currency0:   0x" + log["topics"][2][26:])
    print("currency1:   0x" + log["topics"][3][26:])
    print()
    print("Put these in deploy.env:")
    print("POOL_FEE=%d" % fee)
    print("TICK_SPACING=%d" % spacing)
    print("HOOKS=%s" % hooks)
    sys.exit(0)
print("No Uniswap v4 Initialize event from %s in that transaction. Is it the launch tx, and is POOL_MANAGER right?" % pm)
sys.exit(1)
' "$PM" "$TOPIC"
