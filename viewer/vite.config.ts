import { defineConfig } from "vite";

// host: true so a phone on the same Wi-Fi can open the dev server.
export default defineConfig({
  server: { host: true },
  base: "./", // relative paths, so the build can be bundled into the mobile app's WebView
});
