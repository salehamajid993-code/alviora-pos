"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/components/auth/AuthProvider";
import { readLocal, writeLocal } from "@/lib/pos-store";
import { SETTINGS_STORAGE_KEY, defaultSettings } from "@/app/(dashboard)/settings/page";

export type BusinessType =
  | "Restaurant"
  | "Cafe"
  | "Retail Shop"
  | "Bakery"
  | "Salon"
  | "Other";

export type TenantRole = "owner" | "manager" | "cashier" | "staff";

export interface TenantWorkspace {
  id: string;
  owner_user_id: string | null;
  business_name: string;
  business_type: BusinessType;
  outlet_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  country: string;
  currency: string;
  gst_rate: number;
  receipt_footer: string;
  role: TenantRole;
}

export interface RegisterBusinessInput {
  businessName: string;
  businessType: BusinessType;
  outletName?: string;
  contactEmail?: string;
  contactPhone?: string;
  country: string;
  currency: string;
}

const ACTIVE_TENANT_KEY = "alviora_pos_active_tenant_v1";

interface TenantContextValue {
  tenants: TenantWorkspace[];
  activeTenant: TenantWorkspace | null;
  activeRole: TenantRole | null;
  loading: boolean;
  refreshTenants: () => Promise<void>;
  selectTenant: (tenantId: string) => void;
  registerBusiness: (input: RegisterBusinessInput) => Promise<{
    ok: boolean;
    error?: string;
    tenant?: TenantWorkspace;
  }>;
}

const TenantContext = createContext<TenantContextValue>({
  tenants: [],
  activeTenant: null,
  activeRole: null,
  loading: true,
  refreshTenants: async () => {},
  selectTenant: () => {},
  registerBusiness: async () => ({ ok: false, error: "Not initialized" }),
});

function syncSettingsFromTenant(tenant: TenantWorkspace) {
  try {
    const existing = readLocal(SETTINGS_STORAGE_KEY, defaultSettings);
    writeLocal(SETTINGS_STORAGE_KEY, {
      ...existing,
      businessName: tenant.business_name,
      outletName: tenant.outlet_name,
      currency: tenant.currency,
      gstRate: Number(tenant.gst_rate ?? existing.gstRate ?? 5),
      receiptFooter: tenant.receipt_footer || existing.receiptFooter,
    });
  } catch {
    // ignore storage errors
  }
}

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [tenants, setTenants] = useState<TenantWorkspace[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshTenants = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !user) {
      setTenants([]);
      setActiveTenantId(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data: memberships, error: memError } = await supabase
        .from("tenant_members")
        .select("tenant_id, role")
        .eq("user_id", user.id);

      if (memError) throw memError;

      const rows = memberships || [];
      if (rows.length === 0) {
        setTenants([]);
        setActiveTenantId(null);
        setLoading(false);
        return;
      }

      const roleMap = new Map<string, TenantRole>();
      for (const r of rows) {
        roleMap.set(r.tenant_id, r.role as TenantRole);
      }

      const tenantIds = rows.map((r) => r.tenant_id);
      const { data: tenantRows, error: tenError } = await supabase
        .from("tenants")
        .select("*")
        .in("id", tenantIds)
        .order("created_at", { ascending: true });

      if (tenError) throw tenError;

      const combined: TenantWorkspace[] = (tenantRows || []).map((t) => ({
        id: t.id,
        owner_user_id: t.owner_user_id ?? null,
        business_name: t.business_name,
        business_type: (t.business_type || "Other") as BusinessType,
        outlet_name: t.outlet_name || "Main Outlet",
        contact_email: t.contact_email ?? null,
        contact_phone: t.contact_phone ?? null,
        country: t.country || "India",
        currency: t.currency || "₹",
        gst_rate: Number(t.gst_rate ?? 5),
        receipt_footer:
          t.receipt_footer || "Thank you for visiting! Powered by Alviora POS.",
        role: roleMap.get(t.id) || "staff",
      }));

      setTenants(combined);

      const savedId = readLocal<string | null>(ACTIVE_TENANT_KEY, null);
      const chosen =
        combined.find((c) => c.id === savedId) || combined[0] || null;

      setActiveTenantId(chosen ? chosen.id : null);
      if (chosen) {
        writeLocal(ACTIVE_TENANT_KEY, chosen.id);
        syncSettingsFromTenant(chosen);
      }
    } catch {
      setTenants([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    refreshTenants();
  }, [authLoading, refreshTenants]);

  const selectTenant = useCallback(
    (tenantId: string) => {
      const found = tenants.find((t) => t.id === tenantId);
      if (!found) return;
      setActiveTenantId(found.id);
      writeLocal(ACTIVE_TENANT_KEY, found.id);
      syncSettingsFromTenant(found);
    },
    [tenants]
  );

  const registerBusiness = useCallback(
    async (input: RegisterBusinessInput) => {
      if (!isSupabaseConfigured || !supabase || !user) {
        return { ok: false, error: "Please sign in before registering a business." };
      }

      const businessName = input.businessName.trim();
      if (!businessName) {
        return { ok: false, error: "Business name is required." };
      }

      try {
        const { data, error } = await supabase.rpc("create_business_workspace", {
          p_business_name: businessName,
          p_business_type: input.businessType,
          p_outlet_name: (input.outletName || "Main Outlet").trim() || "Main Outlet",
          p_contact_email: (input.contactEmail || user.email || "").trim() || null,
          p_contact_phone: (input.contactPhone || "").trim() || null,
          p_country: input.country.trim() || "India",
          p_currency: input.currency.trim() || "₹",
        });

        if (error) throw error;

        const createdTenant: TenantWorkspace = {
          id: data.id,
          owner_user_id: data.owner_user_id ?? user.id,
          business_name: data.business_name,
          business_type: (data.business_type || input.businessType) as BusinessType,
          outlet_name: data.outlet_name || "Main Outlet",
          contact_email: data.contact_email ?? null,
          contact_phone: data.contact_phone ?? null,
          country: data.country || input.country,
          currency: data.currency || input.currency,
          gst_rate: Number(data.gst_rate ?? 5),
          receipt_footer:
            data.receipt_footer ||
            "Thank you for visiting! Powered by Alviora POS.",
          role: "owner",
        };

        writeLocal(ACTIVE_TENANT_KEY, createdTenant.id);
        syncSettingsFromTenant(createdTenant);
        await refreshTenants();

        return { ok: true, tenant: createdTenant };
      } catch (err: unknown) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to register business workspace.",
        };
      }
    },
    [user, refreshTenants]
  );

  const activeTenant =
    tenants.find((t) => t.id === activeTenantId) || tenants[0] || null;
  const activeRole = activeTenant ? activeTenant.role : null;

  return (
    <TenantContext.Provider
      value={{
        tenants,
        activeTenant,
        activeRole,
        loading: authLoading || loading,
        refreshTenants,
        selectTenant,
        registerBusiness,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  return useContext(TenantContext);
}
