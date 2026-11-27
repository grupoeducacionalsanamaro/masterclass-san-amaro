import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Tailwind CSS v4 vía loader de Turbopack (configuración de create-next-app).
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  // La imagen de la masterclass (hasta 5 MB) viaja en una Server Action.
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}

export default nextConfig
