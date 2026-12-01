import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return { name: BRAND.name, short_name: BRAND.name, description: BRAND.description, start_url: "/", display: "standalone", background_color: "#090b0f", theme_color: "#090b0f", icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }] };
}
