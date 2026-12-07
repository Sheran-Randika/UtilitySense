"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  /** "full" renders emblem + UtilitySense wordmark (auto-swaps light/dark). "mark" renders square emblem only. */
  variant?: "full" | "mark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const FULL_SIZE_CLASSES = {
  sm: "h-7",
  md: "h-8 sm:h-9",
  lg: "h-9 sm:h-10",
} as const;

const MARK_SIZE_CLASSES = {
  sm: "h-7 w-7",
  md: "h-8 w-8 sm:h-9 sm:w-9",
  lg: "h-11 w-11 sm:h-12 sm:w-12",
} as const;

export function BrandLogo({
  variant = "full",
  size = "md",
  className,
}: BrandLogoProps) {
  if (variant === "mark") {
    return (
      <img
        src="/icons/logo-mark.png"
        alt="UtilitySense"
        width={64}
        height={64}
        decoding="async"
        className={cn(
          "object-contain select-none shrink-0",
          MARK_SIZE_CLASSES[size],
          className
        )}
      />
    );
  }

  return (
    <span className="inline-flex items-center shrink-0">
      <img
        src="/icons/logo-full.png"
        alt="UtilitySense"
        width={240}
        height={70}
        decoding="async"
        className={cn(
          "w-auto object-contain select-none dark:hidden",
          FULL_SIZE_CLASSES[size],
          className
        )}
      />
      <img
        src="/icons/logo-full-dark.png"
        alt="UtilitySense"
        width={240}
        height={70}
        decoding="async"
        className={cn(
          "hidden w-auto object-contain select-none dark:block",
          FULL_SIZE_CLASSES[size],
          className
        )}
      />
    </span>
  );
}
