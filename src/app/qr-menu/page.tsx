import React, { Suspense } from "react";
import QrMenuClient from "@/components/qr/QrMenuClient";

export default function PublicQrMenuPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading QR menu...</div>}>
      <QrMenuClient />
    </Suspense>
  );
}
