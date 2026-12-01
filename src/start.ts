import { createMiddleware, createStart } from "@tanstack/react-start";
import { normalizeApiFallback } from "./server/api-fallback";

const apiFallbackMiddleware = createMiddleware().server(
  async ({ next, request }) => {
    const result = await next();
    const response = normalizeApiFallback(request, result.response);
    return response === result.response ? result : { ...result, response };
  },
);

export const startInstance = createStart(() => ({
  requestMiddleware: [apiFallbackMiddleware],
}));
