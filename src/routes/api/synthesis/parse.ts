import { createFileRoute } from "@tanstack/react-router";

type LinkType = "article" | "image" | "video" | "document" | "unknown";

type LinkParseResult = {
  title: string;
  description: string;
  image?: string;
  url: string;
  source: string;
  favicon?: string;
  type: LinkType;
};

function parseLinkMetadata(url: string): LinkParseResult {
  let urlObject: URL;
  try {
    urlObject = new URL(url);
  } catch {
    throw new Error("Invalid URL provided");
  }

  const domain = urlObject.hostname;
  const mockResponses: Record<string, LinkParseResult> = {
    "github.com": {
      title: "GitHub: The Complete Developer Platform",
      description:
        "GitHub is the complete developer platform to build, scale, and deliver secure software.",
      url,
      source: domain,
      type: "article",
      image:
        "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
    },
    "medium.com": {
      title: "Medium – Where good ideas find you.",
      description:
        "Take part in our community of millions of writers. Read, write, and share stories that matter.",
      url,
      source: domain,
      type: "article",
    },
    "youtube.com": {
      title: "YouTube",
      description:
        "Enjoy the videos and music you love, upload original content, and share it all with friends.",
      url,
      source: domain,
      type: "video",
    },
    "twitter.com": {
      title: "X. It's what's happening",
      description:
        "From breaking news and entertainment to sports and politics.",
      url,
      source: domain,
      type: "article",
    },
  };

  for (const [mockDomain, response] of Object.entries(mockResponses)) {
    if (domain.includes(mockDomain)) return response;
  }

  return {
    title: domain,
    description: "Link content",
    url,
    source: domain,
    type: "unknown",
  };
}

export async function postSynthesisParseResponse(
  request: Request,
): Promise<Response> {
  try {
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      !("url" in body)
    ) {
      return Response.json({ error: "URL required" }, { status: 400 });
    }

    const url = body.url;
    if (!url) return Response.json({ error: "URL required" }, { status: 400 });
    if (typeof url !== "string") {
      return Response.json({ error: "Invalid URL provided" }, { status: 400 });
    }

    return Response.json(parseLinkMetadata(url));
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Failed to parse link",
      },
      { status: 400 },
    );
  }
}

export const Route = createFileRoute("/api/synthesis/parse")({
  server: {
    handlers: {
      POST: ({ request }) => postSynthesisParseResponse(request),
    },
  },
});
