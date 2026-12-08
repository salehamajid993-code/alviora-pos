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
