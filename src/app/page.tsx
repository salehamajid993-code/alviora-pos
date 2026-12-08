import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ShoppingCart, ShieldCheck, Database } from "lucide-react";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col justify-between bg-[#060D1F] text-white">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="relative h-10 w-10 overflow-hidden rounded-xl border border-cyan-500/35 bg-black">
            <Image
              src="/images/alviora-logo.jpg"
              alt="Alviora Technologies Logo"
              fill
              sizes="40px"
              className="object-cover"
              priority
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-wider">ALVIORA</span>
              <span className="rounded bg-gradient-to-r from-blue-600 to-cyan-500 px-1.5 py-0.5 text-[10px] font-extrabold">
                POS
              </span>
            </div>
            <p className="text-[10px] tracking-[0.16em] text-cyan-400 uppercase">
              Technologies
            </p>
          </div>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95"
        >
          <span>Launch Workspace</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <section className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="max-w-2xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-300">
            Multi-Tenant Cloud &amp; Local Point of Sale
          </span>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            Fast billing, stock sync, and outlet control with{" "}
            <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
              ALVIORA POS
            </span>
            .
          </h1>

          <p className="text-base leading-relaxed text-slate-300">
            Manage POS billing, products, categories, customers, inventory,
            sales reports, staff shifts, and business settings from one unified
            workspace.
          </p>

          <div className="flex flex-wrap gap-3.5 pt-2">
            <Link
              href="/pos"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 text-sm font-semibold text-white hover:opacity-95"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>Open POS Terminal</span>
            </Link>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
            >
              <span>Go to Dashboard</span>
            </Link>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <ShoppingCart className="h-5 w-5 text-cyan-400" />
            <h2 className="mt-3 text-sm font-bold">Instant POS &amp; Receipts</h2>
            <p className="mt-1 text-xs text-slate-400">
              Dynamic GST calculation, auto stock deduction, customer visit
              tracking, and printable bills.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <Database className="h-5 w-5 text-cyan-400" />
            <h2 className="mt-3 text-sm font-bold">Local + Supabase Ready</h2>
            <p className="mt-1 text-xs text-slate-400">
              Works immediately in local storage and supports push/pull sync
              with Supabase PostgreSQL.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
            <h2 className="mt-3 text-sm font-bold">Multi-Outlet Settings</h2>
            <p className="mt-1 text-xs text-slate-400">
              Customize outlet name, GST rate, currency symbol, and receipt
              footer in real time.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800/80 px-6 py-5 text-center text-xs text-slate-500">
        Alviora Technologies • ALVIORA POS SaaS Platform
      </footer>
    </main>
  );
}
