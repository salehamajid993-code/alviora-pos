"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTenant } from "@/components/tenant/TenantProvider";
import { BusinessRegistrationScreen } from "@/components/tenant/BusinessRegistrationScreen";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { activeTenant, loading: tenantLoading } = useTenant();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/auth?next=/onboarding");
      return;
    }
    if (!tenantLoading && activeTenant) {
      router.replace("/dashboard");
    }
  }, [user, authLoading, activeTenant, tenantLoading, router]);

  if (authLoading || tenantLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1120] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
          <p className="text-xs text-slate-400">Preparing business setup...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 py-10">
      <BusinessRegistrationScreen
        onComplete={() => {
          router.replace("/dashboard");
        }}
      />
    </div>
  );
}
