"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, IndianRupee, ReceiptText, Percent } from "lucide-react";
import { ORDERS_STORAGE_KEY, type OrderRecord } from "../orders/page";
import {
  PRODUCTS_STORAGE_KEY,
  defaultProducts,
  type ProductItem,
} from "../products/page";

export default function SalesReportsPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductItem[]>(defaultProducts);

  useEffect(() => {
    try {
      const savedOrders = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (savedOrders) {
        setOrders(JSON.parse(savedOrders));
      }

      const savedProducts = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (savedProducts) {
        setProducts(JSON.parse(savedProducts));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const grossSales = orders.reduce((sum, o) => sum + o.total, 0);
  const totalGst = orders.reduce((sum, o) => sum + o.gst, 0);
  const avgOrderValue =
    orders.length > 0 ? Math.round(grossSales / orders.length) : 0;

  const categories = Array.from(new Set(products.map((p) => p.category)));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Gross Sales
            </span>
            <IndianRupee className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            ₹{grossSales.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Total Bills
            </span>
            <ReceiptText className="h-5 w-5 text-cyan-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {orders.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Avg. Bill Value
            </span>
            <BarChart3 className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            ₹{avgOrderValue.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              GST Collected (5%)
            </span>
            <Percent className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            ₹{totalGst.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-bold text-slate-900">
          Catalog Mix by Category
        </h3>
        <div className="mt-4 space-y-3">
          {categories.map((cat) => {
            const count = products.filter((p) => p.category === cat).length;
            const pct =
              products.length > 0 ? Math.round((count / products.length) * 100) : 0;

            return (
              <div key={cat} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>{cat}</span>
                  <span>
                    {count} items ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
