import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, LAUNCH } from "@/config/launch";

export const metadata: Metadata = { title: `Privacy · ${LAUNCH.brand.name}` };

const UPDATED = "27 November 2026";

export default function Privacy() {
  const n = LAUNCH.brand.name;
  const t = LAUNCH.brand.ticker;
  const who = LAUNCH.legal.entity || `the team behind ${n}`;
  const contact = LAUNCH.legal.email ? (
    <a href={`mailto:${LAUNCH.legal.email}`} className="text-cyan hover:underline">{LAUNCH.legal.email}</a>
  ) : LAUNCH.links.x ? (
    <a href={LAUNCH.links.x} target="_blank" rel="noreferrer" className="text-cyan hover:underline">our X account</a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "about",
      title: "About this policy",
      body: (
        <p>
          This policy explains what {who} collects when you use this website, why, and your choices. There are no accounts, no sign-ups and no email lists: the Site works from
          your wallet address and public blockchain data. See also the <Link href="/terms" className="text-cyan hover:underline">Terms</Link>.
        </p>
      ),
    },
    {
      id: "collect",
      title: "What we collect",
      body: (
        <>
          <Bullets
            items={[
              <>
                <b className="text-text">When you vote:</b> your wallet address, your choice, the signed message and its signature, the time, and the vote&apos;s weight (your $
                {t} balance). This is what makes the vote verifiable.
              </>,
              <>
                <b className="text-text">When you connect a wallet:</b> your address is read in your browser to show your balance and dividends. It&apos;s sent to our server
                only to look up your payouts and votes, and isn&apos;t stored for that.
              </>,
              <>
                <b className="text-text">Server logs:</b> our hosting provider may keep standard request logs (such as IP address and time) for security, for a short period.
              </>,
            ]}
          />
          <p>We don&apos;t collect names, emails, ID documents, private keys or seed phrases, and we never ask for them.</p>
        </>
      ),
    },
    {
      id: "storage",
      title: "Cookies and local storage",
      body: (
        <p>
          We don&apos;t use advertising or analytics trackers. Your browser stores two small things locally: your wallet library remembers which wallet you connected, and the Site
          remembers if you dismissed the welcome banner. You can clear both in your browser at any time.
        </p>
      ),
    },
    {
      id: "public",
      title: "What's public anyway",
      body: (
        <p>
          Everything on Elysium (chain {ELYSIUM.id}) is public: balances, trades, dividend payments and burns are visible to anyone on the explorer, whether or not you use this
          Site. Vote tallies are shown publicly; individual votes are linked to wallet addresses so they can be verified.
        </p>
      ),
    },
    {
      id: "share",
      title: "Who else is involved",
      body: (
        <Bullets
          items={[
            <>The Elysium RPC provider, which your browser and our server query for on-chain data (it sees the addresses being looked up).</>,
            <>Our hosting provider, and a database provider if votes are stored with one.</>,
            <>Montra Markets, when you follow a link there to trade (its own policies apply).</>,
            <>Your wallet app, which handles your keys and signatures on your device.</>,
          ]}
        />
      ),
    },
    {
      id: "keep",
      title: "How long we keep it",
      body: (
        <p>
          Vote records are kept for the life of the vote round and its results. Server logs are kept briefly for security. On-chain data is permanent and can&apos;t be changed or
          deleted by anyone.
        </p>
      ),
    },
    {
      id: "rights",
      title: "Your choices",
      body: (
        <p>
          You can use the dashboard without voting or connecting a wallet. To have your vote record deleted, contact us through {contact}; we may ask you to sign a message with
          that wallet to show it&apos;s yours. If you&apos;re in the EU or UK you also have rights of access, correction and objection, and can complain to your data protection
          authority.
        </p>
      ),
    },
    {
      id: "changes",
      title: "Changes",
      body: <p>If this policy changes, we&apos;ll update the date at the top and announce significant changes on our channels.</p>,
    },
    { id: "contact", title: "Contact", body: <p>Questions about your data: {contact}.</p> },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Privacy policy"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={
        <Bullets
          items={[
            <>No accounts, no emails, no trackers. We never ask for your keys.</>,
            <>We only store what a vote needs to be verifiable: address, choice, signature and weight.</>,
            <>Everything on Elysium is public by nature; we just display it.</>,
          ]}
        />
      }
      sections={sections}
    />
  );
}
