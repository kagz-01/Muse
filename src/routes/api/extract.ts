import { createFileRoute } from "@tanstack/react-router";

type ExtractedMetadata = {
  title: string;
  summary: string;
  image: string;
  source: string;
  type: string;
};

function getTagContent(html: string, pattern: RegExp): string {
  return html.match(pattern)?.[1]?.trim() ?? "";
}

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

function fallbackMetadata(
  title: string,
  summary: string,
  image: string,
  source: string,
  type: string,
): ExtractedMetadata {
  return { title, summary, image, source, type };
}

export async function extractMetadataResponse(
  request: Request,
): Promise<Response> {
  const urlString = new URL(request.url).searchParams.get("url");
  if (!urlString) {
    return Response.json({ error: "URL is required" }, { status: 400 });
  }

  try {
    const target = new URL(urlString);
    const hostname = target.hostname.toLowerCase();
    const isSocial = hostname.includes("x.com") ||
      hostname.includes("twitter.com") ||
      hostname.includes("linkedin.com");
    const response = await fetch(target.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept":
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
    });

    if (!response.ok) {
      if (isSocial) {
        return Response.json(
          fallbackMetadata(
            "Social Media Signal",
            `Content from ${hostname}`,
            "",
            hostname,
            "Post",
          ),
        );
      }
      throw new Error(`Failed to fetch: ${response.statusText}`);
    }

    const html = await response.text();
    const title = getTagContent(
      html,
      /<meta[^>]*property=["']og:title["'][^>]*content=["'](.*?)["']/i,
    ) ||
      getTagContent(
        html,
        /<meta[^>]*name=["']twitter:title["'][^>]*content=["'](.*?)["']/i,
      ) ||
      getTagContent(html, /<title[^>]*>(.*?)<\/title>/i) ||
      "Unknown Title";
    const summary = getTagContent(
      html,
      /<meta[^>]*property=["']og:description["'][^>]*content=["'](.*?)["']/i,
    ) ||
      getTagContent(
        html,
        /<meta[^>]*name=["']description["'][^>]*content=["'](.*?)["']/i,
      ) ||
      getTagContent(
        html,
        /<meta[^>]*name=["']twitter:description["'][^>]*content=["'](.*?)["']/i,
      ) ||
      `Extracted from ${hostname}`;
    const image = getTagContent(
      html,
      /<meta[^>]*property=["']og:image["'][^>]*content=["'](.*?)["']/i,
    ) ||
      getTagContent(
        html,
        /<meta[^>]*name=["']twitter:image["'][^>]*content=["'](.*?)["']/i,
      ) ||
      "";

    let type = "Article";
    if (isSocial) type = "Post";
    else if (hostname.includes("github.com")) type = "Repository";
    else if (hostname.includes("youtube.com") || hostname.includes("vimeo.com")) {
      type = "Video";
    }

    return Response.json({
      title: decodeBasicHtmlEntities(title),
      summary: decodeBasicHtmlEntities(summary),
      image,
      source: hostname,
      type,
    });
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    return Response.json(
      fallbackMetadata(
        "External Artifact",
        `Could not reach link directly: ${details}`,
        "",
        "Unknown",
        "Article",
      ),
    );
  }
}

export const Route = createFileRoute("/api/extract")({
  server: {
    handlers: {
      GET: ({ request }) => extractMetadataResponse(request),
    },
  },
});
