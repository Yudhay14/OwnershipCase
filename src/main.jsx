import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import App from "./App.jsx";
import "./index.css";
import { initCloudSync } from "./utils/cloudSync.js";

// Tarik master agent & riwayat dari Supabase sebelum/ sesudah render pertama.
// Tanpa env Supabase, fungsi ini no-op dan aplikasi memakai localStorage.
initCloudSync();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
