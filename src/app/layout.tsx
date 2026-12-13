import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { APP_NAME } from "@/lib/branding";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — Apartment Management`,
  description:
    "Rentt is an apartment management dashboard for staggered rent tracking, partial payments, lease renewals, and a private tenant ID vault.",
  verification: {
    google: "Qo1Hy562cSSa34zMyZxOKUy4u0Kca1pQfIiKwEHxYYo",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
