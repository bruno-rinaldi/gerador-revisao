import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // P12: oculta o indicador flutuante "N" do Next.js no ambiente de desenvolvimento
  devIndicators: false,
};

export default nextConfig;
