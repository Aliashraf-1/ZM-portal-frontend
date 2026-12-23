/** @type {import('next').NextConfig} */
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
