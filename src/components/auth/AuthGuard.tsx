"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { useTenant } from "@/components/tenant/TenantProvider";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, isConfigured, isPasswordRecovery } = useAuth();
  const { activeTenant, loading: tenantLoading } = useTenant();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;

    if (!isConfigured) return;

    if (isPasswordRecovery && pathname !== "/auth/reset-password") {
      router.replace("/auth/reset-password");
      return;
    }

    if (!user) {
      const redirectParam = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/auth${redirectParam}`);
      return;
    }

    if (!tenantLoading && !activeTenant && pathname !== "/onboarding") {
      router.replace("/onboarding");
    }
  }, [
    user,
    loading,
    isConfigured,
    isPasswordRecovery,
    activeTenant,
    tenantLoading,
    pathname,
    router,
  ]);

  if (loading || (isConfigured && user && tenantLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1120] text-slate-200">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
          <p className="text-xs tracking-wide text-slate-400">Verifying workspace...</p>
        </div>
      </div>
    );
  }

  if (isConfigured && (!user || !activeTenant)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1120] text-slate-300">
        <p className="text-xs text-slate-400">Redirecting...</p>
      </div>
    );
  }

  return <>{children}</>;
}
