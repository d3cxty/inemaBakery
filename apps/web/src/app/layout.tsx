import "./globals.css";
import { Providers } from "./providers";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { AppShell } from "../components/app-shell";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}>
      <body><Providers><AppShell>{children}</AppShell></Providers></body>
    </html>
  );
}
