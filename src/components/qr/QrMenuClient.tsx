"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  QrCode,
  ShoppingBag,
  Plus,
  Minus,
  CheckCircle2,
  UtensilsCrossed,
  Copy,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import {
  KOTS_STORAGE_KEY,
  ORDERS_STORAGE_KEY,
  PRODUCTS_STORAGE_KEY,
  CATEGORIES_STORAGE_KEY,
  TABLES_STORAGE_KEY,
  readLocal,
  writeLocal,
  type KitchenOrderTicket,
  type OrderRecord,
  type RestaurantTable,
} from "@/lib/pos-store";
import { formatMoney } from "@/lib/pos-billing";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "@/app/(dashboard)/settings/page";

interface MenuCategoryItem {
  id: string;
  name: string;
}

interface MenuProductItem {
  id: string;
  name: string;
  category?: string;
  price: number;
  stock?: number;
  description?: string;
  imageUrl?: string;
}

interface QrCartLine {
  productId: string;
  name: string;
  price: number;
  qty: number;
  maxStock: number;
  prepNotes?: string;
}

const FALLBACK_MENU: MenuProductItem[] = [
  {
    id: "MENU-101",
    name: "Signature Cold Coffee",
    category: "Beverages",
    price: 160,
    stock: 25,
    description: "Chilled double-shot espresso blended with creamy milk and cocoa.",
    imageUrl: "",
  },
  {
    id: "MENU-102",
    name: "Butter Croissant",
    category: "Bakery",
    price: 120,
    stock: 15,
    description: "Flaky, golden-baked French pastry served warm.",
    imageUrl: "",
  },
  {
    id: "MENU-103",
    name: "Paneer Tikka Panini",
    category: "Mains",
    price: 220,
    stock: 12,
    description: "Char-grilled spiced paneer, bell peppers, and mint mayo on toasted ciabatta.",
    imageUrl: "",
  },
];

export default function QrMenuClient({
  routeTenantId,
}: {
  routeTenantId?: string;
}) {
  const [queryTenantId, setQueryTenantId] = useState<string>(routeTenantId || "default-cafe");
  const [queryTableCode, setQueryTableCode] = useState<string>("");
  const [originUrl, setOriginUrl] = useState<string>("");

  const [brandingName, setBrandingName] = useState<string>("Alviora Cafe & Kitchen");
  const [outletLabel, setOutletLabel] = useState<string>("Main Dining");
  const [currency, setCurrency] = useState<string>("₹");
  const [gstRate, setGstRate] = useState<number>(5);

  const [categories, setCategories] = useState<MenuCategoryItem[]>([]);
  const [products, setProducts] = useState<MenuProductItem[]>(FALLBACK_MENU);
  const [tables, setTables] = useState<RestaurantTable[]>([]);

  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [orderChannel, setOrderChannel] = useState<"Dine-in" | "Takeaway">("Dine-in");
  const [tableInput, setTableInput] = useState<string>("");
  const [guestName, setGuestName] = useState<string>("");
  const [cart, setCart] = useState<QrCartLine[]>([]);
  const [tableError, setTableError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
      const sp = new URLSearchParams(window.location.search);
      const tParam = routeTenantId || sp.get("tenant") || "default-cafe";
      const tblParam = sp.get("table") || "";
      setQueryTenantId(tParam);
      setQueryTableCode(tblParam);
      if (tblParam) {
        setTableInput(tblParam.toUpperCase());
        setOrderChannel("Dine-in");
      }
    }

    try {
      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsed: BusinessSettingsData = {
          ...defaultSettings,
          ...JSON.parse(savedSettings),
        };
        setBrandingName(parsed.businessName || "Alviora Cafe & Kitchen");
        setOutletLabel(parsed.outletName || "Main Dining");
        setCurrency(parsed.currency || "₹");
        setGstRate(Number(parsed.gstRate ?? 5));
      }
    } catch {
      // ignore storage parse error
    }

    const savedCats = readLocal<MenuCategoryItem[]>(CATEGORIES_STORAGE_KEY, []);
    setCategories(savedCats);

    const savedProds = readLocal<MenuProductItem[]>(PRODUCTS_STORAGE_KEY, []);
    if (Array.isArray(savedProds) && savedProds.length > 0) {
      setProducts(savedProds);
    }

    const savedTables = readLocal<RestaurantTable[]>(TABLES_STORAGE_KEY, []);
    setTables(savedTables.filter((t) => !t.mergedIntoTableId));
  }, [routeTenantId]);

  const effectiveTenantSlug = queryTenantId || "default-cafe";
  const shareableQrUrl = useMemo(() => {
    const base = originUrl || "https://alviora-pos.onrender.com";
    const tblSuffix = tableInput.trim()
      ? `?table=${encodeURIComponent(tableInput.trim().toUpperCase())}`
      : "";
    return `${base}/qr-menu/${encodeURIComponent(effectiveTenantSlug)}${tblSuffix}`;
  }, [originUrl, effectiveTenantSlug, tableInput]);

  const categoryTabs = useMemo(() => {
    const fromSaved = categories.map((c) => c.name).filter(Boolean);
    const fromProducts = products
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c));
    return ["ALL", ...Array.from(new Set([...fromSaved, ...fromProducts]))];
  }, [categories, products]);

  const visibleProducts = useMemo(() => {
    return products.filter(
      (p) => selectedCategory === "ALL" || (p.category || "General") === selectedCategory
    );
  }, [products, selectedCategory]);

  const isAvailable = (item: MenuProductItem) =>
    typeof item.stock === "number" ? item.stock > 0 : true;

  const addToCart = (item: MenuProductItem) => {
    if (!isAvailable(item)) return;
    const maxStock = typeof item.stock === "number" ? item.stock : 99;
    setSubmittedRef(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === item.id);
      if (existing) {
        const nextQty = Math.min(maxStock, existing.qty + 1);
        return prev.map((c) =>
          c.productId === item.id ? { ...c, qty: nextQty } : c
        );
      }
      return [
        ...prev,
        {
          productId: item.id,
          name: item.name,
          price: Number(item.price) || 0,
          qty: 1,
          maxStock,
          prepNotes: "",
        },
      ];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId
            ? { ...c, qty: Math.min(c.maxStock, c.qty + delta) }
            : c
        )
        .filter((c) => c.qty > 0)
    );
  };

  const updateNote = (productId: string, prepNotes: string) => {
    setCart((prev) =>
      prev.map((c) => (c.productId === productId ? { ...c, prepNotes } : c))
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.price * line.qty, 0),
    [cart]
  );
  const taxAmount = useMemo(
    () => Number(((subtotal * gstRate) / 100).toFixed(2)),
    [subtotal, gstRate]
  );
  const grandTotal = useMemo(
    () => Number((subtotal + taxAmount).toFixed(2)),
    [subtotal, taxAmount]
  );

  const validateDineInTable = (rawCode: string): RestaurantTable | null => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return null;
    if (tables.length === 0) {
      return /^[a-z0-9\-_]{1,16}$/i.test(clean)
        ? ({
            id: "TBL-FALLBACK",
            tableNumber: clean.toUpperCase(),
            name: "Table",
            floorId: "FLR-1",
            seats: 4,
            status: "Available",
            updatedAt: new Date().toISOString(),
          } as RestaurantTable)
        : null;
    }
    return (
      tables.find(
        (t) =>
          t.tableNumber.trim().toLowerCase() === clean ||
          t.id.trim().toLowerCase() === clean
      ) || null
    );
  };

  const handleSubmitQrOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setTableError(null);
    if (cart.length === 0) return;

    let validatedTable: RestaurantTable | null = null;
    if (orderChannel === "Dine-in") {
      validatedTable = validateDineInTable(tableInput);
      if (!validatedTable) {
        setTableError(
          "Please enter a valid scanned/assigned table number (e.g. T-01, T-02)."
        );
        return;
      }
    }

    const orderId = `QR-${Date.now().toString().slice(-6)}`;
    const now = new Date().toISOString();
    const customerLabel =
      guestName.trim() ||
      (orderChannel === "Dine-in"
        ? `Table ${validatedTable?.tableNumber}`
        : "QR Takeaway Guest");

    const newOrder: OrderRecord = {
      id: orderId,
      orderType: orderChannel,
      tenantId: effectiveTenantSlug,
      tableNumber: orderChannel === "Dine-in" ? validatedTable?.tableNumber : undefined,
      fulfillmentNote:
        orderChannel === "Takeaway"
          ? "Submitted via Public QR Menu"
          : `QR Dine-in • Table ${validatedTable?.tableNumber}`,
      customer: customerLabel,
      items: cart.map((c) => {
        const catalogMatch = products.find((m) => m.id === c.productId || m.name === c.name);
        const safePrice = catalogMatch && Number.isFinite(Number(catalogMatch.price)) && Number(catalogMatch.price) >= 0
          ? Number(catalogMatch.price)
          : Math.max(0, Number(c.price) || 0);
        const safeQty = Math.max(1, Math.min(99, Math.floor(Number(c.qty) || 1)));
        return {
          id: catalogMatch ? catalogMatch.id : c.productId,
          name: catalogMatch ? catalogMatch.name : c.name,
          price: safePrice,
          qty: safeQty,
          lineTotal: Number((safePrice * safeQty).toFixed(2)),
        };
      }),
      itemsCount: cart.reduce((sum, c) => sum + c.qty, 0),
      total: grandTotal,
      status: "Pending",
      date: now,
    };

    const existingOrders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
    writeLocal(ORDERS_STORAGE_KEY, [newOrder, ...existingOrders]);

    const existingKots = readLocal<KitchenOrderTicket[]>(KOTS_STORAGE_KEY, []);
    const kotNumber = `KOT-${String(existingKots.length + 1).padStart(3, "0")}`;
    const newKot: KitchenOrderTicket = {
      id: `KOT-${Date.now().toString().slice(-6)}`,
      kotNumber,
      orderId,
      orderType: orderChannel,
      tableNumber: orderChannel === "Dine-in" ? validatedTable?.tableNumber : undefined,
      customerName: customerLabel,
      status: "New",
      items: cart.map((c, idx) => ({
        id: `QRK-${Date.now().toString().slice(-4)}-${idx}`,
        productId: c.productId,
        name: c.name,
        qty: c.qty,
        stationId: "STN-HOT",
        stationName: "Kitchen Queue",
        prepNotes: c.prepNotes?.trim() || undefined,
      })),
      createdAt: now,
      updatedAt: now,
    };
    writeLocal(KOTS_STORAGE_KEY, [newKot, ...existingKots]);

    if (orderChannel === "Dine-in" && validatedTable && tables.length > 0) {
      const updatedTables = tables.map((t) =>
        t.id === validatedTable?.id
          ? {
              ...t,
              status: "Occupied" as const,
              assignedOrderId: orderId,
              currentBillItems: [
                ...(t.currentBillItems || []),
                ...cart.map((c) => ({
                  id: c.productId,
                  name: c.name,
                  price: c.price,
                  qty: c.qty,
                })),
              ],
              updatedAt: now,
            }
          : t
      );
      setTables(updatedTables);
      writeLocal(TABLES_STORAGE_KEY, updatedTables);
    }

    setCart([]);
    setGuestName("");
    setSubmittedRef(`${orderId} (${kotNumber})`);
  };

  const handleCopyUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(shareableQrUrl).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#060D1F] text-cyan-400 shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-slate-950 sm:text-lg">
                  {brandingName}
                </h1>
                <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-[10px] font-bold text-cyan-800">
                  Digital QR Menu
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {outletLabel}
                {queryTableCode ? ` • Scanned Table: ${queryTableCode.toUpperCase()}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-[11px] text-slate-600 sm:inline-flex">
              <QrCode className="h-3.5 w-3.5 text-cyan-700" />
              /qr-menu/{effectiveTenantSlug}
            </span>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copiedLink ? "Link Copied" : "Copy QR URL"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {submittedRef && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                Order sent to kitchen & POS:{" "}
                <span className="font-mono font-extrabold">{submittedRef}</span>. Your order
                is now queued for preparation.
              </div>
            </div>
          )}

          <div className="flex gap-2 overflow-x-auto pb-1">
            {categoryTabs.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  selectedCategory === cat
                    ? "bg-[#060D1F] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {cat === "ALL" ? "All Dishes" : cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {visibleProducts.map((item) => {
              const available = isAvailable(item);
              const inCart = cart.find((c) => c.productId === item.id);

              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition ${
                    available ? "border-slate-200" : "border-slate-200/70 opacity-65"
                  }`}
                >
                  <div>
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="mb-3 h-32 w-full rounded-xl object-cover"
                      />
                    ) : (
                      <div className="mb-3 flex h-24 w-full items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-cyan-50 text-cyan-800">
                        <Sparkles className="h-5 w-5 opacity-60" />
                        <span className="ml-1.5 text-[11px] font-semibold">
                          {item.category || "Chef Special"}
                        </span>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-slate-900">
                          {item.name}
                        </h2>
                        <p className="text-[11px] font-medium text-slate-500">
                          {item.category || "Menu Item"}
                        </p>
                      </div>
                      <span className="text-sm font-black text-slate-950">
                        {formatMoney(Number(item.price) || 0, currency)}
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {item.description ||
                        "Freshly prepared to order with quality ingredients."}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    {available ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        Available
                      </span>
                    ) : (
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                        Sold Out
                      </span>
                    )}

                    {!available ? (
                      <span className="text-[11px] font-semibold text-slate-400">
                        Unavailable
                      </span>
                    ) : inCart ? (
                      <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, -1)}
                          className="rounded-lg bg-white p-1 text-slate-800 shadow-sm"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[18px] text-center text-xs font-extrabold">
                          {inCart.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          className="rounded-lg bg-white p-1 text-slate-800 shadow-sm"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(item)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#060D1F] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5">
          <form
            onSubmit={handleSubmitQrOrder}
            className="sticky top-20 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-cyan-600" />
                <h2 className="text-sm font-extrabold text-slate-900">Your Order</h2>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {cart.reduce((s, c) => s + c.qty, 0)} items
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(["Dine-in", "Takeaway"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setOrderChannel(mode);
                    setTableError(null);
                  }}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    orderChannel === mode
                      ? "bg-[#060D1F] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {orderChannel === "Dine-in" && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Table Number (Required for Dine-in)
                </label>
                <input
                  type="text"
                  value={tableInput}
                  onChange={(e) => {
                    setTableInput(e.target.value);
                    setTableError(null);
                  }}
                  placeholder="e.g. T-01 or T-02"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                />
                {tableError && (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{tableError}</span>
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Your Name (Optional)
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Guest name"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                Select available dishes from the menu to start your order.
              </div>
            ) : (
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {cart.map((line) => (
                  <div
                    key={line.productId}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {line.qty}× {line.name}
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {formatMoney(line.price * line.qty, currency)}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={line.prepNotes || ""}
                      onChange={(e) => updateNote(line.productId, e.target.value)}
                      placeholder="Cooking note (e.g. less spicy, no ice)"
                      className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Estimated Tax ({gstRate}%)</span>
                <span>{formatMoney(taxAmount, currency)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-black text-slate-950">
                <span>Total Payable</span>
                <span>{formatMoney(grandTotal, currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={cart.length === 0}
              className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-3 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-40"
            >
              Place QR Order • {formatMoney(grandTotal, currency)}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
