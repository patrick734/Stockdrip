import { LAUNCH } from "@/config/launch";

/** The exact text a holder signs to vote (EIP-191 personal_sign). The server rebuilds it to check the signature. */
export function voteMessage(v: { round: string; choice: string; address: string; issued: string }): string {
  return [
    `${LAUNCH.brand.name} holder vote`,
    "",
    LAUNCH.vote.question,
    "",
    `Round: ${v.round}`,
    `Choice: ${v.choice}`,
    `Address: ${v.address.toLowerCase()}`,
    `Issued: ${v.issued}`,
  ].join("\n");
}
