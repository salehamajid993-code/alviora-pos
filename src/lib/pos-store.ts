export const STOCK_MOVEMENTS_STORAGE_KEY = "alviora_pos_stock_movements_v1";

export type StockMovementType = "SALE" | "REFUND" | "CANCEL" | "ADJUSTMENT";

export interface OrderItemSnapshot {
  id: string;
  name: string;
  qty: number;
  price: number;
  discountAmount?: number;
  lineTotal: number;
}

export interface StockMovementRecord {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  delta: number;
  resultingStock: number;
  orderId?: string;
  reason: string;
  createdAt: string;
}

export const PRODUCTS_STORAGE_KEY = "alviora_pos_products_v1";
export const CATEGORIES_STORAGE_KEY = "alviora_pos_categories_v1";
export const ORDERS_STORAGE_KEY = "alviora_pos_orders_v1";

export interface ProductItem {
  id: string;
  name: string;
  category?: string;
  price: number;
  stock?: number;
}

export interface CategoryItem {
  id?: string;
  name: string;
}

export interface OrderRecord {
  idempotencyKey?: string;
  items?: OrderItemSnapshot[];
  paymentSummary?: string;
  id: string;
  customer: string;
  itemsCount: number;
  total: number;
  status: string;
  date: string;
}

import { supabase, isSupabaseConfigured } from "./supabase";

export function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export async function pingSupabase(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: "Supabase keys not set in .env.local (using localStorage)",
    };
  }

  try {
    const { error } = await supabase.from("products").select("id").limit(1);
    if (error) {
      return {
        ok: false,
        message: `Supabase reachable, run schema.sql (${error.message})`,
      };
    }
    return {
      ok: true,
      message: "Connected to Supabase PostgreSQL",
    };
  } catch {
    return {
      ok: false,
      message: "Could not reach Supabase endpoint",
    };
  }
}
