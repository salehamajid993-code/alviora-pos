"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChefHat,
  Plus,
  Printer,
  Clock,
  CheckCircle2,
  Flame,
  Utensils,
  Layers,
} from "lucide-react";
import {
  KOT_STATIONS_STORAGE_KEY,
  KOTS_STORAGE_KEY,
  ORDERS_STORAGE_KEY,
  TABLES_STORAGE_KEY,
  readLocal,
  writeLocal,
  type KitchenStation,
  type KitchenOrderTicket,
  type KotStatus,
  type KotLineItem,
  type OrderRecord,
  type OrderType,
  type RestaurantTable,
} from "@/lib/pos-store";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform } from "@/lib/rbac";

const DEFAULT_STATIONS: KitchenStation[] = [
  { id: "STN-HOT", name: "Hot Kitchen", code: "HOT" },
  { id: "STN-BEV", name: "Beverage & Bar", code: "BEV" },
  { id: "STN-BAK", name: "Bakery & Desserts", code: "BAK" },
];

const INITIAL_KOTS: KitchenOrderTicket[] = [
  {
    id: "KOT-1001",
    kotNumber: "KOT-001",
    orderId: "ORD-DEMO-102",
    orderType: "Dine-in",
    tableNumber: "T-02",
    customerName: "Walk-in Guest",
    isIncremental: false,
    status: "New",
    items: [
      {
        id: "KL-1",
        productId: "PRD-101",
        name: "Espresso Latte",
        qty: 2,
        stationId: "STN-BEV",
        stationName: "Beverage & Bar",
        prepNotes: "Less sugar, extra hot",
      },
      {
        id: "KL-2",
        productId: "PRD-102",
        name: "Artisan Croissant",
        qty: 2,
        stationId: "STN-BAK",
        stationName: "Bakery & Desserts",
        prepNotes: "Warm before serving",
      },
    ],
    createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
  },
];

const KOT_STATUSES: KotStatus[] = ["New", "Preparing", "Ready", "Served", "Cancelled"];

export default function KitchenOrderTicketsPage() {
  const { activeTenant, activeRole } = useTenant();
  const canManageKot =
    canPerform(activeRole, "process_pos") || canPerform(activeRole, "manage_inventory");

  const [stations, setStations] = useState<KitchenStation[]>(DEFAULT_STATIONS);
  const [tickets, setTickets] = useState<KitchenOrderTicket[]>(INITIAL_KOTS);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);

  const [statusFilter, setStatusFilter] = useState<KotStatus | "ALL">("ALL");
  const [stationFilter, setStationFilter] = useState<string>("ALL");
  const [selectedTicketId, setSelectedTicketId] = useState<string>("KOT-1001");

  // Generate / Incremental KOT form state
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [orderType, setOrderType] = useState<OrderType>("Dine-in");
  const [tableNumber, setTableNumber] = useState<string>("T-01");
  const [customerName, setCustomerName] = useState<string>("Table Guest");
  const [itemName, setItemName] = useState<string>("");
  const [itemQty, setItemQty] = useState<number>(1);
  const [stationId, setStationId] = useState<string>("STN-HOT");
  const [prepNotes, setPrepNotes] = useState<string>("");
  const [draftItems, setDraftItems] = useState<KotLineItem[]>([]);
  const [newStationName, setNewStationName] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const savedStations = readLocal<KitchenStation[]>(KOT_STATIONS_STORAGE_KEY, DEFAULT_STATIONS);
    const activeStations = savedStations.length > 0 ? savedStations : DEFAULT_STATIONS;
    setStations(activeStations);
    if (!activeStations.some((s) => s.id === stationId)) {
      setStationId(activeStations[0].id);
    }

    const savedTickets = readLocal<KitchenOrderTicket[]>(KOTS_STORAGE_KEY, INITIAL_KOTS);
    const activeTickets = savedTickets.length > 0 ? savedTickets : INITIAL_KOTS;
    setTickets(activeTickets);
    if (activeTickets.length > 0) {
      setSelectedTicketId((prev) =>
        activeTickets.some((t) => t.id === prev) ? prev : activeTickets[0].id
      );
    }

    const savedOrders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
    setOrders(savedOrders);

    const savedTables = readLocal<RestaurantTable[]>(TABLES_STORAGE_KEY, []);
    setTables(savedTables.filter((t) => !t.mergedIntoTableId));
  }, [stationId]);

  const persistTickets = (next: KitchenOrderTicket[]) => {
    setTickets(next);
    writeLocal(KOTS_STORAGE_KEY, next);
  };

  const persistStations = (next: KitchenStation[]) => {
    setStations(next);
    writeLocal(KOT_STATIONS_STORAGE_KEY, next);
  };

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleLoadOrderItems = (ordId: string) => {
    setSelectedOrderId(ordId);
    const found = orders.find((o) => o.id === ordId);
    if (!found) return;
    if (found.orderType) setOrderType(found.orderType);
    if (found.tableNumber) setTableNumber(found.tableNumber);
    if (found.customer) setCustomerName(found.customer);

    if (found.items && found.items.length > 0) {
      const defaultStn = stations[0] || DEFAULT_STATIONS[0];
      setDraftItems(
        found.items.map((it, idx) => ({
          id: `${found.id}-${it.id || idx}-${Date.now().toString().slice(-3)}`,
          productId: it.id || `PRD-${idx + 1}`,
          name: it.name,
          qty: Math.max(1, Number(it.qty) || 1),
          stationId: defaultStn.id,
          stationName: defaultStn.name,
          prepNotes: found.fulfillmentNote || "",
        }))
      );
    }
  };

  const handleAddDraftItem = () => {
    if (!itemName.trim()) return;
    const stn = stations.find((s) => s.id === stationId) || stations[0] || DEFAULT_STATIONS[0];
    const line: KotLineItem = {
      id: `KL-${Date.now().toString().slice(-5)}-${draftItems.length + 1}`,
      productId: `ITEM-${Date.now().toString().slice(-4)}`,
      name: itemName.trim(),
      qty: Math.max(1, Number(itemQty) || 1),
      stationId: stn.id,
      stationName: stn.name,
      prepNotes: prepNotes.trim() || undefined,
    };
    setDraftItems((prev) => [...prev, line]);
    setItemName("");
    setItemQty(1);
    setPrepNotes("");
  };

  const handleCreateKot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageKot) return;

    let finalItems = [...draftItems];
    if (finalItems.length === 0 && itemName.trim()) {
      const stn = stations.find((s) => s.id === stationId) || stations[0] || DEFAULT_STATIONS[0];
      finalItems = [
        {
          id: `KL-${Date.now().toString().slice(-5)}`,
          productId: `ITEM-${Date.now().toString().slice(-4)}`,
          name: itemName.trim(),
          qty: Math.max(1, Number(itemQty) || 1),
          stationId: stn.id,
          stationName: stn.name,
          prepNotes: prepNotes.trim() || undefined,
        },
      ];
    }
    if (finalItems.length === 0) return;

    const targetOrderId =
      selectedOrderId.trim() || `ORD-${Date.now().toString().slice(-5)}`;
    const existingForOrder = tickets.filter((t) => t.orderId === targetOrderId);
    const isIncremental = existingForOrder.length > 0;
    const seq = tickets.length + 1;
    const kotNumber = `KOT-${String(seq).padStart(3, "0")}`;
    const now = new Date().toISOString();

    const newTicket: KitchenOrderTicket = {
      id: `KOT-${Date.now().toString().slice(-6)}`,
      kotNumber,
      orderId: targetOrderId,
      orderType,
      tableNumber: orderType === "Dine-in" ? tableNumber.trim() || "T-01" : undefined,
      customerName: customerName.trim() || "Guest",
      isIncremental,
      status: "New",
      items: finalItems,
      createdAt: now,
      updatedAt: now,
    };

    const nextTickets = [newTicket, ...tickets];
    persistTickets(nextTickets);
    setSelectedTicketId(newTicket.id);
    setDraftItems([]);
    setItemName("");
    setPrepNotes("");
    notify(
      isIncremental
        ? `Additional KOT ${kotNumber} generated for order ${targetOrderId}.`
        : `KOT ${kotNumber} generated for order ${targetOrderId}.`
    );
  };

  const handleStatusUpdate = (ticketId: string, nextStatus: KotStatus) => {
    if (!canManageKot) return;
    const now = new Date().toISOString();
    const next = tickets.map((t) =>
      t.id === ticketId ? { ...t, status: nextStatus, updatedAt: now } : t
    );
    persistTickets(next);
    notify(`Ticket status updated to ${nextStatus}.`);
  };

  const handleAddStation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageKot || !newStationName.trim()) return;
    const clean = newStationName.trim();
    const code = clean
      .split(/\s+/)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("")
      .slice(0, 3) || "STN";
    const created: KitchenStation = {
      id: `STN-${Date.now().toString().slice(-4)}`,
      name: clean,
      code,
    };
    const next = [...stations, created];
    persistStations(next);
    setStationId(created.id);
    setNewStationName("");
    notify(`Kitchen station "${created.name}" added.`);
  };

  const visibleTickets = useMemo(() => {
    return tickets.filter((t) => {
      const statusOk = statusFilter === "ALL" || t.status === statusFilter;
      const stationOk =
        stationFilter === "ALL" ||
        t.items.some((item) => item.stationId === stationFilter);
      return statusOk && stationOk;
    });
  }, [tickets, statusFilter, stationFilter]);

  const selectedTicket = useMemo(
    () =>
      tickets.find((t) => t.id === selectedTicketId) ||
      visibleTickets[0] ||
      tickets[0] ||
      null,
    [tickets, visibleTickets, selectedTicketId]
  );

  const groupItemsByStation = (items: KotLineItem[]) => {
    const map = new Map<string, { stationName: string; items: KotLineItem[] }>();
    for (const item of items) {
      const key = item.stationId || "STN-HOT";
      const current = map.get(key) || {
        stationName: item.stationName || "Kitchen",
        items: [],
      };
      current.items.push(item);
      map.set(key, current);
    }
    return Array.from(map.entries());
  };

  const statusBadge = (status: KotStatus) => {
    switch (status) {
      case "New":
        return "bg-amber-50 text-amber-800 border-amber-200";
      case "Preparing":
        return "bg-sky-50 text-sky-700 border-sky-200";
      case "Ready":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Served":
        return "bg-slate-100 text-slate-700 border-slate-300";
      case "Cancelled":
        return "bg-rose-50 text-rose-700 border-rose-200";
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", ...KOT_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? "bg-[#060D1F] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-slate-500" />
          <select
            value={stationFilter}
            onChange={(e) => setStationFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
          >
            <option value="ALL">All Kitchen Stations</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-xs font-semibold text-cyan-900">
          <CheckCircle2 className="h-4 w-4 text-cyan-600" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: KOT List */}
        <div className="space-y-3 lg:col-span-6">
          {visibleTickets.map((kot) => {
            const grouped = groupItemsByStation(kot.items);
            const isSelected = selectedTicket?.id === kot.id;
            const minsAgo = Math.max(
              0,
              Math.floor((Date.now() - new Date(kot.createdAt).getTime()) / 60000)
            );

            return (
              <div
                key={kot.id}
                onClick={() => setSelectedTicketId(kot.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  isSelected
                    ? "border-cyan-600 bg-cyan-50/20 ring-2 ring-cyan-500/20"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">
                        {kot.kotNumber}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {kot.orderId}
                      </span>
                      {kot.isIncremental && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                          Additional KOT
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      {kot.orderType}
                      {kot.tableNumber ? ` • Table ${kot.tableNumber}` : ""}
                      {kot.customerName ? ` • ${kot.customerName}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3" />
                      {minsAgo}m ago
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusBadge(
                        kot.status
                      )}`}
                    >
                      {kot.status}
                    </span>
                  </div>
                </div>

                {/* Station-Grouped Items */}
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5">
                  {grouped.map(([stnKey, grp]) => (
                    <div key={stnKey} className="rounded-xl bg-slate-50 p-2.5 text-xs">
                      <p className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-cyan-800">
                        <Flame className="h-3 w-3" />
                        {grp.stationName}
                      </p>
                      <ul className="space-y-1">
                        {grp.items.map((item) => (
                          <li key={item.id} className="text-slate-800">
                            <span className="font-bold">
                              {item.qty}x {item.name}
                            </span>
                            {item.prepNotes && (
                              <span className="ml-1.5 text-[11px] italic text-amber-800">
                                — Note: {item.prepNotes}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                {/* Status Actions */}
                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    value={kot.status}
                    disabled={!canManageKot}
                    onChange={(e) =>
                      handleStatusUpdate(kot.id, e.target.value as KotStatus)
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                  >
                    {KOT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTicketId(kot.id);
                      setTimeout(() => window.print(), 60);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print KOT</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Generate / Incremental KOT + Printable KOT Sheet */}
        <div className="space-y-4 lg:col-span-6">
          <form
            onSubmit={handleCreateKot}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-sm"
          >
            <div className="flex items-center gap-2">
              <ChefHat className="h-4 w-4 text-cyan-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Generate KOT / Additional KOT
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Existing Order (Optional)
                </label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => handleLoadOrderItems(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                >
                  <option value="">New / Custom Order Ref</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} ({o.orderType || "POS"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Order ID / Reference
                </label>
                <input
                  type="text"
                  value={selectedOrderId}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  placeholder="e.g. ORD-DEMO-102"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Order Type</label>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as OrderType)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="Dine-in">Dine-in</option>
                  <option value="Takeaway">Takeaway</option>
                  <option value="Pickup">Pickup</option>
                  <option value="Delivery">Delivery</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Table No.</label>
                <input
                  type="text"
                  disabled={orderType !== "Dine-in"}
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder={tables[0]?.tableNumber || "T-01"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 disabled:opacity-50"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Guest</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 border-t border-slate-100 pt-3">
              <div className="col-span-6">
                <label className="mb-1 block font-semibold text-slate-600">Menu Item</label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Peri Peri Fries"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block font-semibold text-slate-600">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={itemQty}
                  onChange={(e) => setItemQty(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs text-slate-900"
                />
              </div>
              <div className="col-span-4">
                <label className="mb-1 block font-semibold text-slate-600">Station</label>
                <select
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs text-slate-900"
                >
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
                placeholder="Special preparation instructions (e.g. extra spicy, no onion)"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={handleAddDraftItem}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                + Line
              </button>
            </div>

            {draftItems.length > 0 && (
              <div className="rounded-xl bg-slate-50 p-2.5">
                <p className="mb-1 text-[11px] font-bold text-slate-700">
                  Queued KOT Lines ({draftItems.length})
                </p>
                <ul className="space-y-1 text-xs">
                  {draftItems.map((d) => (
                    <li key={d.id} className="flex justify-between text-slate-800">
                      <span>
                        {d.qty}x {d.name}{" "}
                        <span className="text-[11px] text-cyan-800">({d.stationName})</span>
                      </span>
                      {d.prepNotes && (
                        <span className="italic text-amber-800">{d.prepNotes}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="submit"
              disabled={!canManageKot}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>Send KOT to Kitchen</span>
            </button>
          </form>

          {/* Printable KOT Preview */}
          {selectedTicket && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-sm print:border-0 print:shadow-none">
              <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {activeTenant?.business_name || "ALVIORA POS"} — KITCHEN TICKET
                  </p>
                  <h4 className="text-base font-extrabold text-slate-900">
                    {selectedTicket.kotNumber}{" "}
                    <span className="font-mono text-xs font-semibold text-slate-600">
                      ({selectedTicket.orderId})
                    </span>
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#060D1F] px-3 py-1.5 text-xs font-semibold text-white print:hidden"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  Type: <strong>{selectedTicket.orderType}</strong>
                  {selectedTicket.tableNumber ? ` • Table ${selectedTicket.tableNumber}` : ""}
                </span>
                <span>
                  Status: <strong>{selectedTicket.status}</strong>
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {groupItemsByStation(selectedTicket.items).map(([stnKey, grp]) => (
                  <div key={stnKey} className="border-t border-slate-100 pt-2">
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-900">
                      <Utensils className="h-3 w-3 text-cyan-600" />
                      {grp.stationName}
                    </p>
                    <div className="mt-1 space-y-1">
                      {grp.items.map((it) => (
                        <div key={it.id} className="pl-2">
                          <div className="font-bold text-slate-900">
                            {it.qty} × {it.name}
                          </div>
                          {it.prepNotes && (
                            <div className="text-[11px] italic text-slate-600">
                              Prep: {it.prepNotes}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Kitchen Station */}
          <form
            onSubmit={handleAddStation}
            className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
          >
            <input
              type="text"
              value={newStationName}
              onChange={(e) => setNewStationName(e.target.value)}
              placeholder="New station (e.g. Grill & Tandoor)"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={!canManageKot || !newStationName.trim()}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              Add Station
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
