"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Receipt,
  Split,
  Merge,
  ArrowRightLeft,
  Percent,
  CheckCircle2,
  Printer,
  Wallet,
  AlertTriangle,
} from "lucide-react";
import {
  ORDERS_STORAGE_KEY,
  TABLES_STORAGE_KEY,
  readLocal,
  writeLocal,
  type OrderRecord,
  type RestaurantTable,
} from "@/lib/pos-store";
import {
  calculateBilling,
  formatMoney,
  type BillableItem,
  type CartDiscount,
  type TaxMode,
} from "@/lib/pos-billing";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "@/app/(dashboard)/settings/page";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform } from "@/lib/rbac";

interface ActiveBillEntry {
  id: string;
  label: string;
  sourceType: "Table" | "Order";
  tableId?: string;
  tableNumber?: string;
  orderId?: string;
  customerName: string;
  items: BillableItem[];
  discount: CartDiscount;
  paidAmount: number;
  status: "Open" | "Partially Paid" | "Settled";
  paymentMethod: string;
  mergedFrom?: string[];
  updatedAt: string;
}

const BILLS_STORAGE_KEY = "alviora_pos_active_bills_v1";

export default function BillManagementPage() {
  const { activeTenant, activeRole } = useTenant();
  const canSettle = canPerform(activeRole, "process_pos");
  const canDiscount = canPerform(activeRole, "manage_business_settings") || canSettle;

  const [currency, setCurrency] = useState<string>("₹");
  const [gstRate, setGstRate] = useState<number>(5);
  const [taxMode] = useState<TaxMode>("exclusive");

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [bills, setBills] = useState<ActiveBillEntry[]>([]);
  const [selectedBillId, setSelectedBillId] = useState<string>("");

  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState<number>(0);

  const [splitWays, setSplitWays] = useState<number>(2);
  const [partialAmountInput, setPartialAmountInput] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("UPI");

  const [mergeSourceId, setMergeSourceId] = useState<string>("");
  const [transferTargetTableId, setTransferTargetTableId] = useState<string>("");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const fail = (msg: string) => {
    setFeedback(null);
    setErrorMsg(msg);
  };

  useEffect(() => {
    let rate = 5;
    let curr = "₹";
    try {
      const rawSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (rawSettings) {
        const parsed: BusinessSettingsData = {
          ...defaultSettings,
          ...JSON.parse(rawSettings),
        };
        rate = Number(parsed.gstRate ?? 5);
        curr = parsed.currency || "₹";
      } else if (activeTenant) {
        rate = Number(activeTenant.gst_rate ?? 5);
        curr = activeTenant.currency || "₹";
      }
    } catch {
      // ignore storage errors
    }
    setGstRate(rate);
    setCurrency(curr);

    const savedTables = readLocal<RestaurantTable[]>(TABLES_STORAGE_KEY, []);
    const savedOrders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
    const savedBills = readLocal<ActiveBillEntry[]>(BILLS_STORAGE_KEY, []);

    setTables(savedTables);
    setOrders(savedOrders);

    const derivedFromTables: ActiveBillEntry[] = savedTables
      .filter(
        (t) =>
          !t.mergedIntoTableId &&
          (t.status === "Occupied" ||
            t.status === "Reserved" ||
            (t.currentBillItems && t.currentBillItems.length > 0))
      )
      .map((t) => {
        const items: BillableItem[] =
          t.currentBillItems && t.currentBillItems.length > 0
            ? t.currentBillItems.map((it, idx) => ({
                id: it.id || `${t.id}-ITM-${idx}`,
                name: it.name,
                price: Number(it.price) || 0,
                qty: Math.max(1, Number(it.qty) || 1),
              }))
            : [
                {
                  id: `${t.id}-COVER`,
                  name: `Table ${t.tableNumber} Dining Charge`,
                  price: 250,
                  qty: 1,
                },
              ];

        return {
          id: `BILL-TBL-${t.id}`,
          label: `${t.tableNumber} — ${t.name}`,
          sourceType: "Table",
          tableId: t.id,
          tableNumber: t.tableNumber,
          orderId: t.assignedOrderId ?? undefined,
          customerName: `Table ${t.tableNumber} Guest`,
          items,
          discount: { type: "percent", value: 0 },
          paidAmount: 0,
          status: "Open",
          paymentMethod: "UPI",
          updatedAt: t.updatedAt || new Date().toISOString(),
        };
      });

    const derivedFromOrders: ActiveBillEntry[] = savedOrders
      .filter((o) => o.status === "Pending" || o.status === "Processing")
      .map((o) => {
        const items: BillableItem[] =
          o.items && o.items.length > 0
            ? o.items.map((it, idx) => ({
                id: it.id || `${o.id}-${idx}`,
                name: it.name,
                price: Number(it.price) || 0,
                qty: Math.max(1, Number(it.qty) || 1),
              }))
            : [
                {
                  id: `${o.id}-SUM`,
                  name: `${o.orderType || "Order"} (${o.id})`,
                  price: Number(o.total) || 0,
                  qty: 1,
                },
              ];

        return {
          id: `BILL-ORD-${o.id}`,
          label: `${o.orderType || "Order"} • ${o.id}`,
          sourceType: "Order",
          tableNumber: o.tableNumber,
          orderId: o.id,
          customerName: o.customer || "Guest",
          items,
          discount: { type: "percent", value: 0 },
          paidAmount: 0,
          status: "Open",
          paymentMethod: o.paymentSummary || "UPI",
          updatedAt: o.date || new Date().toISOString(),
        };
      });

    const mergedMap = new Map<string, ActiveBillEntry>();
    for (const b of savedBills) {
      mergedMap.set(b.id, b);
    }
    for (const b of [...derivedFromTables, ...derivedFromOrders]) {
      if (!mergedMap.has(b.id)) {
        mergedMap.set(b.id, b);
      }
    }

    const finalList = Array.from(mergedMap.values());
    setBills(finalList);
    if (finalList.length > 0) {
      setSelectedBillId((prev) =>
        finalList.some((item) => item.id === prev) ? prev : finalList[0].id
      );
    }
  }, [activeTenant]);

  const persistBills = (next: ActiveBillEntry[]) => {
    setBills(next);
    writeLocal(BILLS_STORAGE_KEY, next);
  };

  const selectedBill = useMemo(
    () => bills.find((b) => b.id === selectedBillId) || bills[0] || null,
    [bills, selectedBillId]
  );

  useEffect(() => {
    if (!selectedBill) return;
    setDiscountType(selectedBill.discount.type);
    setDiscountValue(selectedBill.discount.value);
  }, [selectedBill?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeBreakdown = useMemo(() => {
    if (!selectedBill) {
      return calculateBilling({
        items: [],
        orderDiscount: { type: "percent", value: 0 },
        taxRatePercent: gstRate,
        taxMode,
      });
    }
    return calculateBilling({
      items: selectedBill.items,
      orderDiscount: selectedBill.discount,
      taxRatePercent: gstRate,
      taxMode,
    });
  }, [selectedBill, gstRate, taxMode]);

  const balanceDue = useMemo(
    () =>
      Math.max(
        0,
        Number((activeBreakdown.grandTotal - (selectedBill?.paidAmount || 0)).toFixed(2))
      ),
    [activeBreakdown.grandTotal, selectedBill?.paidAmount]
  );

  const splitShareAmount = useMemo(() => {
    const ways = Math.max(2, splitWays);
    return Number((balanceDue / ways).toFixed(2));
  }, [balanceDue, splitWays]);

  const handleApplyDiscount = () => {
    if (!selectedBill) return;
    if (!canDiscount) {
      fail("You do not have permission to apply discounts.");
      return;
    }
    const cleanVal = Math.max(0, Number(discountValue) || 0);
    const nextDiscount: CartDiscount = { type: discountType, value: cleanVal };
    const next = bills.map((b) =>
      b.id === selectedBill.id
        ? { ...b, discount: nextDiscount, updatedAt: new Date().toISOString() }
        : b
    );
    persistBills(next);
    notify(
      `Applied ${discountType === "percent" ? `${cleanVal}%` : formatMoney(cleanVal, currency)} discount to ${selectedBill.label}.`
    );
  };

  const handleRecordPayment = (amountToPay: number, modeLabel: string) => {
    if (!selectedBill) return;
    if (!canSettle) {
      fail("You do not have permission to settle bills.");
      return;
    }
    const payAmt = Number(amountToPay) || 0;
    if (payAmt <= 0) {
      fail("Enter a valid positive payment amount.");
      return;
    }

    const nextPaid = Number(((selectedBill.paidAmount || 0) + payAmt).toFixed(2));
    const totalDue = activeBreakdown.grandTotal;
    const isFullySettled = nextPaid >= totalDue - 0.01;
    const nextStatus: ActiveBillEntry["status"] = isFullySettled
      ? "Settled"
      : "Partially Paid";
    const nowIso = new Date().toISOString();

    const updatedBills = bills.map((b) =>
      b.id === selectedBill.id
        ? {
            ...b,
            paidAmount: Math.min(totalDue, nextPaid),
            status: nextStatus,
            paymentMethod,
            updatedAt: nowIso,
          }
        : b
    );
    persistBills(updatedBills);

    if (isFullySettled) {
      if (selectedBill.tableId) {
        const nextTables = tables.map((t) =>
          t.id === selectedBill.tableId
            ? {
                ...t,
                status: "Available" as const,
                assignedOrderId: undefined,
                currentBillItems: [],
                updatedAt: nowIso,
              }
            : t
        );
        setTables(nextTables);
        writeLocal(TABLES_STORAGE_KEY, nextTables);
      }
      if (selectedBill.orderId) {
        const nextOrders = orders.map((o) =>
          o.id === selectedBill.orderId
            ? {
                ...o,
                status: "Completed" as const,
                paymentSummary: `${paymentMethod}: ${formatMoney(totalDue, currency)}`,
              }
            : o
        );
        setOrders(nextOrders);
        writeLocal(ORDERS_STORAGE_KEY, nextOrders);
      }
    }

    setPartialAmountInput("");
    notify(
      `${modeLabel} of ${formatMoney(payAmt, currency)} recorded (${paymentMethod}). Status: ${nextStatus}.`
    );
  };

  const handleMergeBills = () => {
    if (!selectedBill || !mergeSourceId || mergeSourceId === selectedBill.id) {
      fail("Choose a different source bill to merge into the active bill.");
      return;
    }
    if (!canSettle) {
      fail("You do not have permission to merge bills.");
      return;
    }
    const sourceBill = bills.find((b) => b.id === mergeSourceId);
    if (!sourceBill) return;

    const nowIso = new Date().toISOString();
    const combinedItems: BillableItem[] = [...selectedBill.items, ...sourceBill.items];
    const combinedPaid = Number(
      ((selectedBill.paidAmount || 0) + (sourceBill.paidAmount || 0)).toFixed(2)
    );

    const remaining = bills
      .filter((b) => b.id !== sourceBill.id)
      .map((b) =>
        b.id === selectedBill.id
          ? {
              ...b,
              label: `${b.label} + ${sourceBill.label}`,
              items: combinedItems,
              paidAmount: combinedPaid,
              status: "Open" as const,
              mergedFrom: [...(b.mergedFrom || []), sourceBill.label],
              updatedAt: nowIso,
            }
          : b
      );

    persistBills(remaining);
    setMergeSourceId("");
    notify(`Merged "${sourceBill.label}" into "${selectedBill.label}".`);
  };

  const handleTransferTableBill = () => {
    if (!selectedBill || !transferTargetTableId) {
      fail("Select a target table to transfer this bill.");
      return;
    }
    if (!canSettle) {
      fail("You do not have permission to transfer bills.");
      return;
    }
    const targetTable = tables.find((t) => t.id === transferTargetTableId);
    if (!targetTable) return;

    const nowIso = new Date().toISOString();

    const updatedTables = tables.map((t) => {
      if (selectedBill.tableId && t.id === selectedBill.tableId) {
        return {
          ...t,
          status: "Available" as const,
          assignedOrderId: undefined,
          currentBillItems: [],
          updatedAt: nowIso,
        };
      }
      if (t.id === targetTable.id) {
        return {
          ...t,
          status: "Occupied" as const,
          assignedOrderId: selectedBill.orderId,
          currentBillItems: selectedBill.items.map((it) => ({
            id: it.id,
            name: it.name,
            price: it.price,
            qty: it.qty,
          })),
          updatedAt: nowIso,
        };
      }
      return t;
    });
    setTables(updatedTables);
    writeLocal(TABLES_STORAGE_KEY, updatedTables);

    const updatedBills = bills.map((b) =>
      b.id === selectedBill.id
        ? {
            ...b,
            label: `${targetTable.tableNumber} — ${targetTable.name}`,
            sourceType: "Table" as const,
            tableId: targetTable.id,
            tableNumber: targetTable.tableNumber,
            updatedAt: nowIso,
          }
        : b
    );
    persistBills(updatedBills);
    setTransferTargetTableId("");
    notify(`Transferred bill to Table ${targetTable.tableNumber} (${targetTable.name}).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#060D1F] text-cyan-400">
            <Receipt className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Bill Management & Table Settlement
            </h2>
            <p className="text-[11px] text-slate-500">
              Powered by pos-billing.ts • Tax Rate: {gstRate}% ({taxMode}) • Active Bills:{" "}
              {bills.length}
            </p>
          </div>
        </div>

        {selectedBill && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#060D1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 print:hidden"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Receipt</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-900">
          <AlertTriangle className="h-4 w-4 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-4">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
            Table & Order Bills
          </p>
          {bills.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              No active bills found. Occupy a table or create an order to manage bills here.
            </div>
          ) : (
            bills.map((b) => {
              const calc = calculateBilling({
                items: b.items,
                orderDiscount: b.discount,
                taxRatePercent: gstRate,
                taxMode,
              });
              const due = Math.max(0, calc.grandTotal - (b.paidAmount || 0));
              const isSel = selectedBill?.id === b.id;

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBillId(b.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    isSel
                      ? "border-cyan-600 bg-cyan-50/30 ring-2 ring-cyan-500/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">{b.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        b.status === "Settled"
                          ? "bg-emerald-100 text-emerald-800"
                          : b.status === "Partially Paid"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600">
                    <span>{b.customerName}</span>
                    <span className="font-extrabold text-slate-950">
                      Due: {formatMoney(due, currency)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="space-y-4 lg:col-span-8">
          {selectedBill && (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-dashed border-slate-300 pb-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {activeTenant?.business_name || "Alviora POS"} •{" "}
                      {activeTenant?.outlet_name || "Main Outlet"}
                    </p>
                    <h3 className="text-base font-extrabold text-slate-950">
                      {selectedBill.label}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Customer: {selectedBill.customerName} • Status:{" "}
                      <strong>{selectedBill.status}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Balance Due</p>
                    <p className="text-lg font-black text-slate-950">
                      {formatMoney(balanceDue, currency)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  {selectedBill.items.map((line) => (
                    <div key={line.id} className="flex justify-between text-slate-800">
                      <span>
                        {line.qty}× {line.name}
                      </span>
                      <span className="font-semibold">
                        {formatMoney(line.price * line.qty, currency)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-1 border-t border-slate-100 pt-3">
                  <div className="flex justify-between text-slate-600">
                    <span>Items Subtotal</span>
                    <span>{formatMoney(activeBreakdown.grossSubtotal, currency)}</span>
                  </div>
                  {activeBreakdown.totalDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-{formatMoney(activeBreakdown.totalDiscount, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({gstRate}%)</span>
                    <span>{formatMoney(activeBreakdown.taxAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-black text-slate-950">
                    <span>Bill Total</span>
                    <span>{formatMoney(activeBreakdown.grandTotal, currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Paid So Far</span>
                    <span>{formatMoney(selectedBill.paidAmount || 0, currency)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:hidden">
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Percent className="h-4 w-4 text-cyan-600" />
                    <span>Authorized Bill Discount</span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={discountType}
                      onChange={(e) =>
                        setDiscountType(e.target.value as "percent" | "fixed")
                      }
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold"
                    >
                      <option value="percent">% Off</option>
                      <option value="fixed">Fixed ({currency})</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!canDiscount}
                      onClick={handleApplyDiscount}
                      className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <Split className="h-4 w-4 text-cyan-600" />
                      <span>Split & Partial Settlement</span>
                    </div>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Card">Card</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-slate-600">Split</span>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={splitWays}
                      onChange={(e) => setSplitWays(Math.max(2, Number(e.target.value) || 2))}
                      className="w-16 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold"
                    />
                    <button
                      type="button"
                      disabled={!canSettle || balanceDue <= 0}
                      onClick={() =>
                        handleRecordPayment(
                          splitShareAmount,
                          `Split Share (1/${splitWays})`
                        )
                      }
                      className="flex-1 rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-40"
                    >
                      Pay 1 Share ({formatMoney(splitShareAmount, currency)})
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={partialAmountInput}
                      onChange={(e) => setPartialAmountInput(e.target.value)}
                      placeholder={`Partial amount (due ${formatMoney(balanceDue, currency)})`}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!canSettle || balanceDue <= 0}
                      onClick={() =>
                        handleRecordPayment(
                          Number(partialAmountInput) || 0,
                          "Partial Payment"
                        )
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Settle Part
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!canSettle || balanceDue <= 0}
                    onClick={() => handleRecordPayment(balanceDue, "Full Bill Settlement")}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Settle Full Balance ({formatMoney(balanceDue, currency)})</span>
                  </button>
                </div>

                <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Merge className="h-4 w-4 text-cyan-600" />
                    <span>Merge Another Bill Into This Bill</span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={mergeSourceId}
                      onChange={(e) => setMergeSourceId(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
                    >
                      <option value="">Select bill to merge...</option>
                      {bills
                        .filter((b) => b.id !== selectedBill.id)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label} ({b.status})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!canSettle || !mergeSourceId}
                      onClick={handleMergeBills}
                      className="rounded-xl bg-[#060D1F] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Merge
                    </button>
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <ArrowRightLeft className="h-4 w-4 text-cyan-600" />
                    <span>Transfer Bill to Another Table</span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={transferTargetTableId}
                      onChange={(e) => setTransferTargetTableId(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
                    >
                      <option value="">Select target table...</option>
                      {tables
                        .filter(
                          (t) => !t.mergedIntoTableId && t.id !== selectedBill.tableId
                        )
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.tableNumber} — {t.name} ({t.status})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!canSettle || !transferTargetTableId}
                      onClick={handleTransferTableBill}
                      className="rounded-xl bg-[#060D1F] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Transfer
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
