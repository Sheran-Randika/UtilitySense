import type { Metadata } from "next";
import { LandingPage } from "@/views/LandingPage";
import { SITE_AUTHOR, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (web browser)",
      creator: { "@type": "Person", name: SITE_AUTHOR.name, url: SITE_AUTHOR.url },
      inLanguage: "en",
      areaServed: { "@type": "Country", name: "Sri Lanka" },
      image: `${SITE_URL}/images/landing/desktop-dashboard.jpg`,
      screenshot: [
        `${SITE_URL}/images/landing/desktop-dashboard.jpg`,
        `${SITE_URL}/images/landing/mobile-investigate.jpg`,
      ],
      offers: { "@type": "Offer", price: "0", priceCurrency: "LKR", description: "Free plan" },
      featureList: [
        "Electricity and water bill investigation: actual vs estimated",
        "Reasons a bill went up, separating usage, billing days and tariff changes",
        "Appliance, room and time-of-day consumption ranking",
        "PUCSL (CEB, LECO) and NWSDB tariff calculators",
        "Water leak check and flow measurement",
      ],
    },
  ],
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        // Static, server-built JSON; escape "<" so the payload can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <LandingPage />
    </>
  );
}
