import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AppBootProvider } from "@/components/providers/AppBootProvider";
import "@/index.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "UtilitySense - Smart Home Utility Manager",
  description:
    "Track, understand, and control residential electricity and water consumption with PUCSL & NWSDB tariff engines, Neon PostgreSQL persistence, and Cloudinary receipts.",
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#059669",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <AppBootProvider>{children}</AppBootProvider>
      </body>
    </html>
  );
}
