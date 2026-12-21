/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['exceljs'],
  experimental: {
    // תמונת מוצר מוקטנת בדפדפן לפני השליחה; זה רק מרווח ביטחון (Vercel מגביל ל-4.5MB)
    serverActions: { bodySizeLimit: '4mb' },
  },
};

export default nextConfig;
