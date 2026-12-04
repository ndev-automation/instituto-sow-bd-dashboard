import type { NextConfig } from "next";

// Sistema autenticado e com dados pessoais: nada é pré-renderizado nem guardado em cache.
const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@node-rs/argon2", "postgres", "qrcode"],
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
