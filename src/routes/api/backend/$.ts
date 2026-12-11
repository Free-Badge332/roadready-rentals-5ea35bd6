import { createFileRoute } from "@tanstack/react-router";

const DEFAULT_UPSTREAM = "https://roadready-rentals-a86851e7.onrender.com";
const MAX_BODY_BYTES = 1_000_000;

type ProxyContext = {
  request: Request;
  params: { _splat: string };
};

/** Fixed-destination proxy for the hosted FaydaRent API; never accepts a target URL. */
async function proxy({ request, params }: ProxyContext): Promise<Response> {
  const upstreamBase = (process.env["VITE_API_URL"] || DEFAULT_UPSTREAM).replace(/\/+$/, "");
  const path = params._splat.replace(/^\/+/, "");
  if (!/^api\/v1(?:\/[A-Za-z0-9._~%@-]+)*\/?$/.test(path)) {
    return Response.json({ message: "Invalid API path." }, { status: 400 });
  }

  const incomingUrl = new URL(request.url);
  if (incomingUrl.search.length > 2000 || [...incomingUrl.searchParams.keys()].length > 40) {
    return Response.json({ message: "Too many query parameters." }, { status: 400 });
  }
  for (const [key, value] of incomingUrl.searchParams) {
    if (key.length > 100 || value.length > 1000) {
      return Response.json({ message: "Query parameter is too long." }, { status: 400 });
    }
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return Response.json({ message: "Request body is too large." }, { status: 413 });
  }

  const method = request.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > MAX_BODY_BYTES) {
    return Response.json({ message: "Request body is too large." }, { status: 413 });
  }

  const headers = new Headers({ Accept: request.headers.get("accept") ?? "application/json" });
  const authorization = request.headers.get("authorization");
  const contentType = request.headers.get("content-type");
  if (authorization) headers.set("Authorization", authorization);
  if (contentType && body) headers.set("Content-Type", contentType);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 65_000);
  try {
    const init: RequestInit = {
      method,
      headers,
      redirect: "manual",
      signal: controller.signal,
    };
    if (body) init.body = body;
    const upstream = await fetch(`${upstreamBase}/${path}${incomingUrl.search}`, init);
    if (upstream.status >= 300 && upstream.status < 400) return Response.json({ message: "The rental service returned an unexpected redirect." }, { status: 502 });
    const responseHeaders = new Headers();
    const responseContentType = upstream.headers.get("content-type");
    if (responseContentType) responseHeaders.set("Content-Type", responseContentType);
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return Response.json(
      { message: timedOut ? "The rental service took too long to respond." : "The rental service is temporarily unavailable." },
      { status: timedOut ? 504 : 502 },
    );
  } finally {
    clearTimeout(timeout);
  }
}

export const Route = createFileRoute("/api/backend/$")({
  server: {
    handlers: {
      GET: proxy,
      POST: proxy,
      PUT: proxy,
      PATCH: proxy,
      DELETE: proxy,
    },
  },
});
