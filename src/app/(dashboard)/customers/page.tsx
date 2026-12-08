"use client";

import React, { useEffect, useState } from "react";
import { Users, Plus, Trash2 } from "lucide-react";

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  visits: number;
  totalSpent: number;
}

export const CUSTOMERS_STORAGE_KEY = "alviora_pos_customers_v1";

const defaultCustomers: CustomerRecord[] = [
  {
    id: "CUS-101",
    name: "Walk-in Guest",
    phone: "—",
    visits: 1,
    totalSpent: 410,
  },
];

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
      if (saved) {
        setCustomers(JSON.parse(saved));
      } else {
        setCustomers(defaultCustomers);
        localStorage.setItem(
          CUSTOMERS_STORAGE_KEY,
          JSON.stringify(defaultCustomers)
        );
      }
    } catch {
      setCustomers(defaultCustomers);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
    } catch {
      // ignore storage errors
    }
  }, [customers, loaded]);

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newCustomer: CustomerRecord = {
      id: `CUS-${String(Date.now()).slice(-4)}`,
      name: name.trim(),
      phone: phone.trim() || "—",
      visits: 0,
      totalSpent: 0,
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    setName("");
    setPhone("");
  };

  const handleDelete = (id: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">Add Customer</h2>
        </div>

        <form onSubmit={handleAddCustomer} className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <input
            type="text"
            placeholder="Customer name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Phone number (optional)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Add Customer</span>
          </button>
        </form>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">
            Customers Directory ({customers.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">ID</th>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Visits</th>
                <th className="px-5 py-3">Total Spent</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                    {c.id}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {c.name}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{c.phone}</td>
                  <td className="px-5 py-3.5 text-slate-600">{c.visits}</td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    ₹{c.totalSpent}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      aria-label={`Delete ${c.name}`}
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
