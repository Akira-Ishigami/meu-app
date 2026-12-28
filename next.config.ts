import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fotos em base64 passam pelas ações; a Vercel aceita até 4,5 MB por pedido.
  experimental: {
    serverActions: { bodySizeLimit: "4.4mb" },
    // Voltar a uma tela vista há pouco é na hora. Salvar qualquer coisa descarta estas cópias.
    staleTimes: { dynamic: 45 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
