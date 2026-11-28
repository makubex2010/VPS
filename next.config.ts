import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
const nextConfig: NextConfig = { reactStrictMode: true };
// 讓 next dev 可使用 Wrangler 模擬的 Cloudflare bindings。
initOpenNextCloudflareForDev();
export default nextConfig;
