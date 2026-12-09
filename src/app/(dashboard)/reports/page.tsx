"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Utensils,
  ChefHat,
  QrCode,
  Printer,
  TrendingUp,
} from "lucide-react";
import {
  ORDERS_STORAGE_KEY,
  PRODUCTS_STORAGE_KEY,
  CATEGORIES_STORAGE_KEY,
  TABLES_STORAGE_KEY,
  KOTS_STORAGE_KEY,
  readLocal,
  type OrderRecord,
  type RestaurantTable,
  type KitchenOrderTicket,
} from "@/lib/pos-store";
import { formatMoney } from "@/lib/pos-billing";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "@/app/(dashboard)/settings/page";

interface ReportCategory {
  id: string;
  name: string;
}

interface ReportProduct {
  id: string;
  name: string;
  category?: string;
  price: number;
  stock?: number;
}

export default function ReportsPage() {
  const [currency, setCurrency] = useState<string>("₹");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ReportProduct[]>([]);
  const [categories, setCategories] = useState<ReportCategory[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [kots, setKots] = useState<KitchenOrderTicket[]>([]);

  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsed: BusinessSettingsData = {
          ...defaultSettings,
          ...JSON.parse(savedSettings),
        };
        setCurrency(parsed.currency || "₹");
      }
    } catch {
      // ignore storage parse errors
    }

    setOrders(readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []));
    setProducts(readLocal<ReportProduct[]>(PRODUCTS_STORAGE_KEY, []));
    setCategories(readLocal<ReportCategory[]>(CATEGORIES_STORAGE_KEY, []));
    setTables(readLocal<RestaurantTable[]>(TABLES_STORAGE_KEY, []));
    setKots(readLocal<KitchenOrderTicket[]>(KOTS_STORAGE_KEY, []));
  }, []);

  const totalRevenue = useMemo(
    () => orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
    [orders]
  );

  const avgTicketValue = useMemo(
    () => (orders.length > 0 ? totalRevenue / orders.length : 0),
    [totalRevenue, orders.length]
  );

  const dineInOrders = useMemo(
    () => orders.filter((o) => o.orderType === "Dine-in"),
    [orders]
  );

  const takeawayOrders = useMemo(
    () => orders.filter((o) => o.orderType === "Takeaway"),
    [orders]
  );

  const qrOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          String(o.id || "").startsWith("QR-") ||
          String(o.fulfillmentNote || "").toLowerCase().includes("qr")
      ),
    [orders]
  );

  const activeTables = useMemo(
    () => tables.filter((t) => !t.mergedIntoTableId),
    [tables]
  );

  const topSellingItems = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const ord of orders) {
      for (const item of ord.items || []) {
        const qty = Number(item.qty) || 1;
        const lineTotal =
          typeof item.lineTotal === "number"
            ? item.lineTotal
            : (Number(item.price) || 0) * qty;
        const existing = map.get(item.name) || {
          name: item.name,
          qty: 0,
          revenue: 0,
        };
        existing.qty += qty;
        existing.revenue += lineTotal;
        map.set(item.name, existing);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [orders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#060D1F] text-cyan-400">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Restaurant & Cafe Analytics
            </h2>
            <p className="text-[11px] text-slate-500">
              Order channels, table floor occupancy, KDS/KOT flow, and menu revenue
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#060D1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print Report</span>
        </button>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Total Order Volume</p>
          <p className="mt-1 text-xl font-black text-slate-950">
            {formatMoney(totalRevenue, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">{orders.length} total orders</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Average Ticket Size</p>
          <p className="mt-1 text-xl font-black text-slate-950">
            {formatMoney(avgTicketValue, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Per order average</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Active Tables</p>
          <p className="mt-1 text-xl font-black text-slate-950">
            {activeTables.filter((t) => t.status === "Occupied").length} /{" "}
            {activeTables.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Occupied vs total floor</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">KOT Tickets Issued</p>
          <p className="mt-1 text-xl font-black text-slate-950">{kots.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {kots.filter((k) => k.status === "Ready" || k.status === "Served").length}{" "}
            ready/served
          </p>
        </div>
      </div>

      {/* Restaurant & Cafe Channel / Table / KDS Breakdown */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-4 w-4 text-cyan-600" />
            <span>Order Channels & QR Mix</span>
          </div>
          <div className="mt-3 space-y-2 text-xs text-slate-700">
            <div className="flex justify-between">
              <span>Dine-in Orders</span>
              <span className="font-bold">{dineInOrders.length}</span>
            </div>
            <div className="flex justify-between">
              <span>Takeaway Orders</span>
              <span className="font-bold">{takeawayOrders.length}</span>
            </div>
            <div className="flex justify-between">
              <span>QR Menu Orders</span>
              <span className="font-bold">{qrOrders.length}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Utensils className="h-4 w-4 text-cyan-600" />
            <span>Table Floor Status</span>
          </div>
          <div className="mt-3 space-y-2 text-xs text-slate-700">
            <div className="flex justify-between">
              <span>Occupied Tables</span>
              <span className="font-bold">
                {activeTables.filter((t) => t.status === "Occupied").length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Available Tables</span>
              <span className="font-bold">
                {activeTables.filter((t) => t.status === "Available").length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Active Tables</span>
              <span className="font-bold">{activeTables.length}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ChefHat className="h-4 w-4 text-cyan-600" />
            <span>KDS / KOT Ticket Flow</span>
          </div>
          <div className="mt-3 space-y-2 text-xs text-slate-700">
            <div className="flex justify-between">
              <span>New / Preparing KOTs</span>
              <span className="font-bold">
                {kots.filter((k) => k.status === "New" || k.status === "Preparing").length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Ready KOTs</span>
              <span className="font-bold">
                {kots.filter((k) => k.status === "Ready").length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Served KOTs</span>
              <span className="font-bold">
                {kots.filter((k) => k.status === "Served").length}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Top Selling Dishes & Menu Category Mix */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <TrendingUp className="h-4 w-4 text-cyan-600" />
            <span>Top Dishes by Revenue</span>
          </div>
          {topSellingItems.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No itemized order history yet. Complete an order to see top dishes.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5 text-xs">
              {topSellingItems.map((dish) => (
                <div
                  key={dish.name}
                  className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
                >
                  <div>
                    <p className="font-bold text-slate-900">{dish.name}</p>
                    <p className="text-[11px] text-slate-500">{dish.qty} sold</p>
                  </div>
                  <span className="font-extrabold text-slate-950">
                    {formatMoney(dish.revenue, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Catalog Mix by Category</h3>
          {categories.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              {products.length} total menu items configured.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {categories.map((cat) => {
                const count = products.filter((p) => p.category === cat.name).length;
                const pct =
                  products.length > 0 ? Math.round((count / products.length) * 100) : 0;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>{cat.name}</span>
                      <span>
                        {count} items ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
