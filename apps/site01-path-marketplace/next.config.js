// Self-hosted Supabase serves Storage from its own API domain, not
// *.supabase.co — allow whatever host NEXT_PUBLIC_SUPABASE_URL points at.
// Read at build time (standalone bakes the config into the image).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Overridable so a verification build/dev server can run beside a live
  // `next dev` without overwriting its .next output.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  // instrumentation.ts checks required env at server start (Next 14 needs the flag).
  experimental: { instrumentationHook: true },
  transpilePackages: ["@repo/ui", "@repo/i18n", "@repo/lib", "@repo/sections", "@repo/consent", "@repo/types"],
  // Product images: Supabase Storage public buckets (real catalog) and
  // Unsplash (showcase fallback in lib/placeholders.ts).
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      ...(supabaseUrl
        ? [
            {
              protocol: supabaseUrl.protocol.slice(0, -1),
              hostname: supabaseUrl.hostname,
              port: supabaseUrl.port,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  // Legal pages moved to the scheme shared by every site: /{locale}/legal/{slug}.
  async redirects() {
    return [
      { source: "/privacy", destination: "/legal/privacy", permanent: true },
      { source: "/terms", destination: "/legal/terms", permanent: true },
      { source: "/:locale([a-z]{2})/privacy", destination: "/:locale/legal/privacy", permanent: true },
      { source: "/:locale([a-z]{2})/terms", destination: "/:locale/legal/terms", permanent: true },
    ];
  },
  async rewrites() {
    const plausibleUrl = process.env.NEXT_PUBLIC_PLAUSIBLE_URL;
    if (!plausibleUrl) {
      // Unset in an environment without self-hosted analytics — skip the
      // proxy instead of emitting rewrites to "undefined/js/script.js".
      return [];
    }

    return [
      {
        source: "/stats/js/script.js",
        destination: `${plausibleUrl}/js/script.js`,
      },
      {
        source: "/stats/api/event",
        destination: `${plausibleUrl}/api/event`,
      },
    ];
  },
};

module.exports = nextConfig;
