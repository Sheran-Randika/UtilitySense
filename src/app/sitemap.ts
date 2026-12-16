import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Only public, indexable pages. Signed-in app pages are private and marked noindex. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: `${SITE_URL}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
      images: [
        `${SITE_URL}/images/landing/desktop-dashboard.jpg`,
        `${SITE_URL}/images/landing/mobile-investigate.jpg`,
        `${SITE_URL}/images/landing/mobile-root-cause.jpg`,
        `${SITE_URL}/images/landing/mobile-ranking.jpg`,
        `${SITE_URL}/images/landing/mobile-time-of-day.jpg`,
        `${SITE_URL}/images/landing/mobile-water.jpg`,
        `${SITE_URL}/images/landing/mobile-rooms.jpg`,
      ],
    },
    {
      url: `${SITE_URL}/pricing`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];
}
