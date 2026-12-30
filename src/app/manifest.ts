import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "NEXUS", short_name: "NEXUS",
    description: "ارتباطات دوستان، گفت‌وگو و دورهمی‌های آنلاین",
    start_url: "/workspace", display: "standalone",
    background_color: "#080f1d", theme_color: "#080f1d",
    orientation: "any", lang: "fa", dir: "rtl",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
    categories: ["social", "communication"],
  };
}
