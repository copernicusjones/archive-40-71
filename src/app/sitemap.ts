import type { MetadataRoute } from "next";
import { siteConfig } from "site.config";
import { getAllPlates, plateHref } from "@/lib/plates";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteConfig.url.replace(/\/$/, "");
  const now = new Date();

  const staticRoutes = ["/", "/editions/", "/trade/", "/lookbook/"].map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: path === "/" ? 1 : 0.7,
  }));

  const plates = getAllPlates().map((plate) => ({
    url: `${base}${plateHref(plate.slug)}`,
    lastModified: now,
    changeFrequency: "yearly" as const,
    priority: 0.8,
  }));

  return [...staticRoutes, ...plates];
}
