import React from "react";
import { VerifyEmailPage } from "@/views/VerifyEmailPage";

export default function VerifyEmailRoutePage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground text-sm">
          Loading verification...
        </div>
      }
    >
      <VerifyEmailPage />
    </React.Suspense>
  );
}
