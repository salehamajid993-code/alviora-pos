"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Tag,
  Percent,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  CreditCard,
  Banknote,
  Smartphone,
  Wallet,
  Split,
  Printer,
  X,
} from "lucide-react";
import {
  PRODUCTS_STORAGE_KEY,
  CATEGORIES_STORAGE_KEY,
  ORDERS_STORAGE_KEY,
  TABLES_STORAGE_KEY,
  STOCK_MOVEMENTS_STORAGE_KEY,
  readLocal,
  writeLocal,
  type ProductItem,
  type CategoryItem,
  type OrderRecord,
  type OrderType,
  type RestaurantTable,
  type StockMovementRecord,
} from "@/lib/pos-store";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "@/app/(dashboard)/settings/page";
import {
  calculateBilling,
  formatMoney,
  type DiscountType,
  type TaxMode,
  type CalculatedLineItem,
} from "@/lib/pos-billing";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform } from "@/lib/rbac";

type PaymentMethodType = "Cash" | "UPI" | "Card" | "Other" | "Split";
type LegMethodType = "Cash" | "UPI" | "Card" | "Other";
type PaymentStatusType = "Confirmed" | "Pending";
type ReceiptWidthType = "58mm" | "80mm";

interface PosCartLine {
  id: string;
  name: string;
  price: number;
  qty: number;
  stock: number;
  discountType: DiscountType;
  discountValue: number;
}

interface PaymentEntry {
  id: string;
  method: LegMethodType;
  amount: number;
  status: PaymentStatusType;
  reference: string;
}

interface PrintableReceiptData {
  invoiceNo: string;
  createdAt: string;
  businessName: string;
  outletName: string;
  currency: string;
  receiptFooter: string;
  customerName: string;
  items: CalculatedLineItem[];
  grossSubtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  taxAmount: number;
  taxRate: number;
  taxMode: TaxMode;
  grandTotal: number;
  paymentMode: PaymentMethodType;
  payments: PaymentEntry[];
  paidConfirmedTotal: number;
  pendingTotal: number;
  remainingBalance: number;
  changeDue: number;
  orderStatus: "Completed" | "Pending Payment";
}

const DEFAULT_PRODUCTS: ProductItem[] = [
  {
    id: "PRD-101",
    name: "Espresso Latte",
    category: "Beverages",
    price: 140,
    stock: 45,
  },
  {
    id: "PRD-102",
    name: "Artisan Croissant",
    category: "Bakery",
    price: 120,
    stock: 20,
  },
  {
    id: "PRD-103",
    name: "Cold Brew Reserve",
    category: "Beverages",
    price: 180,
    stock: 30,
  },
  {
    id: "PRD-104",
    name: "Avocado Sourdough Toast",
    category: "Kitchen",
    price: 240,
    stock: 15,
  },
];

const RECEIPTS_STORAGE_KEY = "alviora_pos_receipts_v1";
const PROCESSED_KEYS_STORAGE_KEY = "alviora_pos_idempotency_keys_v1";

export default function PosBillingPage() {
  const { activeTenant, activeRole } = useTenant();
  const canProcessPos = canPerform(activeRole, "process_pos");

  const [products, setProducts] = useState<ProductItem[]>(DEFAULT_PRODUCTS);
  const [categories, setCategories] = useState<string[]>([
    "All",
    "Beverages",
    "Bakery",
    "Kitchen",
  ]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [customerName, setCustomerName] = useState<string>("Walk-in Customer");
  const [orderType, setOrderType] = useState<OrderType>("Dine-in");
  const [selectedTableNo, setSelectedTableNo] = useState<string>("T-01");
  const [fulfillmentNote, setFulfillmentNote] = useState<string>("");
  const [availableTables, setAvailableTables] = useState<RestaurantTable[]>([]);
  const [orderDiscountType, setOrderDiscountType] =
    useState<DiscountType>("percent");
  const [orderDiscountValue, setOrderDiscountValue] = useState<number>(0);
  const [taxMode, setTaxMode] = useState<TaxMode>("exclusive");

  // Step 5: Duplicate Checkout Protection
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submitLockRef = useRef<boolean>(false);
  const [checkoutKey, setCheckoutKey] = useState<string>(
    () => `IDEMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  // Payment Management State
  const [paymentMode, setPaymentMode] = useState<PaymentMethodType>("Cash");
  const [singleAmount, setSingleAmount] = useState<string>("");
  const [singleStatus, setSingleStatus] =
    useState<PaymentStatusType>("Confirmed");
  const [singleReference, setSingleReference] = useState<string>("");

  const [splitLegs, setSplitLegs] = useState<PaymentEntry[]>([
    {
      id: "LEG-1",
      method: "Cash",
      amount: 0,
      status: "Confirmed",
      reference: "",
    },
    {
      id: "LEG-2",
      method: "UPI",
      amount: 0,
      status: "Confirmed",
      reference: "",
    },
  ]);

  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const [checkoutBanner, setCheckoutBanner] = useState<string | null>(null);

  // Printable Receipt Modal State
  const [activeReceipt, setActiveReceipt] =
    useState<PrintableReceiptData | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<ReceiptWidthType>("80mm");

  const [settings, setSettings] =
    useState<BusinessSettingsData>(defaultSettings);

  useEffect(() => {
    const loadedProducts = readLocal<ProductItem[]>(
      PRODUCTS_STORAGE_KEY,
      DEFAULT_PRODUCTS
    );
    const activeProds =
      loadedProducts && loadedProducts.length > 0
        ? loadedProducts
        : DEFAULT_PRODUCTS;
    setProducts(activeProds);

    const loadedCats = readLocal<CategoryItem[]>(CATEGORIES_STORAGE_KEY, []);
    const catNames = new Set<string>(["All"]);
    activeProds.forEach((p) => {
      if (p.category) catNames.add(p.category);
    });
    if (Array.isArray(loadedCats)) {
      loadedCats.forEach((c) => {
        if (c?.name) catNames.add(c.name);
      });
    }
    setCategories(Array.from(catNames));

    try {
      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        setSettings({ ...defaultSettings, ...JSON.parse(savedSettings) });
      } else if (activeTenant) {
        setSettings({
          businessName: activeTenant.business_name,
          outletName: activeTenant.outlet_name,
          gstRate: activeTenant.gst_rate ?? defaultSettings.gstRate,
          currency: activeTenant.currency || defaultSettings.currency,
          receiptFooter:
            activeTenant.receipt_footer || defaultSettings.receiptFooter,
        });
      }
    } catch {
      // ignore storage read error
    }
  }, [activeTenant]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((prod) => {
      const matchesCategory =
        selectedCategory === "All" || prod.category === selectedCategory;
      const matchesSearch =
        !q ||
        prod.name.toLowerCase().includes(q) ||
        prod.id.toLowerCase().includes(q) ||
        (prod.category || "").toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const showStockAlert = (msg: string) => {
    setStockNotice(msg);
    setTimeout(() => setStockNotice(null), 3000);
  };

  const addToCart = (prod: ProductItem) => {
    setCheckoutBanner(null);
    const availableStock = Math.max(0, Number(prod.stock ?? 0));

    if (availableStock <= 0) {
      showStockAlert(`"${prod.name}" is currently out of stock.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.id === prod.id);
      if (existing) {
        if (existing.qty >= availableStock) {
          showStockAlert(
            `Only ${availableStock} unit(s) of "${prod.name}" available in stock.`
          );
          return prev;
        }
        return prev.map((c) =>
          c.id === prod.id
            ? { ...c, qty: c.qty + 1, stock: availableStock }
            : c
        );
      }

      return [
        ...prev,
        {
          id: prod.id,
          name: prod.name,
          price: Number(prod.price) || 0,
          qty: 1,
          stock: availableStock,
          discountType: "percent",
          discountValue: 0,
        },
      ];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== id) return item;
          const nextQty = item.qty + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.stock) {
            showStockAlert(
              `Max available stock for "${item.name}" is ${item.stock}.`
            );
            return item;
          }
          return { ...item, qty: nextQty };
        })
        .filter((x): x is PosCartLine => x !== null)
    );
  };

  const updateItemDiscount = (
    id: string,
    patch: Partial<Pick<PosCartLine, "discountType" | "discountValue">>
  ) => {
    setCart((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const clearCart = () => {
    setCart([]);
    setOrderDiscountValue(0);
    setSingleAmount("");
    setSingleReference("");
    setStockNotice(null);
    setCheckoutKey(
      `IDEMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    );
  };

  const billing = useMemo(
    () =>
      calculateBilling({
        items: cart,
        orderDiscount: {
          type: orderDiscountType,
          value: orderDiscountValue,
        },
        taxRatePercent: settings.gstRate ?? 0,
        taxMode,
      }),
    [cart, orderDiscountType, orderDiscountValue, settings.gstRate, taxMode]
  );

  const currency = settings.currency || "₹";

  useEffect(() => {
    if (paymentMode !== "Split" && singleAmount === "" && billing.grandTotal > 0) {
      setSingleAmount(String(billing.grandTotal));
    }
  }, [billing.grandTotal, paymentMode, singleAmount]);

  const effectivePayments: PaymentEntry[] = useMemo(() => {
    if (paymentMode === "Split") {
      return splitLegs;
    }
    const parsedAmt =
      singleAmount === ""
        ? billing.grandTotal
        : Math.max(0, Number(singleAmount) || 0);
    return [
      {
        id: "PAY-1",
        method: paymentMode,
        amount: parsedAmt,
        status: singleStatus,
        reference: singleReference.trim(),
      },
    ];
  }, [
    paymentMode,
    splitLegs,
    singleAmount,
    billing.grandTotal,
    singleStatus,
    singleReference,
  ]);

  const paymentSummary = useMemo(() => {
    const confirmedTotal = effectivePayments
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const pendingTotal = effectivePayments
      .filter((p) => p.status === "Pending")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalEntered = confirmedTotal + pendingTotal;

    const remainingBalance = Math.max(
      0,
      Math.round((billing.grandTotal - totalEntered) * 100) / 100
    );
    const changeDue = Math.max(
      0,
      Math.round((totalEntered - billing.grandTotal) * 100) / 100
    );

    const isFullyPaidConfirmed =
      billing.grandTotal === 0 ||
      (confirmedTotal >= billing.grandTotal && pendingTotal === 0);

    return {
      confirmedTotal,
      pendingTotal,
      totalEntered,
      remainingBalance,
      changeDue,
      isFullyPaidConfirmed,
    };
  }, [effectivePayments, billing.grandTotal]);

  const addSplitLeg = () => {
    setSplitLegs((prev) => [
      ...prev,
      {
        id: `LEG-${prev.length + 1}`,
        method: "Cash",
        amount: paymentSummary.remainingBalance,
        status: "Confirmed",
        reference: "",
      },
    ]);
  };

  const updateSplitLeg = (id: string, patch: Partial<PaymentEntry>) => {
    setSplitLegs((prev) =>
      prev.map((leg) => (leg.id === id ? { ...leg, ...patch } : leg))
    );
  };

  const removeSplitLeg = (id: string) => {
    setSplitLegs((prev) =>
      prev.length > 1 ? prev.filter((l) => l.id !== id) : prev
    );
  };

  const handleCompleteBill = () => {
    if (
      submitLockRef.current ||
      isSubmitting ||
      !canProcessPos ||
      billing.items.length === 0
    ) {
      return;
    }

    // Idempotency guard against duplicate submission
    const processedKeys = readLocal<string[]>(PROCESSED_KEYS_STORAGE_KEY, []);
    if (processedKeys.includes(checkoutKey)) {
      showStockAlert("Duplicate checkout request blocked.");
      return;
    }

    // Strict stock validation before recording order
    for (const line of billing.items) {
      const latestProd = products.find((p) => p.id === line.id);
      const latestStock = Math.max(0, Number(latestProd?.stock ?? line.stock));
      if (line.qty > latestStock) {
        showStockAlert(
          `Insufficient stock for "${line.name}" (${latestStock} left).`
        );
        return;
      }
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
      const nowIso = new Date().toISOString();
      const orderStatus: "Completed" | "Pending Payment" =
        paymentSummary.isFullyPaidConfirmed ? "Completed" : "Pending Payment";

      const loadedTables = readLocal<RestaurantTable[]>(TABLES_STORAGE_KEY, []);
    if (Array.isArray(loadedTables) && loadedTables.length > 0) {
      setAvailableTables(loadedTables.filter((t) => !t.mergedIntoTableId));
    }
    const existingOrders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
      const newOrder: OrderRecord = {
        id: invoiceNo,
        idempotencyKey: checkoutKey,
        orderType,
        tenantId: activeTenant?.id,
        tableNumber: orderType === "Dine-in" ? selectedTableNo : undefined,
        fulfillmentNote: fulfillmentNote.trim() || undefined,
        customer: customerName.trim() || "Walk-in Customer",
        itemsCount: billing.items.reduce((sum, i) => sum + i.qty, 0),
        total: billing.grandTotal,
        status: orderStatus,
        date: nowIso.slice(0, 10),
        paymentSummary: `${paymentMode} (${orderStatus})`,
        items: billing.items.map((i) => ({
          id: i.id,
          name: i.name,
          qty: i.qty,
          price: i.price,
          discountAmount: i.itemDiscountAmount,
          lineTotal: i.lineTotal,
        })),
      };
      writeLocal(ORDERS_STORAGE_KEY, [newOrder, ...existingOrders]);

      // Step 6: Inventory Automation + Stock Movement Log
      const existingMovements = readLocal<StockMovementRecord[]>(
        STOCK_MOVEMENTS_STORAGE_KEY,
        []
      );
      const newMovements: StockMovementRecord[] = [];

      const updatedProducts = products.map((p) => {
        const bought = billing.items.find((i) => i.id === p.id);
        if (!bought) return p;
        const currentStock = Math.max(0, Number(p.stock) || 0);
        const nextStock = Math.max(0, currentStock - bought.qty);
        const actualDelta = nextStock - currentStock;

        newMovements.push({
          id: `MOV-${Date.now()}-${p.id}`,
          productId: p.id,
          productName: p.name,
          type: "SALE",
          delta: actualDelta,
          resultingStock: nextStock,
          orderId: invoiceNo,
          reason: `POS Sale (${orderStatus})`,
          createdAt: nowIso,
        });

        return { ...p, stock: nextStock };
      });

      setProducts(updatedProducts);
      writeLocal(PRODUCTS_STORAGE_KEY, updatedProducts);
      writeLocal(STOCK_MOVEMENTS_STORAGE_KEY, [
        ...newMovements,
        ...existingMovements,
      ]);
      writeLocal(PROCESSED_KEYS_STORAGE_KEY, [
        checkoutKey,
        ...processedKeys.slice(0, 200),
      ]);

      const receipt: PrintableReceiptData = {
        invoiceNo,
        createdAt: nowIso,
        businessName:
          activeTenant?.business_name || settings.businessName || "Alviora POS",
        outletName:
          activeTenant?.outlet_name || settings.outletName || "Main Outlet",
        currency,
        receiptFooter: settings.receiptFooter || defaultSettings.receiptFooter,
        customerName: customerName.trim() || "Walk-in Customer",
        items: billing.items,
        grossSubtotal: billing.grossSubtotal,
        totalDiscount: billing.totalDiscount,
        taxableAmount: billing.taxableAmount,
        taxAmount: billing.taxAmount,
        taxRate: settings.gstRate ?? 0,
        taxMode,
        grandTotal: billing.grandTotal,
        paymentMode,
        payments: effectivePayments,
        paidConfirmedTotal: paymentSummary.confirmedTotal,
        pendingTotal: paymentSummary.pendingTotal,
        remainingBalance: paymentSummary.remainingBalance,
        changeDue: paymentSummary.changeDue,
        orderStatus,
      };

      const existingReceipts = readLocal<PrintableReceiptData[]>(
        RECEIPTS_STORAGE_KEY,
        []
      );
      writeLocal(RECEIPTS_STORAGE_KEY, [receipt, ...existingReceipts]);

      setActiveReceipt(receipt);
      clearCart();
      setCheckoutBanner(
        `Bill ${invoiceNo} (${orderStatus}) • ${formatMoney(
          billing.grandTotal,
          currency
        )}`
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 print:hidden">
        {/* Left Column: Product Catalog, Search & Category Filters */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products by name, SKU, or category..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-10 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="text-xs font-medium text-slate-500">
                {filteredProducts.length} item(s)
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#060D1F] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {stockNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{stockNotice}</span>
            </div>
          )}

          {checkoutBanner && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{checkoutBanner}</span>
              </div>
              {activeReceipt && (
                <button
                  type="button"
                  onClick={() => setActiveReceipt(activeReceipt)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  <Printer className="h-3 w-3" />
                  Receipt
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((prod) => {
              const stockCount = Math.max(0, Number(prod.stock ?? 0));
              const outOfStock = stockCount <= 0;
              const inCartQty =
                cart.find((item) => item.id === prod.id)?.qty || 0;

              return (
                <button
                  key={prod.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(prod)}
                  className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    outOfStock
                      ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                      : "border-slate-200 bg-white hover:border-cyan-500 hover:shadow-sm"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {prod.category || "General"}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          outOfStock
                            ? "text-rose-600"
                            : stockCount <= 5
                            ? "text-amber-600"
                            : "text-emerald-700"
                        }`}
                      >
                        {outOfStock
                          ? "Out of stock"
                          : `${stockCount} in stock`}
                      </span>
                    </div>

                    <h4 className="mt-2.5 text-sm font-bold text-slate-900 group-hover:text-cyan-700">
                      {prod.name}
                    </h4>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {prod.id}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-base font-extrabold text-slate-900">
                      {formatMoney(Number(prod.price) || 0, currency)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800">
                      <Plus className="h-3.5 w-3.5" />
                      {inCartQty > 0 ? `In Cart (${inCartQty})` : "Add"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Smart Cart, Billing Calculations & Payment Management */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4.5 w-4.5 text-cyan-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Current Cart ({billing.items.reduce((s, i) => s + i.qty, 0)})
                </h3>
              </div>

              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Order Type
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {(["Dine-in", "Takeaway", "Pickup", "Delivery", "POS"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setOrderType(t)}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                        orderType === t
                          ? "bg-[#060D1F] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {orderType === "Dine-in" && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Table Assignment
                  </label>
                  <select
                    value={selectedTableNo}
                    onChange={(e) => setSelectedTableNo(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    {(availableTables.length > 0
                      ? availableTables
                      : [{ id: "TBL-01", tableNumber: "T-01", name: "Main Table", status: "Available" } as RestaurantTable]
                    ).map((tbl) => (
                      <option key={tbl.id} value={tbl.tableNumber}>
                        {tbl.tableNumber} — {tbl.name} ({tbl.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(orderType === "Pickup" || orderType === "Delivery" || orderType === "Takeaway") && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {orderType === "Delivery" ? "Delivery Address / Slot" : "Pickup / Packaging Note"}
                  </label>
                  <input
                    type="text"
                    value={fulfillmentNote}
                    onChange={(e) => setFulfillmentNote(e.target.value)}
                    placeholder={orderType === "Delivery" ? "Street address or rider note" : "e.g. Packed in 2 bags"}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              )}

              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Customer Label
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
              />
            </div>

            {billing.items.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Select products from the catalog to start a bill.
              </div>
            ) : (
              <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {billing.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatMoney(item.price, currency)} each
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-bold text-slate-900">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <Tag className="h-3 w-3 text-slate-400" />
                        <select
                          value={item.discountType || "percent"}
                          onChange={(e) =>
                            updateItemDiscount(item.id, {
                              discountType: e.target.value as DiscountType,
                            })
                          }
                          className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <option value="percent">Item %</option>
                          <option value="fixed">Item {currency}</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={item.discountValue || 0}
                          onChange={(e) =>
                            updateItemDiscount(item.id, {
                              discountValue: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="w-16 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-900"
                        />
                      </div>

                      <div className="text-right">
                        {item.itemDiscountAmount > 0 && (
                          <span className="mr-1.5 text-[10px] font-semibold text-emerald-700">
                            -{formatMoney(item.itemDiscountAmount, currency)}
                          </span>
                        )}
                        <span className="font-bold text-slate-900">
                          {formatMoney(item.netAfterItemDiscount, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Order Discount & Tax Mode */}
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  Order Discount
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOrderDiscountType("percent")}
                    className={`inline-flex items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      orderDiscountType === "percent"
                        ? "bg-[#060D1F] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Percent className="h-3 w-3" />
                    <span>%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderDiscountType("fixed")}
                    className={`inline-flex items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      orderDiscountType === "fixed"
                        ? "bg-[#060D1F] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <DollarSign className="h-3 w-3" />
                    <span>{currency}</span>
                  </button>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={orderDiscountValue}
                    onChange={(e) =>
                      setOrderDiscountValue(
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-right text-xs font-bold text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  Tax Pricing ({settings.gstRate ?? 0}%)
                </span>
                <div className="flex rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTaxMode("exclusive")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      taxMode === "exclusive"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Tax Exclusive
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxMode("inclusive")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      taxMode === "inclusive"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Tax Inclusive
                  </button>
                </div>
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Cart Subtotal</span>
                <span>{formatMoney(billing.grossSubtotal, currency)}</span>
              </div>

              {billing.totalDiscount > 0 && (
                <div className="flex justify-between font-semibold text-emerald-700">
                  <span>Total Discount</span>
                  <span>-{formatMoney(billing.totalDiscount, currency)}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-500">
                <span>Taxable Amount</span>
                <span>{formatMoney(billing.taxableAmount, currency)}</span>
              </div>

              <div className="flex justify-between text-slate-500">
                <span>
                  Tax ({settings.gstRate ?? 0}% •{" "}
                  {taxMode === "inclusive" ? "Incl." : "Excl."})
                </span>
                <span>{formatMoney(billing.taxAmount, currency)}</span>
              </div>

              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                <span>Payable Total</span>
                <span>{formatMoney(billing.grandTotal, currency)}</span>
              </div>
            </div>

            {/* Payment Management Section */}
            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  Payment Settlement (Manual Confirmation)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    paymentSummary.isFullyPaidConfirmed
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {paymentSummary.isFullyPaidConfirmed
                    ? "Paid / Confirmed"
                    : "Pending / Partial"}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: "Cash", icon: Banknote },
                    { id: "UPI", icon: Smartphone },
                    { id: "Card", icon: CreditCard },
                    { id: "Other", icon: Wallet },
                    { id: "Split", icon: Split },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPaymentMode(id);
                      if (id !== "Split") {
                        setSingleAmount(String(billing.grandTotal));
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-semibold transition ${
                      paymentMode === id
                        ? "border-cyan-600 bg-[#060D1F] text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>

              {paymentMode !== "Split" ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Amount ({currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={
                        singleAmount === ""
                          ? String(billing.grandTotal)
                          : singleAmount
                      }
                      onChange={(e) => setSingleAmount(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Status
                    </label>
                    <select
                      value={singleStatus}
                      onChange={(e) =>
                        setSingleStatus(e.target.value as PaymentStatusType)
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-900"
                    >
                      <option value="Confirmed">Confirmed</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Txn Reference
                    </label>
                    <input
                      type="text"
                      value={singleReference}
                      onChange={(e) => setSingleReference(e.target.value)}
                      placeholder={
                        paymentMode === "Cash" ? "Cash drawer" : "UTR / Ref #"
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  {splitLegs.map((leg) => (
                    <div
                      key={leg.id}
                      className="grid grid-cols-12 items-center gap-1.5"
                    >
                      <select
                        value={leg.method}
                        onChange={(e) =>
                          updateSplitLeg(leg.id, {
                            method: e.target.value as LegMethodType,
                          })
                        }
                        className="col-span-3 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px] font-semibold text-slate-800"
                      >
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Card">Card</option>
                        <option value="Other">Other</option>
                      </select>

                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={leg.amount}
                        onChange={(e) =>
                          updateSplitLeg(leg.id, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        placeholder="Amt"
                        className="col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-900"
                      />

                      <select
                        value={leg.status}
                        onChange={(e) =>
                          updateSplitLeg(leg.id, {
                            status: e.target.value as PaymentStatusType,
                          })
                        }
                        className="col-span-3 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px] font-medium text-slate-700"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Pending">Pending</option>
                      </select>

                      <input
                        type="text"
                        value={leg.reference}
                        onChange={(e) =>
                          updateSplitLeg(leg.id, { reference: e.target.value })
                        }
                        placeholder="Ref"
                        className="col-span-2 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px] text-slate-800"
                      />

                      <button
                        type="button"
                        onClick={() => removeSplitLeg(leg.id)}
                        className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                        aria-label="Remove split leg"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={addSplitLeg}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-cyan-700 ring-1 ring-slate-200 hover:bg-cyan-50"
                  >
                    <Plus className="h-3 w-3" />
                    Add Payment Split
                  </button>
                </div>
              )}

              <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
                <div className="flex justify-between text-slate-600">
                  <span>Confirmed Paid</span>
                  <span className="font-bold text-emerald-700">
                    {formatMoney(paymentSummary.confirmedTotal, currency)}
                  </span>
                </div>
                {paymentSummary.pendingTotal > 0 && (
                  <div className="mt-1 flex justify-between text-amber-800">
                    <span>Pending Confirmation</span>
                    <span className="font-bold">
                      {formatMoney(paymentSummary.pendingTotal, currency)}
                    </span>
                  </div>
                )}
                {paymentSummary.remainingBalance > 0 && (
                  <div className="mt-1 flex justify-between text-rose-700">
                    <span>Remaining Balance</span>
                    <span className="font-bold">
                      {formatMoney(paymentSummary.remainingBalance, currency)}
                    </span>
                  </div>
                )}
                {paymentSummary.changeDue > 0 && (
                  <div className="mt-1 flex justify-between text-slate-700">
                    <span>Change Due</span>
                    <span className="font-bold">
                      {formatMoney(paymentSummary.changeDue, currency)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={
                billing.items.length === 0 || !canProcessPos || isSubmitting
              }
              onClick={handleCompleteBill}
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting
                ? "Processing Order..."
                : paymentSummary.isFullyPaidConfirmed
                ? "Complete Bill & Receipt"
                : "Record Pending Bill & Receipt"}{" "}
              • {formatMoney(billing.grandTotal, currency)}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Receipt Modal (58mm / 80mm Thermal Support) */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:static print:block print:bg-white print:p-0">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl print:max-h-none print:w-auto print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-cyan-600" />
                <span className="text-sm font-bold text-slate-900">
                  Thermal Receipt ({receiptWidth})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {(["58mm", "80mm"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setReceiptWidth(w)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      receiptWidth === w
                        ? "bg-[#060D1F] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {w}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveReceipt(null)}
                  className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close receipt"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className={`mx-auto rounded-xl border border-dashed border-slate-300 bg-white p-4 font-mono text-xs text-slate-900 print:rounded-none print:border-0 print:p-1 ${
                receiptWidth === "58mm"
                  ? "w-[58mm] text-[10px]"
                  : "w-[80mm] text-[11px]"
              }`}
            >
              <div className="text-center">
                <p className="text-sm font-bold uppercase">
                  {activeReceipt.businessName}
                </p>
                <p className="text-[10px] text-slate-600">
                  {activeReceipt.outletName}
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  Invoice: <strong>{activeReceipt.invoiceNo}</strong>
                </p>
                <p className="text-[10px] text-slate-500">
                  {new Date(activeReceipt.createdAt).toLocaleString()}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-600">
                  Customer: {activeReceipt.customerName}
                </p>
              </div>

              <div className="my-2.5 border-t border-dashed border-slate-300" />

              <div className="space-y-1.5">
                {activeReceipt.items.map((line) => (
                  <div key={line.id}>
                    <div className="flex justify-between font-semibold">
                      <span className="pr-2">
                        {line.qty}x {line.name}
                      </span>
                      <span>
                        {formatMoney(
                          line.netAfterItemDiscount,
                          activeReceipt.currency
                        )}
                      </span>
                    </div>
                    {line.itemDiscountAmount > 0 && (
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Item Disc.</span>
                        <span>
                          -
                          {formatMoney(
                            line.itemDiscountAmount,
                            activeReceipt.currency
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="my-2.5 border-t border-dashed border-slate-300" />

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>
                    {formatMoney(
                      activeReceipt.grossSubtotal,
                      activeReceipt.currency
                    )}
                  </span>
                </div>
                {activeReceipt.totalDiscount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>
                      -
                      {formatMoney(
                        activeReceipt.totalDiscount,
                        activeReceipt.currency
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>
                    Tax ({activeReceipt.taxRate}%{" "}
                    {activeReceipt.taxMode === "inclusive" ? "Incl" : "Excl"})
                  </span>
                  <span>
                    {formatMoney(
                      activeReceipt.taxAmount,
                      activeReceipt.currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800 pt-1 text-xs font-bold">
                  <span>TOTAL</span>
                  <span>
                    {formatMoney(
                      activeReceipt.grandTotal,
                      activeReceipt.currency
                    )}
                  </span>
                </div>
              </div>

              <div className="my-2.5 border-t border-dashed border-slate-300" />

              <div className="space-y-1 text-[10px]">
                <p className="font-bold">
                  Payment ({activeReceipt.paymentMode} •{" "}
                  {activeReceipt.orderStatus})
                </p>
                {activeReceipt.payments.map((p) => (
                  <div key={p.id} className="flex justify-between">
                    <span>
                      {p.method} ({p.status})
                      {p.reference ? ` #${p.reference}` : ""}
                    </span>
                    <span>{formatMoney(p.amount, activeReceipt.currency)}</span>
                  </div>
                ))}
                {activeReceipt.remainingBalance > 0 && (
                  <div className="flex justify-between font-bold text-rose-700">
                    <span>Balance Due</span>
                    <span>
                      {formatMoney(
                        activeReceipt.remainingBalance,
                        activeReceipt.currency
                      )}
                    </span>
                  </div>
                )}
                {activeReceipt.changeDue > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>Change</span>
                    <span>
                      {formatMoney(
                        activeReceipt.changeDue,
                        activeReceipt.currency
                      )}
                    </span>
                  </div>
                )}
              </div>

              <div className="my-2.5 border-t border-dashed border-slate-300" />
              <p className="text-center text-[10px] text-slate-600">
                {activeReceipt.receiptFooter}
              </p>
            </div>

            <div className="mt-4 flex gap-2.5 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#060D1F] py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-4 w-4 text-cyan-400" />
                <span>Print ({receiptWidth})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
