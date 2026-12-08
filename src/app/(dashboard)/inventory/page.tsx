"use client";

import React, { useEffect, useState } from "react";
import { Boxes, AlertTriangle, PlusCircle } from "lucide-react";
import {
  PRODUCTS_STORAGE_KEY,
  defaultProducts,
  type ProductItem,
} from "../products/page";

export default function InventoryPage() {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (saved) {
        setProducts(JSON.parse(saved));
      } else {
        setProducts(defaultProducts);
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(defaultProducts));
      }
    } catch {
      setProducts(defaultProducts);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch {
      // ignore storage errors
    }
  }, [products, loaded]);

  const restockItem = (id: number, amount: number) => {
    setProducts((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, stock: item.stock + amount } : item
      )
    );
  };

  const lowStockCount = products.filter((p) => p.stock <= 20).length;
  const totalUnits = products.reduce((sum, p) => sum + p.stock, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Total Stock Units
            </span>
            <Boxes className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">{totalUnits}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Tracked SKUs
            </span>
            <Boxes className="h-5 w-5 text-cyan-600" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {products.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Low Stock (≤ 20)
            </span>
            <AlertTriangle className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {lowStockCount}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">Stock Levels</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Current Stock</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Quick Restock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((item) => {
                const isLow = item.stock <= 20;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {item.name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {item.category}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-900">
                      {item.stock} units
                    </td>
                    <td className="px-5 py-3.5">
                      {isLow ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20">
                          Low Stock
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                          Healthy
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => restockItem(item.id, 10)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#060D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-cyan-400" />
                        <span>+10</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
