"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  IndianRupee,
  ReceiptText,
  Package,
  Users,
  ShoppingCart,
  Database,
} from "lucide-react";
import {
  PRODUCTS_STORAGE_KEY,
  defaultProducts,
  type ProductItem,
} from "../products/page";
import { ORDERS_STORAGE_KEY, type OrderRecord } from "../orders/page";
import { pingSupabase } from "@/lib/pos-store";

export default function DashboardPage() {
  const [revenue, setRevenue] = useState(0);
  const [ordersCount, setOrdersCount] = useState(0);
  const [productsCount, setProductsCount] = useState(defaultProducts.length);
  const [dbStatus, setDbStatus] = useState("Local Mode (localStorage)");
  const [dbConnected, setDbConnected] = useState(false);

  useEffect(() => {
    try {
      const savedOrdersRaw = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (savedOrdersRaw) {
        const orders: OrderRecord[] = JSON.parse(savedOrdersRaw);
        setOrdersCount(orders.length);
        setRevenue(orders.reduce((sum, order) => sum + order.total, 0));
      }

      const savedProductsRaw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (savedProductsRaw) {
        const products: ProductItem[] = JSON.parse(savedProductsRaw);
        setProductsCount(products.length);
      }
    } catch {
      // ignore storage errors
    }

    pingSupabase().then((res) => {
      setDbConnected(res.ok);
      setDbStatus(res.ok ? res.message : "Local Mode (localStorage)");
    });
  }, []);

  const cards = [
    {
      title: "Today's Revenue",
      value: `₹${revenue.toLocaleString("en-IN")}`,
      icon: IndianRupee,
    },
    {
      title: "Completed Orders",
      value: String(ordersCount),
      icon: ReceiptText,
    },
    {
      title: "Active Products",
      value: String(productsCount),
      icon: Package,
    },
    {
      title: "Customers",
      value: String(ordersCount),
      icon: Users,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#060D1F] p-6 text-white">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-xs font-semibold text-cyan-400">
              ALVIORA TECHNOLOGIES
            </p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                dbConnected
                  ? "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30"
                  : "bg-cyan-500/15 text-cyan-200 ring-cyan-400/30"
              }`}
            >
              <Database className="h-3 w-3" />
              <span>{dbStatus}</span>
            </span>
          </div>
          <h2 className="mt-1.5 text-2xl font-bold">ALVIORA POS Dashboard</h2>
          <p className="mt-1 text-sm text-slate-300">
            Live multi-module POS workspace ready for cloud database sync.
          </p>
        </div>

        <Link
          href="/pos"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
        >
          <ShoppingCart className="h-4 w-4" />
          <span>Open POS</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase">
                  {card.title}
                </span>
                <Icon className="h-5 w-5 text-blue-600" />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
