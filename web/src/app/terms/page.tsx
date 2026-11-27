import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, LAUNCH } from "@/config/launch";

export const metadata: Metadata = { title: `Terms · ${LAUNCH.brand.name}` };

const UPDATED = "27 November 2026";

export default function Terms() {
  const n = LAUNCH.brand.name;
  const t = LAUNCH.brand.ticker;
  const sym = LAUNCH.quote.symbol;
  const who = LAUNCH.legal.entity ? `${LAUNCH.legal.entity} (“${n}”, “we”, “us”)` : `the team behind ${n} (“${n}”, “we”, “us”)`;
  const contact = LAUNCH.legal.email ? (
    <a href={`mailto:${LAUNCH.legal.email}`} className="text-cyan hover:underline">{LAUNCH.legal.email}</a>
  ) : LAUNCH.links.x ? (
    <a href={LAUNCH.links.x} target="_blank" rel="noreferrer" className="text-cyan hover:underline">our X account</a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "agreement",
      title: "These terms",
      body: (
        <p>
          These terms are an agreement between you and {who}. They cover this website and its tools: the dashboard, the burn trigger, the calculator and the holder vote (the
          &ldquo;Site&rdquo;). By using the Site you accept them. How we handle data is in the <Link href="/privacy" className="text-cyan hover:underline">Privacy Policy</Link>.
        </p>
      ),
    },
    {
      id: "eligibility",
      title: "Who can use it",
      body: (
        <p>
          You must be at least 18 and able to enter a binding agreement where you live. Don&apos;t use the Site if you&apos;re on a sanctions list, act for someone who is, or are
          in a place where using it would break the law.
        </p>
      ),
    },
    {
      id: "service",
      title: "What the Site is",
      body: (
        <>
          <p>
            The Site shows public on-chain data about ${t} on Elysium (chain {ELYSIUM.id}) and gives you an interface to public smart contracts. It is non-custodial: we never hold
            your funds or keys, and every transaction is signed by you in your own wallet. Transactions on Elysium are final once confirmed.
          </p>
          <p>${t} trades on Montra Markets, a third-party launchpad. Trading happens on Montra and in its pool, under Montra&apos;s own terms.</p>
        </>
      ),
    },
    {
      id: "dividends",
      title: "Dividends and burns",
      body: (
        <>
          <p>
            The creator share of ${t}&apos;s trading fees is claimed by the project&apos;s dev wallet and distributed in payout rounds: a share to holders in {sym}, a share to the
            buyback vault for burns, and a share to the project. The Docs explain how.
          </p>
          <Bullets
            items={[
              <>Payout amounts depend on trading volume and fees, so they vary and can be zero. Holding ${t} is not a promise of any payment.</>,
              <>
                Payout rounds are run by the project at its discretion. Eligibility rules (such as the minimum holding of {LAUNCH.dividends.minHolderTokens.toLocaleString("en-US")} $
                {t}, the snapshot timing and excluded addresses) are published in the Docs and may change.
              </>,
              <>${t} is not a share in any company, and holding it gives no ownership of the underlying stock.</>,
              <>Anyone may trigger a burn when the vault is ready. A caller bounty, when switched on, is paid by the contract under its published settings.</>,
            ]}
          />
        </>
      ),
    },
    {
      id: "vote",
      title: "The holder vote",
      body: (
        <p>
          Votes are signed messages, not transactions. The result is a signal the team takes into account; it isn&apos;t binding and doesn&apos;t move any funds by itself.
        </p>
      ),
    },
    {
      id: "conduct",
      title: "Fair use",
      body: (
        <Bullets
          items={[
            <>Don&apos;t attack, overload or try to disrupt the Site or its contracts.</>,
            <>Don&apos;t forge or replay votes, or use the Site to mislead others or break the law.</>,
            <>If you find a security issue, tell us through {contact} rather than exploiting it.</>,
          ]}
        />
      ),
    },
    {
      id: "information",
      title: "Information, not advice",
      body: (
        <p>
          Everything on the Site, including the calculator, is general information. Estimates are based on stated assumptions and current data, not predictions. Nothing here is
          financial, investment, tax or legal advice, and your decisions are your own.
        </p>
      ),
    },
    {
      id: "onchain",
      title: "How blockchains work",
      body: (
        <p>
          Prices of tokens and tokenized stocks are set by the market and change over time. The Site depends on Elysium, Montra, wallets and RPC providers, which can sometimes be
          slow or unavailable, and data shown may lag the chain. You are responsible for any taxes on your activity.
        </p>
      ),
    },
    {
      id: "warranty",
      title: "As is",
      body: (
        <p>
          The Site is provided as is and as available. To the extent the law allows, we make no warranties about it, including that it will be uninterrupted or error-free, or
          that the data shown is complete.
        </p>
      ),
    },
    {
      id: "liability",
      title: "Limits on liability",
      body: (
        <p>
          To the extent the law allows, we aren&apos;t liable for indirect or consequential losses, or for losses from market prices, smart contracts, third-party services or
          your own transactions. Our total liability for any claim about the Site is limited to US$100. Where the law doesn&apos;t allow these limits, they apply as far as it
          does.
        </p>
      ),
    },
    {
      id: "changes",
      title: "Changes",
      body: (
        <p>
          We may update these terms; the date at the top shows the latest version, and we&apos;ll announce significant changes on our channels. Continuing to use the Site means
          you accept the updated terms. If any part can&apos;t be enforced, the rest still applies.
        </p>
      ),
    },
    ...(LAUNCH.legal.jurisdiction
      ? [
          {
            id: "law",
            title: "Governing law",
            body: <p>These terms are governed by the laws of {LAUNCH.legal.jurisdiction}, unless the law where you live gives you the right to other rules or courts.</p>,
          },
        ]
      : []),
    { id: "contact", title: "Contact", body: <p>Questions about these terms: {contact}.</p> },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Terms of use"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={
        <Bullets
          items={[
            <>The Site is a non-custodial interface: you keep your own wallet, and we never hold your funds.</>,
            <>Holders are paid in {sym} through payout rounds; amounts depend on trading volume.</>,
            <>Calculator figures are estimates, and nothing here is financial advice.</>,
          ]}
        />
      }
      sections={sections}
    />
  );
}
