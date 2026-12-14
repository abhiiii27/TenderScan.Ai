"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, FileSearch, LogIn, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const [dark, setDark] = React.useState(false);
  const [user, setUser] = React.useState<User | null>(null);

  React.useEffect(() => {
    const saved = localStorage.getItem("tenderscan_theme") === "dark";
    setDark(saved);
    document.documentElement.classList.toggle("dark", saved);
  }, []);

  React.useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => setUser(u));
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("tenderscan_theme", next ? "dark" : "light");
  };

  const handleLogin = async () => {
    if (!auth) return;
    await signInWithPopup(auth, googleProvider);
  };

  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
  };

  return (
    <header className="fixed top-0 w-full bg-white/70 backdrop-blur-xl border-b border-gray-100 z-50 dark:bg-slate-950/80 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 sm:gap-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 cursor-pointer transition-opacity hover:opacity-90"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[#0F172A] dark:bg-white rounded-xl flex items-center justify-center shadow-xs">
              <ShieldCheck className="text-white dark:text-slate-900 w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="font-bold text-base sm:text-lg tracking-tight whitespace-nowrap">
              TenderScan<span className="text-slate-400">.ai</span>
            </span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main navigation">
            <Link
              href="/"
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors",
                pathname === "/"
                  ? "text-slate-900 bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:text-white dark:border-slate-700"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              )}
            >
              <FileSearch className="w-3.5 h-3.5 shrink-0" />
              <span>Scanner</span>
            </Link>
            <Link
              href="/company"
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors",
                pathname === "/company"
                  ? "text-slate-900 bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:text-white dark:border-slate-700"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              )}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Company</span>
              <span className="hidden sm:inline">Company Profile</span>
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {isFirebaseConfigured ? (
            user ? (
              <div className="flex items-center gap-2">
                <span className="hidden md:inline text-xs font-semibold text-slate-600 dark:text-slate-300 max-w-[140px] truncate">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign Out"
                  className="text-slate-500 hover:text-rose-500 transition-colors p-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Button variant="primary" size="sm" onClick={handleLogin}>
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </Button>
            )
          ) : (
            <span className="hidden sm:inline-flex items-center rounded-full bg-slate-50 border border-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
              Local Dev Mode
            </span>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white transition-colors cursor-pointer"
          >
            {dark ? <Sun className="w-4 h-4 sm:w-5 sm:h-5" /> : <Moon className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
