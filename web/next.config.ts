import type { NextConfig } from "next";

// Canlıda yönlendirmeyi Caddy yapar:  /api, /dpp → .NET API,  /auth, /mcp → NestJS servisi.
// Geliştirmede Caddy olmadığından aynı yönlendirmeyi Next.js'in rewrites'ı yapar.
const isDev = process.env.NODE_ENV !== "production";
const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:5031";
const authUrl = process.env.AUTH_INTERNAL_URL ?? "http://localhost:3001";

const nextConfig: NextConfig = {
  output: "standalone", // Docker imajı için yalnızca gereken dosyalar
  poweredByHeader: false,
  async rewrites() {
    if (!isDev) return [];
    return [
      { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
      { source: "/dpp/:path*", destination: `${apiUrl}/dpp/:path*` },
      { source: "/auth/:path*", destination: `${authUrl}/auth/:path*` },
    ];
  },
};

export default nextConfig;
