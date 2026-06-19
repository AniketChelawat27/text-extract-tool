import { defineConfig, loadEnv } from "vite";
import { writeFileSync } from "fs";
import { resolve } from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const siteUrl = (env.VITE_SITE_URL || "https://lumina-extract.netlify.app").replace(/\/$/, "");

  return {
    base: "./",
    build: {
      outDir: "dist",
      assetsDir: "assets",
      rollupOptions: {
        output: {
          manualChunks: {
            pdf: ["pdfjs-dist"],
            ocr: ["tesseract.js"],
          },
        },
      },
    },
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 3000,
    },
    plugins: [
      {
        name: "seo-build",
        transformIndexHtml(html) {
          return html.replaceAll("__SITE_URL__", siteUrl);
        },
        closeBundle() {
          const robots = `User-agent: *
Allow: /

# Allow all major search engine crawlers
User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`;
          const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${siteUrl}/</loc>
    <lastmod>${new Date().toISOString().split("T")[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${siteUrl}/"/>
  </url>
</urlset>`;
          writeFileSync(resolve("dist/robots.txt"), robots);
          writeFileSync(resolve("dist/sitemap.xml"), sitemap);
        },
      },
    ],
  };
});
