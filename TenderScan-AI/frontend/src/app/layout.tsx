import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "TenderScan.ai — Tender Requirement Extraction & Compliance Matrix",
  description:
    "Extract requirements from complex tender documents into a structured compliance matrix using AI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">
        <Navbar />
        <main className="pt-24 pb-20 px-4 sm:px-6 max-w-7xl mx-auto">{children}</main>
        <footer className="border-t border-slate-200/70 dark:border-slate-800/70 py-5 text-center text-xs text-slate-400 dark:text-slate-500">
          TenderScan.ai &middot; Designed &amp; Developed by Abhii
        </footer>
        <div className="fixed inset-0 pointer-events-none z-[-1] opacity-[0.03] select-none dark:opacity-[0.06]">
          <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(#000_1px,transparent_1px)] dark:bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:40px_40px]" />
        </div>
      </body>
    </html>
  );
}
