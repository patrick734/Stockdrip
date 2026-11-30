"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LAUNCH } from "@/config/launch";

const KEY = "stockdrip:welcome-dismissed";

/** A one-line pointer to the welcome guide for first-time visitors; dismissed once, remembered in this browser. */
export function WelcomeBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(localStorage.getItem(KEY) !== "1");
    } catch {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // private mode: it just shows again next time
    }
  };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border border-emerald/40 bg-emerald/5 px-4 py-2.5 text-[13px]">
      <span className="chip border-emerald/50 text-emerald">New here</span>
      <span className="text-soft">
        Hold ${LAUNCH.brand.ticker} and get paid in {LAUNCH.payout.symbol}: four steps to get started.
      </span>
      <Link href="/welcome" className="num font-semibold text-emerald hover:underline">
        Welcome guide →
      </Link>
      <button onClick={close} aria-label="Dismiss" className="num ml-auto text-[12px] text-muted hover:text-text">
        ✕
      </button>
    </div>
  );
}
