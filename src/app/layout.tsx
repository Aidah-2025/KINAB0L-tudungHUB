import type { Metadata } from "next";
import { Inter, Great_Vibes } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

const greatVibes = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-script",
});

export const metadata: Metadata = {
  title: "tudungHUB — Discover Your Preferred Hijabs",
  description:
    "Browse hijabs from Naelofar, dUCk, TudungPeople, Ariani and Shawl Publika. Sort by closest color match and filter by fabric, pattern and price.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={greatVibes.variable}>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
