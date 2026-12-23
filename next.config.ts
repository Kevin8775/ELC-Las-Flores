import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Sin `unoptimized` (era de la época output: 'export'): las imágenes se
    // sirven redimensionadas por /_next/image. Los hosts remotos son las
    // subidas del dashboard (Vercel Blob) y, por si quedaron slides antiguas,
    // imagekit.
    remotePatterns: [
      { protocol: "https", hostname: "*.blob.vercel-storage.com" },
      { protocol: "https", hostname: "ik.imagekit.io" },
    ],
    // Calidades usadas en el landing: 75 por defecto y 85 en imágenes
    // destacadas (hero y ampliación del catálogo de material).
    qualities: [75, 85],
  },
};

export default nextConfig;
