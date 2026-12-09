/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  agentRules: false,
  // Chat real-time channel: the browser talks to /socket.io on this origin and
  // Next.js forwards it to the NestJS API, so the httpOnly login cookie is
  // sent along and the API URL stays private.
  async rewrites() {
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    return [{ source: '/socket.io', destination: `${apiUrl}/socket.io` }];
  },
};

module.exports = nextConfig;
