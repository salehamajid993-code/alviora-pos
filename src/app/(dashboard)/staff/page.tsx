"use client";

import React, { useEffect, useState } from "react";
import {
  UserPlus,
  Users,
  Trash2,
  Lock,
  ShieldCheck,
  Clock,
} from "lucide-react";
import { useTenant } from "@/components/tenant/TenantProvider";
import { canPerform, getRoleLabel } from "@/lib/rbac";

export const STAFF_STORAGE_KEY = "alviora_pos_staff_v1";

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  shift: string;
  status: string;
}

const DEFAULT_STAFF: StaffMember[] = [
  {
    id: "STF-01",
    name: "Workspace Owner",
    role: "Owner",
    shift: "Full Day",
    status: "Active",
  },
];

function readStaffLocal(): StaffMember[] {
  if (typeof window === "undefined") return DEFAULT_STAFF;
  try {
    const raw = window.localStorage.getItem(STAFF_STORAGE_KEY);
    if (!raw) return DEFAULT_STAFF;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_STAFF;
  } catch {
    return DEFAULT_STAFF;
  }
}

function writeStaffLocal(list: StaffMember[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export default function StaffManagementPage() {
  const { activeTenant, activeRole } = useTenant();
  const canManageStaff = canPerform(activeRole, "manage_staff");
  const canDelete = canPerform(activeRole, "delete_records");

  const [staffList, setStaffList] = useState<StaffMember[]>(DEFAULT_STAFF);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Cashier");
  const [shift, setShift] = useState("Morning (9 AM - 5 PM)");

  useEffect(() => {
    setStaffList(readStaffLocal());
  }, []);

  const persist = (next: StaffMember[]) => {
    setStaffList(next);
    writeStaffLocal(next);
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStaff || !name.trim()) return;

    const nextId = `STF-${String(staffList.length + 1).padStart(2, "0")}`;
    const newMember: StaffMember = {
      id: nextId,
      name: name.trim(),
      role,
      shift,
      status: "Active",
    };

    persist([...staffList, newMember]);
    setName("");
  };

  const toggleStatus = (id: string) => {
    if (!canManageStaff) return;
    persist(
      staffList.map((m) =>
        m.id === id
          ? { ...m, status: m.status === "Active" ? "Off Duty" : "Active" }
          : m
      )
    );
  };

  const handleDelete = (id: string) => {
    if (!canManageStaff || !canDelete) return;
    persist(staffList.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-6">
      {!canManageStaff && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              View-Only Staff Directory ({getRoleLabel(activeRole)})
            </p>
            <p className="mt-0.5 text-amber-800">
              Only Owners and Managers can add staff members, change shift
              statuses, or remove records.
            </p>
          </div>
        </div>
      )}

      {canManageStaff && (
        <form
          onSubmit={handleAddStaff}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center gap-2">
            <UserPlus className="h-4.5 w-4.5 text-cyan-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Add Team Member ({activeTenant?.business_name || "Workspace"})
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Staff full name"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
            />

            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
            >
              <option value="Manager">Manager</option>
              <option value="Cashier">Cashier</option>
              <option value="Staff">Staff / Kitchen</option>
            </select>

            <input
              type="text"
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              placeholder="Shift timing"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
            />

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#060D1F] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <UserPlus className="h-4 w-4 text-cyan-400" />
              <span>Add Staff</span>
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4.5 w-4.5 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Active Staff & Roles ({staffList.length})
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Your Role: {getRoleLabel(activeRole)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">ID</th>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Shift</th>
                <th className="px-5 py-3">Status</th>
                {canManageStaff && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffList.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                    {member.id}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {member.name}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {member.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {member.shift}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      disabled={!canManageStaff}
                      onClick={() => toggleStatus(member.id)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        member.status === "Active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      } ${canManageStaff ? "cursor-pointer hover:opacity-80" : "cursor-default"}`}
                    >
                      {member.status}
                    </button>
                  </td>
                  {canManageStaff && (
                    <td className="px-5 py-3.5 text-right">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(member.id)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          title="Remove staff"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
