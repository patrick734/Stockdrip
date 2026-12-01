import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { LAUNCH } from "@/config/launch";
import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  metadataBase: new URL(LAUNCH.links.site),
  title: `${LAUNCH.brand.name} ($${LAUNCH.brand.ticker})`,
  description: LAUNCH.brand.tagline,
  openGraph: { type: "website", url: "/", siteName: LAUNCH.brand.name },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#050607", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
