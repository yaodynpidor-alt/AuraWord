import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["html-to-docx", "mammoth", "pg"],
};

export default nextConfig;
