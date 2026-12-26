import type { MetadataRoute } from "next";
import { VIVO_COLORS } from "../lib/vivo-design";
import { BRAND_GROUND } from "../lib/brand/original-g.mjs";

// Install card, home-screen icon and launch screen share the ground of the original G.

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garciloga",
    short_name: "Garciloga",
    description: "Workforce Development & Skills Intelligence Suite · suite modular de desarrollo profesional y competencias",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: BRAND_GROUND,
    theme_color: VIVO_COLORS.sidebar,
    lang: "es-MX",
    shortcuts: [
      { name: "Formación por puesto", url: "/role-skills", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Desarrollo profesional", url: "/growth", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Laboratorios de herramientas", url: "/tool-labs", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/brand-g.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
