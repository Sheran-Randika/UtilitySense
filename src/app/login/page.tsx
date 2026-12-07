"use client";

import React from "react";
import { LoginPage } from "@/views/LoginPage";

export default function Page() {
  return (
    <React.Suspense fallback={null}>
      <LoginPage />
    </React.Suspense>
  );
}
