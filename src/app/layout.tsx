import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "CloudNest｜雲端主機與雲手機租借", description: "簡單、彈性、安全的 VPS 與雲手機租借服務。" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="zh-Hant"><body>{children}</body></html>; }
