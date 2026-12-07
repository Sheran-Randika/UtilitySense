"use client";

import { RequireAuth } from "@/components/providers/AppBootProvider";
import { OnboardingPage } from "@/views/OnboardingPage";

export default function Page() {
  return (
    <RequireAuth>
      <OnboardingPage />
    </RequireAuth>
  );
}
