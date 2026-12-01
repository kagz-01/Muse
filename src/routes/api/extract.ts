import { createFileRoute } from "@tanstack/react-router";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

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

function isPrivateIpv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return true;
  }
  const [a, b] = octets;
  return a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && (b === 0 || b === 0)) ||
    (a === 198 && b >= 18 && b <= 19) ||
    a >= 224;
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (/^fe[89ab]/.test(normalized)) return true;
  if (normalized.startsWith("ff")) return true;
  const mapped = normalized.match(/^(?:0*:)*ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? isPrivateIpv4(mapped[1]) : false;
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPrivateIpv4(address);
  if (version === 6) return isPrivateIpv6(address);
  return true;
}

export async function validateExternalUrl(urlString: string): Promise<URL> {
  let target: URL;
  try {
    target = new URL(urlString);
  } catch {
    throw new Error("Invalid URL");
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    throw new Error("Only HTTP(S) URLs are allowed");
  }
  if (!target.hostname) throw new Error("Invalid URL");

  const hostname = target.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    throw new Error("Private or local addresses are not allowed");
  }
  if (isIP(hostname) && isPrivateAddress(hostname)) {
    throw new Error("Private or local addresses are not allowed");
  }

  if (!isIP(hostname)) {
    const resolved = await lookup(hostname, { all: true, verbatim: true });
    if (!resolved.length || resolved.some(({ address }) => isPrivateAddress(address))) {
      throw new Error("Private or local addresses are not allowed");
    }
  }
  return target;
}

async function fetchPublicHtml(target: URL): Promise<Response> {
  let current = target;
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const response = await fetch(current.toString(), {
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept":
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Redirect target is missing");
      if (redirects === 5) throw new Error("Too many redirects");
      current = await validateExternalUrl(new URL(location, current).toString());
      continue;
    }
    return response;
  }
  throw new Error("Too many redirects");
}

export async function extractMetadataResponse(
  request: Request,
): Promise<Response> {
  const urlString = new URL(request.url).searchParams.get("url");
  if (!urlString) {
    return Response.json({ error: "URL is required" }, { status: 400 });
  }

  try {
    const target = await validateExternalUrl(urlString);
    const hostname = target.hostname.toLowerCase();
    const isSocial = hostname.includes("x.com") ||
      hostname.includes("twitter.com") ||
      hostname.includes("linkedin.com");
    const response = await fetchPublicHtml(target);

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
