"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function NotFound() {
  const router = useRouter();

  React.useEffect(() => {
    router.replace("/");
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center bg-background text-foreground">
      <p className="text-sm text-muted-foreground">
        Page not found - returning to UtilitySense...
      </p>
      <Link href="/" className="text-sm font-medium text-emerald-600 underline">
        Go to Home
      </Link>
    </div>
  );
}
