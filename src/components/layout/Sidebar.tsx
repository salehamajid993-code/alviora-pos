"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  FolderTree,
  ReceiptText,
  Users,
  Boxes,
  BarChart3,
  UserCog,
  Settings,
  X,
  ShieldCheck,
} from "lucide-react";

export interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

export const navigationItems: NavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "POS Billing", href: "/pos", icon: ShoppingCart, badge: "Terminal" },
  { name: "Products", href: "/products", icon: Package },
  { name: "Categories", href: "/categories", icon: FolderTree },
  { name: "Orders & Bills", href: "/orders", icon: ReceiptText },
  { name: "Customers", href: "/customers", icon: Users },
  { name: "Inventory", href: "/inventory", icon: Boxes },
  { name: "Sales Reports", href: "/reports", icon: BarChart3 },
  { name: "Staff", href: "/staff", icon: UserCog },
  { name: "Business Settings", href: "/settings", icon: Settings },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs transition-opacity lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col bg-[#060D1F] text-slate-300 transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between gap-2 border-b border-slate-800/80 px-4">
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-3 focus:outline-none"
            onClick={onClose}
          >
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-cyan-500/35 bg-black shadow-md shadow-cyan-500/10">
              <Image
                src="/images/alviora-logo.jpg"
                alt="Alviora Technologies Official Logo"
                fill
                sizes="40px"
                className="object-cover"
                priority
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold tracking-wider text-white">
                  ALVIORA
                </span>
                <span className="shrink-0 rounded bg-gradient-to-r from-blue-600 to-cyan-500 px-1.5 py-0.5 text-[10px] font-extrabold tracking-widest text-white">
                  POS
                </span>
              </div>
              <span className="truncate text-[10px] font-medium tracking-[0.16em] text-cyan-400/90 uppercase">
                Technologies
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-5">
          <div className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Core Operations
          </div>
          <nav className="space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={onClose}
                  className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? "bg-gradient-to-r from-blue-600/25 to-cyan-500/15 text-white shadow-xs ring-1 ring-cyan-500/40"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`h-4.5 w-4.5 transition-colors ${
                        isActive
                          ? "text-cyan-400"
                          : "text-slate-400 group-hover:text-cyan-300"
                      }`}
                    />
                    <span>{item.name}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        isActive
                          ? "bg-cyan-500/20 text-cyan-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              <span>Tenant Workspace</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Local workspace active. Ready for Supabase cloud sync.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
