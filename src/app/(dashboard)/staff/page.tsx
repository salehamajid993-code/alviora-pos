"use client";

import React, { useEffect, useState } from "react";
import { UserCog, Plus, Trash2 } from "lucide-react";

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  shift: string;
  status: "Active" | "Off Duty";
}

export const STAFF_STORAGE_KEY = "alviora_pos_staff_v1";

const defaultStaff: StaffMember[] = [
  {
    id: "STF-01",
    name: "Aarav Sen",
    role: "Store Manager",
    shift: "Morning (9 AM - 5 PM)",
    status: "Active",
  },
  {
    id: "STF-02",
    name: "Riya Das",
    role: "Billing Cashier",
    shift: "Evening (2 PM - 10 PM)",
    status: "Active",
  },
];

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Billing Cashier");
  const [shift, setShift] = useState("Morning (9 AM - 5 PM)");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STAFF_STORAGE_KEY);
      if (saved) {
        setStaff(JSON.parse(saved));
      } else {
        setStaff(defaultStaff);
        localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(defaultStaff));
      }
    } catch {
      setStaff(defaultStaff);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(staff));
    } catch {
      // ignore storage errors
    }
  }, [staff, loaded]);

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newMember: StaffMember = {
      id: `STF-${String(Date.now()).slice(-3)}`,
      name: name.trim(),
      role,
      shift,
      status: "Active",
    };

    setStaff((prev) => [newMember, ...prev]);
    setName("");
  };

  const toggleStatus = (id: string) => {
    setStaff((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, status: m.status === "Active" ? "Off Duty" : "Active" }
          : m
      )
    );
  };

  const handleDelete = (id: string) => {
    setStaff((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <UserCog className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">Add Staff Member</h2>
        </div>

        <form
          onSubmit={handleAddStaff}
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input
            type="text"
            placeholder="Staff full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />

          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          >
            <option value="Store Manager">Store Manager</option>
            <option value="Billing Cashier">Billing Cashier</option>
            <option value="Floor Server">Floor Server</option>
            <option value="Inventory Lead">Inventory Lead</option>
          </select>

          <select
            value={shift}
            onChange={(e) => setShift(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          >
            <option value="Morning (9 AM - 5 PM)">Morning (9 AM - 5 PM)</option>
            <option value="Evening (2 PM - 10 PM)">Evening (2 PM - 10 PM)</option>
            <option value="Full Day">Full Day</option>
          </select>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Add Staff</span>
          </button>
        </form>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">
            Team Members ({staff.length})
          </h3>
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
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                    {member.id}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {member.name}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{member.role}</td>
                  <td className="px-5 py-3.5 text-slate-600">{member.shift}</td>
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleStatus(member.id)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                        member.status === "Active"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                          : "bg-slate-100 text-slate-600 ring-slate-300/60"
                      }`}
                    >
                      {member.status}
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(member.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      aria-label={`Delete ${member.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
