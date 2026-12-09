"use client";

import React, { useState, useEffect } from "react";
import { Building2, MapPin, Phone, Mail, Store, ArrowRight, CheckCircle2 } from "lucide-react";
import {
  useTenant,
  type BusinessType,
} from "@/components/tenant/TenantProvider";
import { useAuth } from "@/components/auth/AuthProvider";

const BUSINESS_TYPES: BusinessType[] = [
  "Restaurant",
  "Cafe",
  "Retail Shop",
  "Bakery",
  "Salon",
  "Other",
];

const COUNTRY_CURRENCY_OPTIONS = [
  { country: "India", currency: "₹", label: "India (₹ INR)" },
  { country: "United Kingdom", currency: "£", label: "United Kingdom (£ GBP)" },
  { country: "Canada", currency: "CA$", label: "Canada (CA$ CAD)" },
  { country: "United States", currency: "$", label: "United States ($ USD)" },
  { country: "European Union", currency: "€", label: "Europe (€ EUR)" },
  { country: "Japan", currency: "¥", label: "Japan (¥ JPY)" },
  { country: "UAE", currency: "AED ", label: "UAE (AED)" },
];

interface BusinessRegistrationScreenProps {
  onComplete?: () => void;
  title?: string;
  subtitle?: string;
}

export function BusinessRegistrationScreen({
  onComplete,
  title = "Register Your Business Workspace",
  subtitle = "Set up your store profile, business category, contact info, and default currency.",
}: BusinessRegistrationScreenProps) {
  const { user } = useAuth();
  const { registerBusiness } = useTenant();

  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("Cafe");
  const [outletName, setOutletName] = useState("Main Outlet");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [countryIndex, setCountryIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [user?.email, contactEmail]);

  const selectedLocation =
    COUNTRY_CURRENCY_OPTIONS[countryIndex] || COUNTRY_CURRENCY_OPTIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!businessName.trim()) {
      setErrorMsg("Please enter your business name.");
      return;
    }

    setSubmitting(true);
    const res = await registerBusiness({
      businessName,
      businessType,
      outletName,
      contactEmail,
      contactPhone,
      country: selectedLocation.country,
      currency: selectedLocation.currency,
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || "Could not register business.");
      return;
    }

    setSuccessMsg(`"${res.tenant?.business_name}" workspace created!`);
    if (onComplete) {
      onComplete();
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/95 p-6 text-slate-100 shadow-2xl sm:p-8">
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold text-cyan-300">
          <Store className="h-3.5 w-3.5" />
          Business Setup
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
          {title}
        </h1>
        <p className="mt-1 text-xs text-slate-400 sm:text-sm">{subtitle}</p>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Business Name *
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g., Alviora Cafe & Roastery"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Business Type *
            </label>
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
            >
              {BUSINESS_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Primary Outlet Name
            </label>
            <input
              type="text"
              value={outletName}
              onChange={(e) => setOutletName(e.target.value)}
              placeholder="Main Outlet"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Country & Currency *
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <select
                value={countryIndex}
                onChange={(e) => setCountryIndex(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pr-3 pl-9 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {COUNTRY_CURRENCY_OPTIONS.map((opt, idx) => (
                  <option key={opt.country} value={idx}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Contact Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contact@business.com"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Contact Phone
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{submitting ? "Creating Workspace..." : "Create Business Workspace"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
