import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

/**
 * robots.txt (Phase 4 R5). During the preview the whole site stays out of search engines
 * (with the noindex meta tag and X-Robots-Tag header); launch switches it on (OI-13, Phase 7).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
    sitemap: new URL("/sitemap.xml", siteConfig.url).toString(),
  };
}
