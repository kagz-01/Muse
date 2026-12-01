import { createMiddleware, createStart } from "@tanstack/react-start";
import { normalizeApiFallback } from "./server/api-fallback";
import { signMediaReferencesInResponse } from "./server/media";

const apiFallbackMiddleware = createMiddleware().server(
  async ({ next, request }) => {
    const result = await next();
    const response = await signMediaReferencesInResponse(
      normalizeApiFallback(request, result.response),
    );
    return response === result.response ? result : { ...result, response };
  },
);

export const startInstance = createStart(() => ({
  requestMiddleware: [apiFallbackMiddleware],
}));
