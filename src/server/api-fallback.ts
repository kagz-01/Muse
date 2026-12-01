export function normalizeApiFallback(
  request: Request,
  response: Response,
): Response {
  const isApiRequest = new URL(request.url).pathname.startsWith("/api/");
  const isHtmlFallback = response.status === 200 &&
    response.headers.get("content-type")?.toLowerCase().includes("text/html");

  if (!isApiRequest || !isHtmlFallback) return response;

  return Response.json(
    { error: "API endpoint not found for this method or path." },
    { status: 404 },
  );
}
