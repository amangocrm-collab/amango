import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Amango CRM · Pedidos WhatsApp",
    short_name: "Amango CRM",
    description: "Gestión de pedidos y conversaciones de WhatsApp para Amango Barranquilla.",
    start_url: "/",
    display: "standalone",
    background_color: "#fffbf0",
    theme_color: "#046c32",
    lang: "es-CO",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
