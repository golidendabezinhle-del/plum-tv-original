import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "x-plum-preview-error": error instanceof Error ? error.name : "UnknownError",
      },
    });
  }
});

// Protect state-changing server functions against cross-site browser requests.
// Read-only GET functions are unaffected; requests with an explicit foreign
// Origin or Fetch Metadata cross-site marker are rejected.
const serverFunctionOriginGuard = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest();
    const method = request.method.toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
      return next();
    }

    if (request.headers.get("sec-fetch-site") === "cross-site") {
      return new Response("Forbidden", { status: 403 });
    }

    const expectedOrigin = new URL(request.url).origin;
    const origin = request.headers.get("origin");
    const referer = request.headers.get("referer");

    if (origin && origin !== expectedOrigin) {
      return new Response("Forbidden", { status: 403 });
    }

    if (!origin && referer) {
      try {
        if (new URL(referer).origin !== expectedOrigin) {
          return new Response("Forbidden", { status: 403 });
        }
      } catch {
        return new Response("Forbidden", { status: 403 });
      }
    }

    return next();
  },
);

export const startInstance = createStart(() => ({
  functionMiddleware: [serverFunctionOriginGuard],
  requestMiddleware: [errorMiddleware],
}));
