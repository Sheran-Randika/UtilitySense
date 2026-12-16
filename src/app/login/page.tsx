import React from "react";
import type { Metadata } from "next";
import { LoginPage } from "@/views/LoginPage";

export const metadata: Metadata = {
  title: "Sign in or create an account",
  description: "Sign in to UtilitySense or create a free account to start investigating your electricity and water use.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <React.Suspense fallback={null}>
      <LoginPage />
    </React.Suspense>
  );
}
