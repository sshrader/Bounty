/** @type {import('next').NextConfig} */
const privateHeaders = [
  { key: "Cache-Control", value: "no-store" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
];
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      { source: "/admin", headers: privateHeaders },
      { source: "/api/admin/:path*", headers: privateHeaders },
    ];
  },
};
export default nextConfig;
