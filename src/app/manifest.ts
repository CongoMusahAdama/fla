import type { MetadataRoute } from "next";

// Makes the site installable as an app ("Add to Home Screen" / Android install),
// and is what the Android APK wraps.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Flamingo",
    short_name: "Flamingo",
    description: "Shop from trusted vendors across Ghana.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0f2744",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
