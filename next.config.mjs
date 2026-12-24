/** @type {import('next').NextConfig} */
const configuredApiOrigin = process.env.LARAVEL_API_ORIGIN?.trim();

if (!configuredApiOrigin) {
  throw new Error("LARAVEL_API_ORIGIN must be set to the verified Laravel API origin.");
}

const parsedApiOrigin = new URL(configuredApiOrigin);
if (
  !["http:", "https:"].includes(parsedApiOrigin.protocol) ||
  parsedApiOrigin.pathname !== "/" ||
  parsedApiOrigin.search ||
  parsedApiOrigin.hash
) {
  throw new Error("LARAVEL_API_ORIGIN must be an HTTP(S) origin without a path, query, or hash.");
}

const apiOrigin = parsedApiOrigin.origin;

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
