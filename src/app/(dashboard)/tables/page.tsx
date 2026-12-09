"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  UtensilsCrossed,
  Plus,
  Layers,
  Users,
  ArrowRightLeft,
  Merge,
  Receipt,
  Edit3,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import {
  FLOORS_STORAGE_KEY,
  TABLES_STORAGE_KEY,
  ORDERS_STORAGE_KEY,
  readLocal,
  writeLocal,
  type RestaurantFloor,
  type RestaurantTable,
  type TableStatus,
  type OrderRecord,
} from "@/lib/pos-store";
import { calculateBilling, formatMoney } from "@/lib/pos-billing";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  type BusinessSettingsData,
} from "@/app/(dashboard)/settings/page";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform } from "@/lib/rbac";

const DEFAULT_FLOORS: RestaurantFloor[] = [
  { id: "FLR-1", name: "Main Dining", description: "Ground floor indoor tables" },
  { id: "FLR-2", name: "Cafe Patio", description: "Semi-open seating & high tables" },
];

const DEFAULT_TABLES: RestaurantTable[] = [
  {
    id: "TBL-01",
    tableNumber: "T-01",
    name: "Window Booth 1",
    floorId: "FLR-1",
    seats: 4,
    status: "Available",
    assignedOrderId: null,
    mergedIntoTableId: null,
    mergedTableIds: [],
    currentBillItems: [],
    updatedAt: new Date().toISOString(),
  },
  {
    id: "TBL-02",
    tableNumber: "T-02",
    name: "Center Table",
    floorId: "FLR-1",
    seats: 6,
    status: "Occupied",
    assignedOrderId: "ORD-DEMO-102",
    mergedIntoTableId: null,
    mergedTableIds: [],
    currentBillItems: [
      { id: "PRD-101", name: "Espresso Latte", price: 140, qty: 2 },
      { id: "PRD-102", name: "Artisan Croissant", price: 120, qty: 2 },
    ],
    updatedAt: new Date().toISOString(),
  },
  {
    id: "TBL-03",
    tableNumber: "T-03",
    name: "Corner Lounge",
    floorId: "FLR-2",
    seats: 2,
    status: "Reserved",
    reservedFor: "Aarav (8:00 PM)",
    assignedOrderId: null,
    mergedIntoTableId: null,
    mergedTableIds: [],
    currentBillItems: [],
    updatedAt: new Date().toISOString(),
  },
];

export default function RestaurantTablesPage() {
  const { activeTenant, activeRole } = useTenant();
  const canManageTables =
    canPerform(activeRole, "manage_inventory") || canPerform(activeRole, "process_pos");
  const canMergeTables = activeRole === "owner" || activeRole === "manager";

  const [floors, setFloors] = useState<RestaurantFloor[]>(DEFAULT_FLOORS);
  const [tables, setTables] = useState<RestaurantTable[]>(DEFAULT_TABLES);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettingsData>(defaultSettings);

  const [selectedFloorId, setSelectedFloorId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<TableStatus | "ALL">("ALL");
  const [selectedTableId, setSelectedTableId] = useState<string>("TBL-02");

  const [newFloorName, setNewFloorName] = useState<string>("");
  const [newFloorDesc, setNewFloorDesc] = useState<string>("");

  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [tableNumber, setTableNumber] = useState<string>("");
  const [tableName, setTableName] = useState<string>("");
  const [tableFloorId, setTableFloorId] = useState<string>("FLR-1");
  const [tableSeats, setTableSeats] = useState<number>(4);
  const [tableStatus, setTableStatus] = useState<TableStatus>("Available");
  const [reservedFor, setReservedFor] = useState<string>("");

  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [mergeTargetId, setMergeTargetId] = useState<string>("");
  const [assignOrderId, setAssignOrderId] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const savedFloors = readLocal<RestaurantFloor[]>(FLOORS_STORAGE_KEY, DEFAULT_FLOORS);
    const activeFloors = savedFloors.length > 0 ? savedFloors : DEFAULT_FLOORS;
    setFloors(activeFloors);
    if (!activeFloors.some((f) => f.id === tableFloorId)) {
      setTableFloorId(activeFloors[0].id);
    }

    const savedTables = readLocal<RestaurantTable[]>(TABLES_STORAGE_KEY, DEFAULT_TABLES);
    const activeTables = savedTables.length > 0 ? savedTables : DEFAULT_TABLES;
    setTables(activeTables);

    const savedOrders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
    setOrders(savedOrders);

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
          receiptFooter: activeTenant.receipt_footer || defaultSettings.receiptFooter,
        });
      }
    } catch {
      // ignore storage read error
    }
  }, [activeTenant, tableFloorId]);

  const persistTables = (next: RestaurantTable[]) => {
    setTables(next);
    writeLocal(TABLES_STORAGE_KEY, next);
  };

  const persistFloors = (next: RestaurantFloor[]) => {
    setFloors(next);
    writeLocal(FLOORS_STORAGE_KEY, next);
  };

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const currency = settings.currency || "₹";

  const activeTables = useMemo(
    () => tables.filter((t) => !t.mergedIntoTableId),
    [tables]
  );

  const visibleTables = useMemo(() => {
    return activeTables.filter((t) => {
      const floorOk = selectedFloorId === "ALL" || t.floorId === selectedFloorId;
      const statusOk = statusFilter === "ALL" || t.status === statusFilter;
      return floorOk && statusOk;
    });
  }, [activeTables, selectedFloorId, statusFilter]);

  const selectedTable = useMemo(
    () => activeTables.find((t) => t.id === selectedTableId) || activeTables[0] || null,
    [activeTables, selectedTableId]
  );

  const getTableBillSummary = (tbl: RestaurantTable) => {
    const ownItems = tbl.currentBillItems || [];
    const mergedItems = (tbl.mergedTableIds || []).flatMap((childId) => {
      const child = tables.find((x) => x.id === childId);
      return child?.currentBillItems || [];
    });
    const combined = [...ownItems, ...mergedItems];
    return calculateBilling({
      items: combined,
      orderDiscount: { type: "percent", value: 0 },
      taxRatePercent: settings.gstRate ?? 0,
      taxMode: "exclusive",
    });
  };

  const occupancyStats = useMemo(() => {
    const total = activeTables.length;
    const available = activeTables.filter((t) => t.status === "Available").length;
    const occupied = activeTables.filter((t) => t.status === "Occupied").length;
    const reserved = activeTables.filter((t) => t.status === "Reserved").length;
    const openBillTotal = activeTables.reduce(
      (sum, t) => sum + getTableBillSummary(t).grandTotal,
      0
    );
    return { total, available, occupied, reserved, openBillTotal };
  }, [activeTables, settings.gstRate, tables]);

  const handleAddFloor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTables || !newFloorName.trim()) return;
    const created: RestaurantFloor = {
      id: `FLR-${Date.now().toString().slice(-5)}`,
      name: newFloorName.trim(),
      description: newFloorDesc.trim() || undefined,
    };
    const next = [...floors, created];
    persistFloors(next);
    setTableFloorId(created.id);
    setNewFloorName("");
    setNewFloorDesc("");
    notify(`Floor "${created.name}" added.`);
  };

  const resetTableForm = () => {
    setEditingTableId(null);
    setTableNumber("");
    setTableName("");
    setTableSeats(4);
    setTableStatus("Available");
    setReservedFor("");
  };

  const handleSaveTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTables || !tableNumber.trim() || !tableName.trim()) return;

    if (editingTableId) {
      const next = tables.map((t) =>
        t.id === editingTableId
          ? {
              ...t,
              tableNumber: tableNumber.trim(),
              name: tableName.trim(),
              floorId: tableFloorId,
              seats: Math.max(1, Number(tableSeats) || 1),
              status: tableStatus,
              reservedFor:
                tableStatus === "Reserved"
                  ? reservedFor.trim() || "Reserved Guest"
                  : undefined,
              updatedAt: new Date().toISOString(),
            }
          : t
      );
      persistTables(next);
      notify(`Updated table ${tableNumber.trim()}.`);
      resetTableForm();
      return;
    }

    const created: RestaurantTable = {
      id: `TBL-${Date.now().toString().slice(-5)}`,
      tableNumber: tableNumber.trim(),
      name: tableName.trim(),
      floorId: tableFloorId,
      seats: Math.max(1, Number(tableSeats) || 1),
      status: tableStatus,
      reservedFor:
        tableStatus === "Reserved" ? reservedFor.trim() || "Reserved Guest" : undefined,
      assignedOrderId: null,
      mergedIntoTableId: null,
      mergedTableIds: [],
      currentBillItems: [],
      updatedAt: new Date().toISOString(),
    };
    persistTables([...tables, created]);
    setSelectedTableId(created.id);
    notify(`Table ${created.tableNumber} created.`);
    resetTableForm();
  };

  const startEditTable = (tbl: RestaurantTable) => {
    setEditingTableId(tbl.id);
    setTableNumber(tbl.tableNumber);
    setTableName(tbl.name);
    setTableFloorId(tbl.floorId);
    setTableSeats(tbl.seats);
    setTableStatus(tbl.status);
    setReservedFor(tbl.reservedFor || "");
  };

  const handleQuickStatusChange = (tblId: string, nextStatus: TableStatus) => {
    if (!canManageTables) return;
    const next = tables.map((t) => {
      if (t.id !== tblId) return t;
      return {
        ...t,
        status: nextStatus,
        assignedOrderId: nextStatus === "Available" ? null : t.assignedOrderId,
        currentBillItems: nextStatus === "Available" ? [] : t.currentBillItems,
        updatedAt: new Date().toISOString(),
      };
    });
    persistTables(next);
    notify(`Table status updated to ${nextStatus}.`);
  };

  const handleAssignOrder = () => {
    if (!canManageTables || !selectedTable) return;
    const matchingOrder = orders.find((o) => o.id === assignOrderId);
    const orderRef = matchingOrder
      ? matchingOrder.id
      : assignOrderId.trim() || `ORD-${Date.now().toString().slice(-5)}`;
    const seededItems =
      matchingOrder?.items && matchingOrder.items.length > 0
        ? matchingOrder.items.map((i) => ({
            id: i.id,
            name: i.name,
            price: i.price,
            qty: i.qty,
          }))
        : selectedTable.currentBillItems && selectedTable.currentBillItems.length > 0
        ? selectedTable.currentBillItems
        : [{ id: "PRD-101", name: "Espresso Latte", price: 140, qty: 1 }];

    const next = tables.map((t) =>
      t.id === selectedTable.id
        ? {
            ...t,
            status: "Occupied" as TableStatus,
            assignedOrderId: orderRef,
            currentBillItems: seededItems,
            updatedAt: new Date().toISOString(),
          }
        : t
    );
    persistTables(next);
    setAssignOrderId("");
    notify(`Assigned ${orderRef} to ${selectedTable.tableNumber}.`);
  };

  const handleTransferOrder = () => {
    if (
      !canManageTables ||
      !selectedTable ||
      !transferTargetId ||
      selectedTable.id === transferTargetId
    ) {
      return;
    }
    const sourceItems = selectedTable.currentBillItems || [];
    const sourceOrderId = selectedTable.assignedOrderId;

    const next = tables.map((t) => {
      if (t.id === selectedTable.id) {
        return {
          ...t,
          status: "Available" as TableStatus,
          assignedOrderId: null,
          currentBillItems: [],
          updatedAt: new Date().toISOString(),
        };
      }
      if (t.id === transferTargetId) {
        return {
          ...t,
          status: "Occupied" as TableStatus,
          assignedOrderId:
            sourceOrderId || t.assignedOrderId || `ORD-${Date.now().toString().slice(-4)}`,
          currentBillItems: [...(t.currentBillItems || []), ...sourceItems],
          updatedAt: new Date().toISOString(),
        };
      }
      return t;
    });

    persistTables(next);
    setSelectedTableId(transferTargetId);
    setTransferTargetId("");
    notify("Order transferred to target table.");
  };

  const handleMergeTable = () => {
    if (
      !canMergeTables ||
      !selectedTable ||
      !mergeTargetId ||
      selectedTable.id === mergeTargetId
    ) {
      return;
    }
    const next = tables.map((t) => {
      if (t.id === selectedTable.id) {
        const existingMerged = t.mergedTableIds || [];
        return {
          ...t,
          status: "Occupied" as TableStatus,
          mergedTableIds: existingMerged.includes(mergeTargetId)
            ? existingMerged
            : [...existingMerged, mergeTargetId],
          updatedAt: new Date().toISOString(),
        };
      }
      if (t.id === mergeTargetId) {
        return {
          ...t,
          mergedIntoTableId: selectedTable.id,
          updatedAt: new Date().toISOString(),
        };
      }
      return t;
    });

    persistTables(next);
    setMergeTargetId("");
    notify("Tables merged for combined billing.");
  };

  const statusBadge = (status: TableStatus) => {
    if (status === "Available")
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (status === "Occupied") return "bg-amber-50 text-amber-800 border-amber-200";
    return "bg-sky-50 text-sky-700 border-sky-200";
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500">Active Tables</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {occupancyStats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-emerald-700">Available</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700">
            {occupancyStats.available}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-amber-700">Occupied</p>
          <p className="mt-1 text-xl font-extrabold text-amber-700">
            {occupancyStats.occupied}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold text-sky-700">Reserved</p>
          <p className="mt-1 text-xl font-extrabold text-sky-700">
            {occupancyStats.reserved}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <p className="text-[11px] font-semibold text-slate-500">Open Table Bills</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {formatMoney(occupancyStats.openBillTotal, currency)}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-xs font-semibold text-cyan-900">
          <CheckCircle2 className="h-4 w-4 text-cyan-600" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedFloorId("ALL")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    selectedFloorId === "ALL"
                      ? "bg-[#060D1F] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  All Floors
                </button>
                {floors.map((fl) => (
                  <button
                    key={fl.id}
                    type="button"
                    onClick={() => setSelectedFloorId(fl.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      selectedFloorId === fl.id
                        ? "bg-[#060D1F] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {fl.name}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["ALL", "Available", "Occupied", "Reserved"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      statusFilter === st
                        ? "bg-cyan-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleTables.map((tbl) => {
              const floor = floors.find((f) => f.id === tbl.floorId);
              const bill = getTableBillSummary(tbl);
              const isSelected = selectedTable?.id === tbl.id;

              return (
                <div
                  key={tbl.id}
                  onClick={() => setSelectedTableId(tbl.id)}
                  className={`cursor-pointer rounded-2xl border p-4 transition ${
                    isSelected
                      ? "border-cyan-600 bg-cyan-50/30 ring-2 ring-cyan-500/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-base font-extrabold text-slate-900">
                        {tbl.tableNumber}
                      </span>
                      <p className="text-xs font-semibold text-slate-700">{tbl.name}</p>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge(
                        tbl.status
                      )}`}
                    >
                      {tbl.status}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" />
                      {floor?.name || "Floor"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {tbl.seats} seats
                    </span>
                  </div>

                  {tbl.reservedFor && tbl.status === "Reserved" && (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-sky-700">
                      <Clock className="h-3 w-3" />
                      {tbl.reservedFor}
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="font-mono text-[11px] text-slate-500">
                      {tbl.assignedOrderId || "No active order"}
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatMoney(bill.grandTotal, currency)}
                    </span>
                  </div>

                  <div
                    className="mt-2.5 flex items-center justify-between gap-1 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={tbl.status}
                      disabled={!canManageTables}
                      onChange={(e) =>
                        handleQuickStatusChange(tbl.id, e.target.value as TableStatus)
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      <option value="Available">Available</option>
                      <option value="Occupied">Occupied</option>
                      <option value="Reserved">Reserved</option>
                    </select>

                    <button
                      type="button"
                      disabled={!canManageTables}
                      onClick={() => startEditTable(tbl)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {selectedTable && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-cyan-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    {selectedTable.tableNumber} • {selectedTable.name}
                  </h3>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusBadge(
                    selectedTable.status
                  )}`}
                >
                  {selectedTable.status}
                </span>
              </div>

              {(() => {
                const bill = getTableBillSummary(selectedTable);
                return (
                  <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between font-semibold text-slate-700">
                      <span>Order Ref: {selectedTable.assignedOrderId || "None"}</span>
                      <span>
                        Tax ({settings.gstRate ?? 0}%):{" "}
                        {formatMoney(bill.taxAmount, currency)}
                      </span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
                      <span>Current Table Bill</span>
                      <span>{formatMoney(bill.grandTotal, currency)}</span>
                    </div>
                  </div>
                );
              })()}

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <label className="block font-semibold text-slate-700">
                  Assign Order to Table
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={assignOrderId}
                    onChange={(e) => setAssignOrderId(e.target.value)}
                    placeholder={orders[0]?.id || "Order ID (e.g. INV-102401)"}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={!canManageTables}
                    onClick={handleAssignOrder}
                    className="rounded-xl bg-[#060D1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    Assign
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <label className="flex items-center gap-1 font-semibold text-slate-700">
                  <ArrowRightLeft className="h-3.5 w-3.5 text-cyan-600" />
                  <span>Transfer Order to Another Table</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={transferTargetId}
                    onChange={(e) => setTransferTargetId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="">Select destination table...</option>
                    {activeTables
                      .filter((t) => t.id !== selectedTable.id)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.tableNumber} ({t.name}) — {t.status}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!canManageTables || !transferTargetId}
                    onClick={handleTransferOrder}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Transfer
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <label className="flex items-center justify-between font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1">
                    <Merge className="h-3.5 w-3.5 text-cyan-600" />
                    <span>Merge Table Bill</span>
                  </span>
                  {!canMergeTables && (
                    <span className="text-[10px] font-medium text-amber-700">
                      Owner/Manager only
                    </span>
                  )}
                </label>
                <div className="flex gap-2">
                  <select
                    value={mergeTargetId}
                    onChange={(e) => setMergeTargetId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="">Select table to merge...</option>
                    {activeTables
                      .filter((t) => t.id !== selectedTable.id)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.tableNumber} ({t.name})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!canMergeTables || !mergeTargetId}
                    onClick={handleMergeTable}
                    className="rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-40"
                  >
                    Merge
                  </button>
                </div>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSaveTable}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UtensilsCrossed className="h-4 w-4 text-cyan-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingTableId ? "Edit Table" : "Add New Table"}
                </h3>
              </div>
              {editingTableId && (
                <button
                  type="button"
                  onClick={resetTableForm}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Table No.
                </label>
                <input
                  type="text"
                  required
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="T-04"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Table Name
                </label>
                <input
                  type="text"
                  required
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Garden Deck"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Floor</label>
                <select
                  value={tableFloorId}
                  onChange={(e) => setTableFloorId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                >
                  {floors.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Seats</label>
                <input
                  type="number"
                  min={1}
                  value={tableSeats}
                  onChange={(e) => setTableSeats(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Status</label>
                <select
                  value={tableStatus}
                  onChange={(e) => setTableStatus(e.target.value as TableStatus)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="Available">Available</option>
                  <option value="Occupied">Occupied</option>
                  <option value="Reserved">Reserved</option>
                </select>
              </div>
            </div>

            {tableStatus === "Reserved" && (
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Reservation Note / Guest
                </label>
                <input
                  type="text"
                  value={reservedFor}
                  onChange={(e) => setReservedFor(e.target.value)}
                  placeholder="e.g. Riya — 7:30 PM"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={!canManageTables}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>{editingTableId ? "Update Table" : "Save Table"}</span>
            </button>
          </form>

          <form
            onSubmit={handleAddFloor}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-sm"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-600" />
              <h3 className="text-sm font-bold text-slate-900">Add Floor / Section</h3>
            </div>
            <input
              type="text"
              value={newFloorName}
              onChange={(e) => setNewFloorName(e.target.value)}
              placeholder="Floor name (e.g. Rooftop Lounge)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            />
            <input
              type="text"
              value={newFloorDesc}
              onChange={(e) => setNewFloorDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={!canManageTables || !newFloorName.trim()}
              className="w-full rounded-xl border border-slate-200 bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              Add Floor
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
