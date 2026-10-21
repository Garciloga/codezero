import type { MetadataRoute } from "next";
import { VIVO_COLORS } from "../lib/vivo-design";

// Install card and home-screen icon: the approved isotype in mint on slate.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garciloga",
    short_name: "Garciloga",
    description: "Formación por puesto · procesos, herramientas y decisiones",
    start_url: "/dashboard",
    display: "standalone",
    background_color: VIVO_COLORS.bg,
    theme_color: VIVO_COLORS.sidebar,
    lang: "es-MX",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
