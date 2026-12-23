import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

function getBaseUrl(): string {
  const raw = process.env.APP_BASE_URL || 'http://localhost:3000';
  try {
    return new URL(raw).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: [
          '/admin',
          '/admin/',
          '/api/',
          '/account',
          '/cart',
          '/checkout',
          '/menu',
          '/orders/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
