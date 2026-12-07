"use client";

import React from "react";
import { RequireAuth } from "@/components/providers/AppBootProvider";
import { AppLayout } from "@/layouts/AppLayout";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <AppLayout>
        <React.Suspense
          fallback={
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading page...
            </div>
          }
        >
          {children}
        </React.Suspense>
      </AppLayout>
    </RequireAuth>
  );
}
