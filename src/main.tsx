import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "@/App";
import "@/index.css";

// Automatic handling of PWA service worker updates
registerSW({
  immediate: true,
  onNeedRefresh() {
    // AutoUpdate registration refreshes assets cleanly on reload
  }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
