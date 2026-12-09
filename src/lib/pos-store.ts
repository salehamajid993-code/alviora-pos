export type OrderType = "POS" | "Dine-in" | "Takeaway" | "Pickup" | "Delivery";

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
  orderType?: OrderType;
  tenantId?: string;
  tableNumber?: string;
  fulfillmentNote?: string;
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

export const FLOORS_STORAGE_KEY = "alviora_pos_restaurant_floors_v1";
export const TABLES_STORAGE_KEY = "alviora_pos_restaurant_tables_v1";
export const TABLE_BILLS_STORAGE_KEY = "alviora_pos_table_bills_v1";

export type TableStatus = "Available" | "Occupied" | "Reserved";

export interface RestaurantFloor {
  id: string;
  name: string;
  description?: string;
}

export interface TableBillLine {
  id: string;
  name: string;
  price: number;
  qty: number;
  discountType?: "percent" | "fixed";
  discountValue?: number;
}

export interface RestaurantTable {
  id: string;
  tableNumber: string;
  name: string;
  floorId: string;
  seats: number;
  status: TableStatus;
  reservedFor?: string;
  assignedOrderId?: string | null;
  mergedIntoTableId?: string | null;
  mergedTableIds?: string[];
  currentBillItems?: TableBillLine[];
  updatedAt: string;
}

export const KOT_STATIONS_STORAGE_KEY = "alviora_pos_kot_stations_v1";
export const KOTS_STORAGE_KEY = "alviora_pos_kitchen_tickets_v1";

export type KotStatus = "New" | "Preparing" | "Ready" | "Served" | "Cancelled";

export interface KitchenStation {
  id: string;
  name: string;
  code: string;
}

export interface KotLineItem {
  id: string;
  productId: string;
  name: string;
  qty: number;
  stationId: string;
  stationName: string;
  prepNotes?: string;
}

export interface KitchenOrderTicket {
  id: string;
  kotNumber: string;
  orderId: string;
  orderType: OrderType;
  tableNumber?: string;
  customerName?: string;
  isIncremental?: boolean;
  status: KotStatus;
  items: KotLineItem[];
  createdAt: string;
  updatedAt: string;
}
