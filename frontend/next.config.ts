import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    domains: ['res.cloudinary.com'],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async redirects() {
    return [
      // Anciens liens (vidéos YouTube) vers la nouvelle page de vente KD Handstand
      {
        source: "/kd-handstand-tiens-tes-premieres-secondes-sans-support",
        destination:
          "https://kd-training.com/tiens-tes-premieres-secondes-sans-support-kd-handstand/",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
