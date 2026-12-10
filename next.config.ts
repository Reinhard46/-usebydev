import type { NextConfig } from "next";

const deploymentId = process.env.NEXT_DEPLOYMENT_ID;

const nextConfig: NextConfig = {
  // A streamed document can initialize navigation from the build ID.
  // Keep it aligned with the deployment ID returned by navigation requests.
  generateBuildId: deploymentId ? async () => deploymentId : undefined,
};

export default nextConfig;
