// import type { NextConfig } from "next";

// const nextConfig: NextConfig = {
// /* config options here */
// images: {
//     domains: ["lh3.googleusercontent.com"],
// },
// };

// export default nextConfig;

const isDev = process.env.NODE_ENV !== 'production';

// Content-Security-Policy: what the browser may load on CareVault pages.
// - scripts/styles: our own, plus inline ('unsafe-inline' is required by
//   Next.js without per-request nonces; 'unsafe-eval' only for dev reload).
// - frames: our own (PDF results via /api/blob/download) and DxGPT.
// - frame-ancestors 'self': no other site can embed CareVault (clickjacking).
const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? ' ws:' : ''}`,
    "frame-src 'self' https://dxgpt.app",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
].join('; ');

const siteOrigin = process.env.NEXT_PUBLIC_APP_URL
    ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin
    : 'https://carevault.com.ng';

/** @type {import('next').NextConfig} */
const nextConfig = {
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    // Always use HTTPS, on every subdomain too, for 2 years.
                    // "preload" lets the domain join browsers' built-in
                    // HTTPS-only list (submit at hstspreload.org).
                    {
                        key: 'Strict-Transport-Security',
                        value: 'max-age=63072000; includeSubDomains; preload',
                    },
                    { key: 'Content-Security-Policy', value: csp },
                    // Older browsers' equivalent of frame-ancestors 'self'.
                    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
                    // Don't guess file types (stops uploads running as scripts).
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    // Don't leak full page URLs (which can hold patient IDs) to other sites.
                    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
                ],
            },
            {
                // Vercel's cache adds "Access-Control-Allow-Origin: *" to
                // pre-rendered pages; pages are only for our own origin.
                source: '/((?!api/).*)',
                headers: [{ key: 'Access-Control-Allow-Origin', value: siteOrigin }],
            },
        ];
    },
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'lh3.googleusercontent.com',
                port: '', // leave empty unless you need a specific port
                pathname: '/**', // /** = allow any path after the domain
            },
            // Optional: also add the parent domain (some Google URLs redirect/use it)
            {
                protocol: 'https',
                hostname: 'googleusercontent.com',
                pathname: '/**'
            },
        ]
    }
};

export default nextConfig;
