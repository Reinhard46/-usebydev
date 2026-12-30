import type { NextConfig } from "next";

const deploymentId = process.env.NEXT_DEPLOYMENT_ID;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    // Leave customer-published pages and embedded previews under their own policies.
    const privateSurfaces = [
      "/", "/help", "/about", "/legal/:path*", "/admin/:path*", "/build/:path*", "/settings/:path*", "/projects/:path*",
      "/login", "/register", "/forgot-password", "/reset-password", "/verify-email",
      "/two-factor", "/change-password", "/change-email", "/api/auth/:path*",
    ];
    return privateSurfaces.map(source => ({
      source,
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }));
  },
  async redirects() {
    return [
      { source: "/studio", destination: "/build#build-projects", permanent: false },
      { source: "/settings/api-keys", destination: "/admin/api-keys", permanent: false },
    ];
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version || "Local",
    NEXT_PUBLIC_APP_BUILD: deploymentId?.match(/(?:^|^preview-)([a-f0-9]{7,40})$/i)?.[1].slice(0, 7) || "Local",
    NEXT_PUBLIC_APP_CHANNEL: /^[0-9a-f]{40}$/i.test(deploymentId ?? "") ? "Production" : "Preview",
    NEXT_PUBLIC_APP_BUILT_AT: new Date().toISOString(),
  },
  // A streamed document can initialize navigation from the build ID.
  // Keep it aligned with the deployment ID returned by navigation requests.
  generateBuildId: deploymentId ? async () => deploymentId : undefined,
};

export default nextConfig;
