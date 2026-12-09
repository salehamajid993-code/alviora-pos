"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Tv,
  Clock,
  Volume2,
  VolumeX,
  Flame,
  CheckCircle2,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  KOTS_STORAGE_KEY,
  ORDERS_STORAGE_KEY,
  readLocal,
  writeLocal,
  type KitchenOrderTicket,
  type KotStatus,
  type OrderRecord,
} from "@/lib/pos-store";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform } from "@/lib/rbac";

const KDS_ACTIVE_STATUSES: KotStatus[] = ["New", "Preparing", "Ready"];

export default function KitchenDisplaySystemPage() {
  const { activeTenant, activeRole } = useTenant();
  const canUpdateKitchen =
    canPerform(activeRole, "process_pos") || canPerform(activeRole, "manage_inventory");

  const [tickets, setTickets] = useState<KitchenOrderTicket[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<KotStatus | "ALL_KDS">("ALL_KDS");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const [lastAlertText, setLastAlertText] = useState<string | null>(null);

  const knownTicketIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef<boolean>(false);

  const playChime = () => {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch {
      // ignore autoplay block if user hasn't interacted yet
    }
  };

  const syncKitchenFeed = () => {
    const savedTickets = readLocal<KitchenOrderTicket[]>(KOTS_STORAGE_KEY, []);
    const savedOrders = readLocal<OrderRecord[]>(ORDERS_STORAGE_KEY, []);
    setOrders(savedOrders);

    // Filter to active tenant's orders when tenantId is tagged on the order
    const tenantOrderIds = new Set(
      savedOrders
        .filter((o) => !o.tenantId || !activeTenant?.id || o.tenantId === activeTenant.id)
        .map((o) => o.id)
    );

    const scopedTickets = savedTickets.filter(
      (t) => !activeTenant?.id || tenantOrderIds.has(t.orderId) || t.orderId.startsWith("ORD-DEMO") || !savedOrders.some((o) => o.id === t.orderId)
    );

    if (!initializedRef.current) {
      scopedTickets.forEach((t) => knownTicketIdsRef.current.add(t.id));
      initializedRef.current = true;
    } else {
      const newIncoming = scopedTickets.filter(
        (t) => t.status === "New" && !knownTicketIdsRef.current.has(t.id)
      );
      scopedTickets.forEach((t) => knownTicketIdsRef.current.add(t.id));
      if (newIncoming.length > 0) {
        const latest = newIncoming[0];
        setLastAlertText(`New Kitchen Order: ${latest.kotNumber} (${latest.orderId})`);
        playChime();
      }
    }

    setTickets(scopedTickets);
  };

  useEffect(() => {
    syncKitchenFeed();

    const pollTimer = window.setInterval(() => {
      setNowTick(Date.now());
      syncKitchenFeed();
    }, 3000);

    const onStorage = (e: StorageEvent) => {
      if (e.key === KOTS_STORAGE_KEY || e.key === ORDERS_STORAGE_KEY) {
        syncKitchenFeed();
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener("storage", onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTenant?.id, soundEnabled]);

  const handleTransitionStatus = (ticketId: string, nextStatus: KotStatus) => {
    if (!canUpdateKitchen) return;
    const allSaved = readLocal<KitchenOrderTicket[]>(KOTS_STORAGE_KEY, []);
    const nowIso = new Date().toISOString();
    const updatedAll = allSaved.map((t) =>
      t.id === ticketId ? { ...t, status: nextStatus, updatedAt: nowIso } : t
    );
    writeLocal(KOTS_STORAGE_KEY, updatedAll);
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status: nextStatus, updatedAt: nowIso } : t))
    );
  };

  const kdsTickets = useMemo(() => {
    return tickets
      .filter((t) => {
        if (statusFilter === "ALL_KDS") {
          return KDS_ACTIVE_STATUSES.includes(t.status);
        }
        return t.status === statusFilter;
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [tickets, statusFilter]);

  const formatElapsed = (iso: string) => {
    const diffSec = Math.max(0, Math.floor((nowTick - new Date(iso).getTime()) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${String(secs).padStart(2, "0")}s`;
  };

  const getIdentifierLabel = (kot: KitchenOrderTicket) => {
    if (kot.orderType === "Dine-in" && kot.tableNumber) {
      return `Table ${kot.tableNumber}`;
    }
    const matchingOrder = orders.find((o) => o.id === kot.orderId);
    if (matchingOrder?.fulfillmentNote) {
      return `${kot.orderType} • ${matchingOrder.fulfillmentNote}`;
    }
    return kot.orderType || "Takeaway";
  };

  const cardTone = (status: KotStatus) => {
    if (status === "New") return "border-amber-400/70 bg-amber-50/40";
    if (status === "Preparing") return "border-sky-400/70 bg-sky-50/40";
    return "border-emerald-400/70 bg-emerald-50/40";
  };

  const badgeTone = (status: KotStatus) => {
    if (status === "New") return "bg-amber-100 text-amber-900 border-amber-300";
    if (status === "Preparing") return "bg-sky-100 text-sky-900 border-sky-300";
    return "bg-emerald-100 text-emerald-900 border-emerald-300";
  };

  return (
    <div className="space-y-5">
      {/* KDS Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#060D1F] text-cyan-400">
            <Tv className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Kitchen Display System (KDS)
            </h2>
            <p className="text-[11px] text-slate-500">
              Tenant: {activeTenant?.business_name || "Active Workspace"} • Live Queue:{" "}
              {kdsTickets.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["ALL_KDS", "New", "Preparing", "Ready"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? "bg-[#060D1F] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {st === "ALL_KDS" ? "Active Queue" : st}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Sound On</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                <span>Muted</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setNowTick(Date.now());
              syncKitchenFeed();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {lastAlertText && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950">
          <span>🔔 {lastAlertText}</span>
          <button
            type="button"
            onClick={() => setLastAlertText(null)}
            className="text-[11px] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Live KDS Order Cards */}
      {kdsTickets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          No kitchen tickets in this queue view. New KOTs created from Orders or KOT Screen will appear here live.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kdsTickets.map((kot) => {
            const elapsed = formatElapsed(kot.createdAt);
            const isUrgent =
              kot.status !== "Ready" &&
              (nowTick - new Date(kot.createdAt).getTime()) / 60000 >= 10;

            return (
              <div
                key={kot.id}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 shadow-sm transition ${cardTone(
                  kot.status
                )}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-black text-slate-950">
                          {kot.orderId}
                        </span>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 border border-slate-200">
                          {kot.kotNumber}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-cyan-900">
                        {getIdentifierLabel(kot)}
                      </p>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${badgeTone(
                        kot.status
                      )}`}
                    >
                      {kot.status}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        isUrgent ? "text-rose-700" : "text-slate-600"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Received {elapsed} ago
                    </span>
                    {kot.customerName && (
                      <span className="text-[11px] font-medium text-slate-600">
                        {kot.customerName}
                      </span>
                    )}
                  </div>

                  {/* Items & Prep Instructions */}
                  <ul className="mt-3 space-y-2 rounded-xl bg-white/90 p-3 text-xs border border-slate-200/70">
                    {kot.items.map((item) => (
                      <li key={item.id} className="border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            {item.qty}× {item.name}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {item.stationName}
                          </span>
                        </div>
                        {item.prepNotes && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                            <Flame className="h-3 w-3 text-amber-600" />
                            <span>{item.prepNotes}</span>
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Status Transition Controls: New -> Preparing -> Ready */}
                <div className="mt-4 grid grid-cols-3 gap-1.5 pt-2">
                  <button
                    type="button"
                    disabled={!canUpdateKitchen || kot.status === "New"}
                    onClick={() => handleTransitionStatus(kot.id, "New")}
                    className={`rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      kot.status === "New"
                        ? "bg-amber-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    }`}
                  >
                    New
                  </button>
                  <button
                    type="button"
                    disabled={!canUpdateKitchen || kot.status === "Preparing"}
                    onClick={() => handleTransitionStatus(kot.id, "Preparing")}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      kot.status === "Preparing"
                        ? "bg-sky-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    }`}
                  >
                    <Play className="h-3 w-3" />
                    <span>Preparing</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canUpdateKitchen || kot.status === "Ready"}
                    onClick={() => handleTransitionStatus(kot.id, "Ready")}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      kot.status === "Ready"
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Ready</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
