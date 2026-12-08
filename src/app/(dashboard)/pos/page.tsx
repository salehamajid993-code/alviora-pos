"use client";

import React, { useEffect, useState } from "react";
import { Plus, Minus, Trash2, ShoppingBag, CheckCircle2 } from "lucide-react";
import {
  PRODUCTS_STORAGE_KEY,
  defaultProducts,
  type ProductItem,
} from "../products/page";
import { ORDERS_STORAGE_KEY, type OrderRecord } from "../orders/page";
import {
  CUSTOMERS_STORAGE_KEY,
  type CustomerRecord,
} from "../customers/page";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "../settings/page";

interface CartItem extends ProductItem {
  qty: number;
}

export default function PosBillingPage() {
  const [products, setProducts] = useState<ProductItem[]>(defaultProducts);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [settings, setSettings] = useState<BusinessSettingsData>(defaultSettings);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paidMessage, setPaidMessage] = useState(false);

  useEffect(() => {
    try {
      const savedProds = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (savedProds) {
        setProducts(JSON.parse(savedProds));
      } else {
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(defaultProducts));
      }

      const savedCusts = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
      if (savedCusts) {
        const parsedCusts: CustomerRecord[] = JSON.parse(savedCusts);
        setCustomers(parsedCusts);
        if (parsedCusts.length > 0) {
          setSelectedCustomerId(parsedCusts[0].id);
        }
      }

      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        setSettings({ ...defaultSettings, ...JSON.parse(savedSettings) });
      }
    } catch {
      setProducts(defaultProducts);
    }
  }, []);

  const addToCart = (product: ProductItem) => {
    setPaidMessage(false);
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const updateQty = (id: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const removeItem = (id: number) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const gst = Math.round(subtotal * (settings.gstRate / 100));
  const grandTotal = subtotal + gst;

  const handleCheckout = () => {
    if (cart.length === 0) return;

    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    const summary = cart.map((item) => `${item.name} ×${item.qty}`).join(", ");
    const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

    const newOrder: OrderRecord = {
      id: String(Date.now()).slice(-6),
      createdAt: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      customerName: selectedCustomer ? selectedCustomer.name : "Walk-in Guest",
      itemsCount: totalQty,
      subtotal,
      gst,
      total: grandTotal,
      itemsSummary: summary,
    };

    try {
      const existingRaw = localStorage.getItem(ORDERS_STORAGE_KEY);
      const existingOrders: OrderRecord[] = existingRaw
        ? JSON.parse(existingRaw)
        : [];
      localStorage.setItem(
        ORDERS_STORAGE_KEY,
        JSON.stringify([newOrder, ...existingOrders])
      );

      const updatedProducts = products.map((prod) => {
        const soldItem = cart.find((c) => c.id === prod.id);
        if (!soldItem) return prod;
        return {
          ...prod,
          stock: Math.max(0, prod.stock - soldItem.qty),
        };
      });
      setProducts(updatedProducts);
      localStorage.setItem(
        PRODUCTS_STORAGE_KEY,
        JSON.stringify(updatedProducts)
      );

      if (selectedCustomerId && customers.length > 0) {
        const updatedCusts = customers.map((c) =>
          c.id === selectedCustomerId
            ? {
                ...c,
                visits: c.visits + 1,
                totalSpent: c.totalSpent + grandTotal,
              }
            : c
        );
        setCustomers(updatedCusts);
        localStorage.setItem(
          CUSTOMERS_STORAGE_KEY,
          JSON.stringify(updatedCusts)
        );
      }
    } catch {
      // ignore storage errors
    }

    setCart([]);
    setPaidMessage(true);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">POS Terminal</h2>
              <p className="text-xs text-slate-500">
                Tap items to add them to the current bill ({settings.outletName})
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              {products.length} Items
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3">
            {products.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => addToCart(product)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-left transition hover:border-cyan-500 hover:bg-cyan-50/30"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-cyan-700">
                      {product.category}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {product.stock} left
                    </span>
                  </div>
                  <h3 className="mt-1 font-semibold text-slate-900">
                    {product.name}
                  </h3>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-base font-bold text-slate-900">
                    {settings.currency}
                    {product.price}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#060D1F] px-2.5 py-1 text-xs font-semibold text-white">
                    <Plus className="h-3.5 w-3.5 text-cyan-400" />
                    Add
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <ShoppingBag className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">Current Bill</h2>
        </div>

        {customers.length > 0 && (
          <div className="mt-4">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 uppercase">
              Customer
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-cyan-500 focus:outline-none"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.id})
                </option>
              ))}
            </select>
          </div>
        )}

        {paidMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Bill saved &amp; stock updated!</span>
          </div>
        )}

        <div className="mt-4 max-h-72 space-y-3 overflow-y-auto">
          {cart.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No items in bill yet. Click an item to start.
            </p>
          ) : (
            cart.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {settings.currency}
                    {item.price} × {item.qty}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, -1)}
                    className="rounded-lg border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-6 text-center text-xs font-bold">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, 1)}
                    className="rounded-lg border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="ml-1 rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between text-slate-500">
            <span>Subtotal</span>
            <span>
              {settings.currency}
              {subtotal}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>GST ({settings.gstRate}%)</span>
            <span>
              {settings.currency}
              {gst}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
            <span>Total</span>
            <span>
              {settings.currency}
              {grandTotal}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckout}
          disabled={cart.length === 0}
          className="mt-5 w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Complete Bill • {settings.currency}
          {grandTotal}
        </button>
      </div>
    </div>
  );
}
