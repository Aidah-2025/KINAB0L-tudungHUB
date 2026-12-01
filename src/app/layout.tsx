import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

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
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
