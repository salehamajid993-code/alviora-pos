"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, Search, Bell, Store } from "lucide-react";
import { navigationItems } from "./Sidebar";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "@/app/(dashboard)/settings/page";

interface HeaderProps {
  onOpenSidebar: () => void;
}

export default function Header({ onOpenSidebar }: HeaderProps) {
  const pathname = usePathname();
  const [settings, setSettings] = useState<BusinessSettingsData>(defaultSettings);

  useEffect(() => {
    const syncSettings = () => {
      try {
        const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (saved) {
          setSettings({ ...defaultSettings, ...JSON.parse(saved) });
        }
      } catch {
        // ignore storage errors
      }
    };

    syncSettings();
    window.addEventListener("storage", syncSettings);
    const interval = setInterval(syncSettings, 1000);
    return () => {
      window.removeEventListener("storage", syncSettings);
      clearInterval(interval);
    };
  }, []);

  const currentNav = navigationItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const pageTitle = currentNav ? currentNav.name : "ALVIORA POS";

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              {pageTitle}
            </h1>
            <span className="hidden rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 ring-1 ring-cyan-600/20 sm:inline-block">
              SaaS POS
            </span>
          </div>
          <p className="hidden text-xs text-slate-500 sm:block">
            {settings.businessName} • Multi-Tenant Point of Sale
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-4">
        <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600 md:flex md:w-64">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Quick search..."
            className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <button
          type="button"
          className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          aria-label="Notifications"
        >
          <Bell className="h-4.5 w-4.5" />
          <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-cyan-500" />
        </button>

        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 py-1.5 pr-3 pl-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#060D1F] text-cyan-400">
            <Store className="h-4 w-4" />
          </div>
          <div className="hidden text-left sm:block">
            <div className="text-xs font-semibold text-slate-800">
              {settings.outletName}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              GST {settings.gstRate}% ({settings.currency})
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
