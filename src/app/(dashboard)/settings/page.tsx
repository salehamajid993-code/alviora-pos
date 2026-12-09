"use client";

import React, { useEffect, useState } from "react";
import {
  Save,
  CloudUpload,
  CloudDownload,
  CheckCircle2,
  AlertCircle,
  Lock,
  Building2,
} from "lucide-react";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform, getRoleLabel } from "@/lib/rbac";
import {
  syncPushTenantData,
  syncPullTenantData,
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
  const { activeTenant, activeRole } = useTenant();
  const canManageSettings = canPerform(activeRole, "manage_business_settings");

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
      } else if (activeTenant) {
        setForm({
          businessName: activeTenant.business_name,
          outletName: activeTenant.outlet_name,
          gstRate: activeTenant.gst_rate ?? 5,
          currency: activeTenant.currency || "₹",
          receiptFooter:
            activeTenant.receipt_footer || defaultSettings.receiptFooter,
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [activeTenant]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSettings) return;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(form));
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    } catch {
      // ignore storage errors
    }
  };

  const handlePush = async () => {
    if (!canManageSettings || !activeTenant?.id) return;
    setSyncing(true);
    setSyncResult(null);
    const res = await syncPushTenantData(activeTenant.id);
    setSyncResult(res);
    setSyncing(false);
  };

  const handlePull = async () => {
    if (!canManageSettings || !activeTenant?.id) return;
    setSyncing(true);
    setSyncResult(null);
    const res = await syncPullTenantData(activeTenant.id);
    setSyncResult(res);
    setSyncing(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {!canManageSettings && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Read-Only Access ({getRoleLabel(activeRole)})
            </p>
            <p className="mt-0.5 text-amber-800">
              Only the workspace Owner can modify business settings, tax rates,
              or cloud database sync.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#060D1F] text-cyan-400">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Business & Receipt Settings
              </h3>
              <p className="text-xs text-slate-500">
                Workspace: {activeTenant?.business_name || form.businessName}
              </p>
            </div>
          </div>

          {savedBanner && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved!
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Business Name
            </label>
            <input
              type="text"
              disabled={!canManageSettings}
              value={form.businessName}
              onChange={(e) =>
                setForm({ ...form, businessName: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Outlet Name
            </label>
            <input
              type="text"
              disabled={!canManageSettings}
              value={form.outletName}
              onChange={(e) => setForm({ ...form, outletName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              GST / Tax Rate (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="50"
              disabled={!canManageSettings}
              value={form.gstRate}
              onChange={(e) =>
                setForm({ ...form, gstRate: Number(e.target.value) || 0 })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Currency Symbol
            </label>
            <input
              type="text"
              disabled={!canManageSettings}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Receipt Footer Message
          </label>
          <input
            type="text"
            disabled={!canManageSettings}
            value={form.receiptFooter}
            onChange={(e) =>
              setForm({ ...form, receiptFooter: e.target.value })
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={!canManageSettings}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">
          Tenant Cloud Database Sync
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Push or pull categories, products, customers, and orders scoped to{" "}
          <span className="font-semibold text-slate-700">
            {activeTenant?.business_name || "your workspace"}
          </span>
          .
        </p>

        {syncResult && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              syncResult.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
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
            disabled={syncing || !canManageSettings || !activeTenant}
            onClick={handlePush}
            className="inline-flex items-center gap-2 rounded-xl bg-[#060D1F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CloudUpload className="h-4 w-4 text-cyan-400" />
            <span>{syncing ? "Syncing..." : "Push Local to Supabase"}</span>
          </button>

          <button
            type="button"
            disabled={syncing || !canManageSettings || !activeTenant}
            onClick={handlePull}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CloudDownload className="h-4 w-4 text-blue-600" />
            <span>{syncing ? "Syncing..." : "Pull from Supabase"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
