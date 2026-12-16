import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app", name: "CarePilot — Cuidamos juntos", short_name: "CarePilot",
    description: "Tu cuidado diario, tu círculo y Quak. Un pequeño paso a la vez.",
    start_url: "/app", scope: "/", display: "standalone", background_color: "#f7f8f2",
    theme_color: "#1d6559", lang: "es-MX", orientation: "portrait-primary",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
