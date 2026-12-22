import type { MetadataRoute } from "next"
import { SITE } from "@/lib/site"

export default function robots(): MetadataRoute.Robots {
    return {
        // Crawlers are welcome on the pages, but each /api/find call runs a real search.
        rules: { userAgent: "*", allow: "/", disallow: ["/api/find"] },
        sitemap: `${SITE.url}/sitemap.xml`,
        host: SITE.url,
    }
}
