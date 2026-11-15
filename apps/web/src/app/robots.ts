import type { MetadataRoute } from "next";

/** App particular do casal: pede a todos os buscadores que não visitem nenhuma página. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
