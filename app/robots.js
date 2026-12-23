/**
 * D254: a private league's app has nothing for a search engine, and each crawled page is rendered
 * per request on the free plan's CPU. Link previews (Slack, iMessage) do not read this file.
 */
export default function robots() {
  return { rules: { userAgent: "*", disallow: "/" } };
}
