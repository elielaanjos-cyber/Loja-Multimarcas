import type { MetadataRoute } from "next";
import { siteConfig } from "@/data/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/cart", "/account", "/favorites", "/api/", "/login", "/cadastro", "/esqueci-senha", "/redefinir-senha", "/verificar-email", "/admin"] },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
