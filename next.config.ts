import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // 75 is the default; the landing hero's night sky uses 85 to avoid banding.
    qualities: [75, 85],
  },
};

export default nextConfig;
