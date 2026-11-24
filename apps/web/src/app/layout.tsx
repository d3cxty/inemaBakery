import "./globals.css";
import { Providers } from "./providers";
import localFont from "next/font/local";
import { AppShell } from "../components/app-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "INEMA BAKERY", template: "%s | INEMA BAKERY" },
  description: "Bakery stock, production and shop operations",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" }
    ],
    apple: [{ url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" }]
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "INEMA" }
};

const bricolage = localFont({
  src: "./fonts/bricolage-grotesque-latin.woff2",
  variable: "--font-bricolage",
  display: "swap",
  weight: "600 700"
});
const figtree = localFont({
  src: "./fonts/figtree-latin.woff2",
  variable: "--font-figtree",
  display: "swap",
  weight: "400 700"
});

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}>
      <head>
        <meta name="theme-color" content="#1F5B3A" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="apple-touch-icon" href="/brand/icon-192.png" sizes="192x192" />
      </head>
      <body><Providers><AppShell>{children}</AppShell></Providers></body>
    </html>
  );
}
