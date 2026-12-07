import { defineConfig, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

function makeApiProxy(): Record<string, ProxyOptions> {
  return {
    "/api": {
      target: "http://127.0.0.1:4000",
      changeOrigin: true,
      configure: (proxy) => {
        proxy.on("error", (_err, _req, res) => {
          if (res && "writeHead" in res && typeof res.writeHead === "function" && !res.headersSent) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                ok: false,
                offline: true,
                error: "MySQL API server not running"
              })
            );
          }
        });
      }
    }
  };
}

export default defineConfig({
  root: path.resolve(__dirname, "frontend"),
  envDir: __dirname,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"],
      manifest: {
        name: "UtilitySense — Smart Home Utility Manager",
        short_name: "UtilitySense",
        description: "Track. Understand. Control. Save. Manage home electricity, water, appliances, meter readings, tariffs and budgets.",
        theme_color: "#059669",
        background_color: "#f8fafc",
        display: "standalone",
        orientation: "portrait-primary",
        start_url: "/",
        scope: "/",
        categories: ["utilities", "finance", "productivity"],
        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png"
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          },
          {
            src: "/icons/icon.svg",
            sizes: "any",
            type: "image/svg+xml"
          }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "frontend/src")
    }
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true
  },
  server: {
    port: 3000,
    proxy: makeApiProxy()
  },
  preview: {
    port: 3000,
    proxy: makeApiProxy()
  }
});
