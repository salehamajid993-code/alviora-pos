import { supabase, isSupabaseConfigured } from "./supabase";
import { readLocal, writeLocal } from "./pos-store";
import {
  PRODUCTS_STORAGE_KEY,
  defaultProducts,
  type ProductItem,
} from "@/app/(dashboard)/products/page";
import {
  ORDERS_STORAGE_KEY,
  type OrderRecord,
} from "@/app/(dashboard)/orders/page";
import {
  CUSTOMERS_STORAGE_KEY,
  type CustomerRecord,
} from "@/app/(dashboard)/customers/page";
import {
  STAFF_STORAGE_KEY,
  type StaffMember,
} from "@/app/(dashboard)/staff/page";

const CATEGORIES_STORAGE_KEY = "alviora_pos_categories_v1";

function formatError(err: unknown): string {
  if (!err) return "Unknown sync error";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object") {
    const e = err as { message?: string; details?: string; hint?: string; code?: string };
    return [e.code, e.message, e.details, e.hint].filter(Boolean).join(" — ") || JSON.stringify(err);
  }
  return String(err);
}

export async function pushLocalToSupabase(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: "Add NEXT_PUBLIC_SUPABASE_URL and ANON_KEY in .env.local first.",
    };
  }

  try {
    const products = readLocal<ProductItem[]>(
      PRODUCTS_STORAGE_KEY,
      defaultProducts
    );
    const categories = readLocal<string[]>(CATEGORIES_STORAGE_KEY, [
      "Beverages",
      "Snacks",
      "Mains",
      "Desserts",
    ]);
    const customers = readLocal<CustomerRecord[]>(CUSTOMERS_STORAGE_KEY, []);
    const orders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
    const staff = readLocal<StaffMember[]>(STAFF_STORAGE_KEY, []);

    if (categories.length > 0) {
      const { error } = await supabase
        .from("categories")
        .insert(categories.map((name) => ({ name })));
      if (error) throw new Error(`categories: ${formatError(error)}`);
    }

    if (products.length > 0) {
      const { error } = await supabase.from("products").insert(
        products.map((p) => ({
          name: p.name,
          category: p.category,
          price: Number(p.price) || 0,
          stock: Number(p.stock) || 0,
        }))
      );
      if (error) throw new Error(`products: ${formatError(error)}`);
    }

    if (customers.length > 0) {
      const { error } = await supabase.from("customers").insert(
        customers.map((c) => ({
          name: c.name,
          phone: c.phone && c.phone !== "—" ? c.phone : null,
          visits: Number(c.visits) || 0,
          total_spent: Number(c.totalSpent) || 0,
        }))
      );
      if (error) throw new Error(`customers: ${formatError(error)}`);
    }

    if (orders.length > 0) {
      const { error } = await supabase.from("orders").insert(
        orders.map((o) => ({
          bill_number: String(o.id),
          customer_name: o.customerName || "Walk-in Guest",
          items_count: Number(o.itemsCount) || 0,
          items_summary: o.itemsSummary || "",
          subtotal: Number(o.subtotal) || 0,
          gst: Number(o.gst) || 0,
          total: Number(o.total) || 0,
        }))
      );
      if (error) throw new Error(`orders: ${formatError(error)}`);
    }

    if (staff.length > 0) {
      const { error } = await supabase.from("staff").insert(
        staff.map((s) => ({
          name: s.name,
          role: s.role,
          shift: s.shift,
          status: s.status,
        }))
      );
      if (error) throw new Error(`staff: ${formatError(error)}`);
    }

    return {
      ok: true,
      message: "Local data pushed to Supabase successfully!",
    };
  } catch (err) {
    return {
      ok: false,
      message: `Supabase push error: ${formatError(err)}`,
    };
  }
}

export async function pullSupabaseToLocal(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: "Add NEXT_PUBLIC_SUPABASE_URL and ANON_KEY in .env.local first.",
    };
  }

  try {
    const [prodRes, custRes, ordRes, staffRes, catRes] = await Promise.all([
      supabase.from("products").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("*").order("created_at", { ascending: false }),
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("staff").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("created_at", { ascending: true }),
    ]);

    if (prodRes.error) throw new Error(`products: ${formatError(prodRes.error)}`);
    if (custRes.error) throw new Error(`customers: ${formatError(custRes.error)}`);
    if (ordRes.error) throw new Error(`orders: ${formatError(ordRes.error)}`);
    if (staffRes.error) throw new Error(`staff: ${formatError(staffRes.error)}`);
    if (catRes.error) throw new Error(`categories: ${formatError(catRes.error)}`);

    if (prodRes.data && prodRes.data.length > 0) {
      const mappedProducts: ProductItem[] = prodRes.data.map((row, idx) => ({
        id: Number(idx + 1),
        name: row.name,
        category: row.category,
        price: Number(row.price),
        stock: Number(row.stock),
      }));
      writeLocal(PRODUCTS_STORAGE_KEY, mappedProducts);
    }

    if (custRes.data && custRes.data.length > 0) {
      const mappedCustomers: CustomerRecord[] = custRes.data.map((row, idx) => ({
        id: `CUS-${101 + idx}`,
        name: row.name,
        phone: row.phone || "—",
        visits: Number(row.visits || 0),
        totalSpent: Number(row.total_spent || 0),
      }));
      writeLocal(CUSTOMERS_STORAGE_KEY, mappedCustomers);
    }

    if (ordRes.data && ordRes.data.length > 0) {
      const mappedOrders: OrderRecord[] = ordRes.data.map((row) => ({
        id: row.bill_number,
        createdAt: new Date(row.created_at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        customerName: row.customer_name || "Walk-in Guest",
        itemsCount: Number(row.items_count || 0),
        subtotal: Number(row.subtotal || 0),
        gst: Number(row.gst || 0),
        total: Number(row.total || 0),
        itemsSummary: row.items_summary || "",
      }));
      writeLocal(ORDERS_STORAGE_KEY, mappedOrders);
    }

    if (staffRes.data && staffRes.data.length > 0) {
      const mappedStaff: StaffMember[] = staffRes.data.map((row, idx) => ({
        id: `STF-${String(idx + 1).padStart(2, "0")}`,
        name: row.name,
        role: row.role,
        shift: row.shift,
        status: row.status === "Off Duty" ? "Off Duty" : "Active",
      }));
      writeLocal(STAFF_STORAGE_KEY, mappedStaff);
    }

    if (catRes.data && catRes.data.length > 0) {
      writeLocal(
        CATEGORIES_STORAGE_KEY,
        catRes.data.map((c) => c.name)
      );
    }

    return {
      ok: true,
      message: "Pulled latest records from Supabase into local workspace!",
    };
  } catch (err) {
    return {
      ok: false,
      message: `Supabase pull error: ${formatError(err)}`,
    };
  }
}

export async function syncPushTenantData(tenantId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!tenantId) {
    return { ok: false, message: "No active business workspace selected." };
  }
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: "Supabase not configured (saved in localStorage).",
    };
  }

  try {
    const categories = readLocal<string[]>(CATEGORIES_STORAGE_KEY, []);
    const products = readLocal<
      Array<{ name: string; category: string; price: number; stock: number }>
    >(PRODUCTS_STORAGE_KEY, []);
    const customers = readLocal<
      Array<{ name: string; phone?: string; visits?: number; totalSpent?: number }>
    >(CUSTOMERS_STORAGE_KEY, []);
    const orders = readLocal<
      Array<{
        id: string;
        customerName?: string;
        subtotal?: number;
        gst?: number;
        total?: number;
        itemsSummary?: string;
      }>
    >(ORDERS_STORAGE_KEY, []);

    if (categories.length > 0) {
      const { error } = await supabase
        .from("categories")
        .upsert(
          categories.map((name) => ({ tenant_id: tenantId, name })),
          { onConflict: "tenant_id,name" }
        );
      if (error) throw new Error(`categories: ${error.message}`);
    }

    if (products.length > 0) {
      const { error } = await supabase.from("products").insert(
        products.map((p) => ({
          tenant_id: tenantId,
          name: p.name,
          category: p.category,
          price: Number(p.price) || 0,
          stock: Number(p.stock) || 0,
        }))
      );
      if (error) throw new Error(`products: ${error.message}`);
    }

    if (customers.length > 0) {
      const { error } = await supabase.from("customers").insert(
        customers.map((c) => ({
          tenant_id: tenantId,
          name: c.name,
          phone: c.phone && c.phone !== "-" ? c.phone : null,
          visits: Number(c.visits) || 0,
          total_spent: Number(c.totalSpent) || 0,
        }))
      );
      if (error) throw new Error(`customers: ${error.message}`);
    }

    if (orders.length > 0) {
      const { error } = await supabase.from("orders").insert(
        orders.map((o) => ({
          tenant_id: tenantId,
          bill_number: String(o.id),
          customer_name: o.customerName || "Walk-in Guest",
          subtotal: Number(o.subtotal) || 0,
          gst: Number(o.gst) || 0,
          total: Number(o.total) || 0,
          items_summary: o.itemsSummary || "",
        }))
      );
      if (error) throw new Error(`orders: ${error.message}`);
    }

    return { ok: true, message: "Synced local POS data to tenant cloud!" };
  } catch (err: unknown) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Tenant cloud push failed.",
    };
  }
}

export async function syncPullTenantData(tenantId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!tenantId) {
    return { ok: false, message: "No active business workspace selected." };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, message: "Supabase not configured." };
  }

  try {
    const [catRes, prodRes, custRes, ordRes] = await Promise.all([
      supabase.from("categories").select("name").eq("tenant_id", tenantId),
      supabase.from("products").select("*").eq("tenant_id", tenantId),
      supabase.from("customers").select("*").eq("tenant_id", tenantId),
      supabase.from("orders").select("*").eq("tenant_id", tenantId),
    ]);

    if (catRes.error) throw catRes.error;
    if (prodRes.error) throw prodRes.error;
    if (custRes.error) throw custRes.error;
    if (ordRes.error) throw ordRes.error;

    if (catRes.data && catRes.data.length > 0) {
      writeLocal(
        CATEGORIES_STORAGE_KEY,
        catRes.data.map((c: { name: string }) => c.name)
      );
    }

    if (prodRes.data && prodRes.data.length > 0) {
      writeLocal(
        PRODUCTS_STORAGE_KEY,
        prodRes.data.map(
          (p: {
            id: string;
            name: string;
            category: string;
            price: number;
            stock: number;
          }) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            price: Number(p.price) || 0,
            stock: Number(p.stock) || 0,
          })
        )
      );
    }

    if (custRes.data && custRes.data.length > 0) {
      writeLocal(
        CUSTOMERS_STORAGE_KEY,
        custRes.data.map(
          (c: {
            id: string;
            name: string;
            phone: string | null;
            visits: number;
            total_spent: number;
          }) => ({
            id: c.id,
            name: c.name,
            phone: c.phone || "-",
            visits: Number(c.visits) || 0,
            totalSpent: Number(c.total_spent) || 0,
          })
        )
      );
    }

    if (ordRes.data && ordRes.data.length > 0) {
      writeLocal(
        ORDERS_STORAGE_KEY,
        ordRes.data.map(
          (o: {
            id: string;
            bill_number: string;
            customer_name: string;
            subtotal: number;
            gst: number;
            total: number;
            items_summary: string;
          }) => ({
            id: o.bill_number || o.id,
            customerName: o.customer_name || "Walk-in Guest",
            subtotal: Number(o.subtotal) || 0,
            gst: Number(o.gst) || 0,
            total: Number(o.total) || 0,
            itemsSummary: o.items_summary || "",
          })
        )
      );
    }

    return { ok: true, message: "Pulled tenant records into local POS store!" };
  } catch (err: unknown) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Tenant cloud pull failed.",
    };
  }
}
