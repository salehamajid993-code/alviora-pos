import React, { Suspense } from "react";
import QrMenuClient from "@/components/qr/QrMenuClient";

export function generateStaticParams() {
  return [{ tenantId: "default-cafe" }];
}

export default async function TenantQrMenuPage({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const { tenantId } = await params;
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading restaurant menu...</div>}>
      <QrMenuClient routeTenantId={tenantId} />
    </Suspense>
  );
}
