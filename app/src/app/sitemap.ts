import type { MetadataRoute } from "next";
import { CURATED_CATALOG_META } from "@/lib/curated-catalog";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const routes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1.0 },
    { url: `${base}/problems`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/learn`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/solve/byop`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/studio`, changeFrequency: "monthly", priority: 0.7 },
  ];

  for (const item of CURATED_CATALOG_META) {
    routes.push({
      url: `${base}/solve/${item.id}`,
      changeFrequency: "monthly",
      priority: 0.8,
    });
  }
  return routes;
}
