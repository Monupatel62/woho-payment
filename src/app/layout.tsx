import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title:       "WohoTest — Secure Payment",
  description: "Pay securely to unlock WohoTest access.",
  robots:      { index: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
