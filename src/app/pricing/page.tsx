import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { PricingGate } from "@/components/providers/AppBootProvider";

const title = "Plans & pricing";
const description =
  "UtilitySense plans for Sri Lankan households: a free plan for up to two homes, and Pro plans for more properties, shared access and deeper analytics.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/pricing" },
  // openGraph/twitter replace the root values rather than merging, so set every field.
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_LK", url: "/pricing", title: `${title} | ${SITE_NAME}`, description },
  twitter: { card: "summary_large_image", title: `${title} | ${SITE_NAME}`, description },
};

export default function Page() {
  return <PricingGate />;
}
