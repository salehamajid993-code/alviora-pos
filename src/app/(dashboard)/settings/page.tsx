"use client";

import React, { useEffect, useState } from "react";
import {
  Settings,
  Save,
  CheckCircle2,
  CloudUpload,
  CloudDownload,
  AlertCircle,
} from "lucide-react";
import {
  pushLocalToSupabase,
  pullSupabaseToLocal,
} from "@/lib/supabase-sync";

export interface BusinessSettingsData {
  businessName: string;
  outletName: string;
  gstRate: number;
  currency: string;
  receiptFooter: string;
}

export const SETTINGS_STORAGE_KEY = "alviora_pos_settings_v1";

export const defaultSettings: BusinessSettingsData = {
  businessName: "Alviora Technologies",
  outletName: "Main Outlet",
  gstRate: 5,
  currency: "₹",
  receiptFooter: "Thank you for visiting! Powered by Alviora POS.",
};

export default function BusinessSettingsPage() {
  const [form, setForm] = useState<BusinessSettingsData>(defaultSettings);
  const [savedBanner, setSavedBanner] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) {
        setForm({ ...defaultSettings, ...JSON.parse(saved) });
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(form));
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    } catch {
      // ignore storage errors
    }
  };

  const handlePush = async () => {
    setSyncing(true);
    setSyncResult(null);
    const res = await pushLocalToSupabase();
    setSyncResult(res);
    setSyncing(false);
  };

  const handlePull = async () => {
    setSyncing(true);
    setSyncResult(null);
    const res = await pullSupabaseToLocal();
    setSyncResult(res);
    setSyncing(false);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Business Settings
            </h2>
            <p className="text-xs text-slate-500">
              Configure outlet identity, default GST, and bill footer
            </p>
          </div>
        </div>

        {savedBanner && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Settings saved to local storage!</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Brand / Business Name
              </label>
              <input
                type="text"
                value={form.businessName}
                onChange={(e) =>
                  setForm({ ...form, businessName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Active Outlet Name
              </label>
              <input
                type="text"
                value={form.outletName}
                onChange={(e) =>
                  setForm({ ...form, outletName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Default GST Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={28}
                value={form.gstRate}
                onChange={(e) =>
                  setForm({ ...form, gstRate: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Currency Symbol
              </label>
              <input
                type="text"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Receipt Footer Note
            </label>
            <input
              type="text"
              value={form.receiptFooter}
              onChange={(e) =>
                setForm({ ...form, receiptFooter: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
          >
            <Save className="h-4 w-4" />
            <span>Save Settings</span>
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-bold text-slate-900">
          Supabase Cloud Database Sync
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Run <code className="rounded bg-slate-100 px-1.5 py-0.5">supabase/schema.sql</code> in
          Supabase SQL Editor and set keys in <code className="rounded bg-slate-100 px-1.5 py-0.5">.env.local</code>{" "}
          to sync data.
        </p>

        {syncResult && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl p-3 text-xs font-semibold ring-1 ${
              syncResult.ok
                ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                : "bg-amber-50 text-amber-800 ring-amber-600/20"
            }`}
          >
            {syncResult.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{syncResult.message}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={syncing}
            onClick={handlePush}
            className="inline-flex items-center gap-2 rounded-xl bg-[#060D1F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <CloudUpload className="h-4 w-4 text-cyan-400" />
            <span>{syncing ? "Syncing..." : "Push Local to Supabase"}</span>
          </button>

          <button
            type="button"
            disabled={syncing}
            onClick={handlePull}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <CloudDownload className="h-4 w-4 text-blue-600" />
            <span>{syncing ? "Syncing..." : "Pull from Supabase"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
