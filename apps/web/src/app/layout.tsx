import "./globals.css";
import { Providers } from "./providers";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { AppShell } from "../components/app-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "INEMA BAKERY", template: "%s | INEMA BAKERY" },
  description: "Bakery stock, production and shop operations"
};

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}>
      <head><meta name="theme-color" content="#1F5B3A" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /></head>
      <body><Providers><AppShell>{children}</AppShell></Providers></body>
    </html>
  );
}
