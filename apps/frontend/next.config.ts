import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@slack-mcp/shared'],
};

export default nextConfig;
