"use client";

import { Suspense } from "react";
import { InvestigationPage } from "@/views/InvestigationPage";
import { SkeletonCard } from "@/components/shared/CommonUI";

export default function Page() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <InvestigationPage />
    </Suspense>
  );
}
