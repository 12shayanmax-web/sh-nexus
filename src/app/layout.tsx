import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "NEXUS — پلتفرم ارتباطی و گیمینگ", template: "%s | NEXUS" },
  description: "NEXUS؛ فضایی ساده و مدرن برای گفتگو، دورهمی زنده و هماهنگی بازی با دوستان.",
  applicationName: "NEXUS",
  creator: "Shayan",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "NEXUS" },
  formatDetection: { telephone: false },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#080f1d", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fa" dir="rtl"><body>{children}<PwaRegister /></body></html>;
}
