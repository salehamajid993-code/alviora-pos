"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, Bell, Store, LogOut, Shield } from "lucide-react";
import { navigationItems } from "./Sidebar";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTenant } from "@/components/tenant/TenantProvider";
import { getRoleLabel } from "@/lib/rbac";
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
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { activeTenant, activeRole } = useTenant();
  const [settings, setSettings] = useState<BusinessSettingsData>(defaultSettings);
  const [loggingOut, setLoggingOut] = useState(false);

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

  const currentNav =
    navigationItems.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    ) || navigationItems[0];

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
      router.replace("/auth");
    } finally {
      setLoggingOut(false);
    }
  };

  const displayBusiness = activeTenant?.business_name || settings.outletName;
  const displayCurrency = activeTenant?.currency || settings.currency;
  const roleLabel = getRoleLabel(activeRole);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            {currentNav.name}
          </h2>
          <p className="hidden text-xs text-slate-500 sm:block">
            {activeTenant
              ? `${activeTenant.business_type} • ${activeTenant.outlet_name}`
              : "ALVIORA POS Workspace"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600 md:flex md:w-52">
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

        <div className="hidden items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 py-1.5 pr-3 pl-2 sm:flex">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#060D1F] text-cyan-400">
            <Store className="h-4 w-4" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <span>{displayBusiness}</span>
              <span className="inline-flex items-center gap-0.5 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800">
                <Shield className="h-2.5 w-2.5" />
                {roleLabel}
              </span>
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              {user?.email || `GST ${settings.gstRate}% (${displayCurrency})`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          title="Sign out"
          className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{loggingOut ? "..." : "Logout"}</span>
        </button>
      </div>
    </header>
  );
}
