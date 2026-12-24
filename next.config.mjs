/** @type {import('next').NextConfig} */
// Next.js proxies /api/* and /storage/* server-side to the Laravel backend so the browser
// always talks to the same origin (zameendost.online). LARAVEL_API_ORIGIN must be set to the
// backend's absolute URL in production. The default below matches the deployed backend so the
// frontend works even if the env var is missing.
const apiOrigin = (process.env.LARAVEL_API_ORIGIN || "https://api.zameendost.online").replace(/\/$/, "");

const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiOrigin}/api/:path*`,
      },
      {
        source: "/storage/:path*",
        destination: `${apiOrigin}/storage/:path*`,
      },
    ];
  },
};

export default nextConfig;
