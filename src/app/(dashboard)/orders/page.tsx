"use client";

import React, { useEffect, useState } from "react";
import { ReceiptText, Trash2, Printer, X } from "lucide-react";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "../settings/page";

export interface OrderRecord {
  id: string;
  createdAt: string;
  customerName?: string;
  itemsCount: number;
  subtotal: number;
  gst: number;
  total: number;
  itemsSummary: string;
}

export const ORDERS_STORAGE_KEY = "alviora_pos_orders_v1";

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettingsData>(defaultSettings);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (saved) {
        setOrders(JSON.parse(saved));
      }

      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        setSettings({ ...defaultSettings, ...JSON.parse(savedSettings) });
      }
    } catch {
      setOrders([]);
    }
  }, []);

  const clearOrders = () => {
    setOrders([]);
    setSelectedOrder(null);
    try {
      localStorage.removeItem(ORDERS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <ReceiptText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Orders &amp; Bills</h2>
            <p className="text-xs text-slate-500">
              Completed bills:{" "}
              <strong className="text-slate-800">{orders.length}</strong> • Total
              Sales:{" "}
              <strong className="text-slate-800">
                {settings.currency}
                {totalRevenue}
              </strong>
            </p>
          </div>
        </div>

        {orders.length > 0 && (
          <button
            type="button"
            onClick={clearOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Bill ID</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Time</th>
                <th className="px-5 py-3">Items</th>
                <th className="px-5 py-3">GST ({settings.gstRate}%)</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-slate-400"
                  >
                    No completed bills yet. Go to POS Billing and complete a bill.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      #{order.id}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {order.customerName || "Walk-in Guest"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{order.createdAt}</td>
                    <td className="px-5 py-3.5 text-slate-700">
                      <span className="font-medium">{order.itemsCount} items</span> —{" "}
                      <span className="text-xs text-slate-500">
                        {order.itemsSummary}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {settings.currency}
                      {order.gst}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-900">
                      {settings.currency}
                      {order.total}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold tracking-wider text-cyan-600 uppercase">
                  {settings.businessName}
                </p>
                <h3 className="text-lg font-bold text-slate-900">
                  Bill #{selectedOrder.id}
                </h3>
                <p className="text-xs text-slate-500">
                  {settings.outletName} • {selectedOrder.createdAt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close receipt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Customer</span>
                <span className="font-semibold text-slate-900">
                  {selectedOrder.customerName || "Walk-in Guest"}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                {selectedOrder.itemsSummary}
              </div>
              <div className="flex justify-between pt-2 text-slate-500">
                <span>Subtotal</span>
                <span>
                  {settings.currency}
                  {selectedOrder.subtotal}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>GST ({settings.gstRate}%)</span>
                <span>
                  {settings.currency}
                  {selectedOrder.gst}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Grand Total</span>
                <span>
                  {settings.currency}
                  {selectedOrder.total}
                </span>
              </div>
            </div>

            <p className="mt-4 text-center text-[11px] text-slate-400">
              {settings.receiptFooter}
            </p>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#060D1F] py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-4 w-4 text-cyan-400" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
