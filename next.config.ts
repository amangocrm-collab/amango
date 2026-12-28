import type { NextConfig } from "next";

// Nota: cacheComponents/partialPrefetching desactivados a propósito.
// Todo el CRM es autenticado y dinámico (lee cookies en cada request);
// con cacheComponents activo, leer cookies() fuera de <Suspense> rompe el build.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
