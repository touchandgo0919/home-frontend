const SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy": "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
};

const withSecurityHeaders = (response) => {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const apiBaseUrlForRequest = (request, env) => {
  const url = new URL(request.url);
  if (url.hostname.startsWith("home.")) {
    return url.origin;
  }
  return env.HOME_API_BASE_URL || "";
};

const configResponse = (request, env) =>
  withSecurityHeaders(
    new Response(
      `window.HOME_CONFIG = ${JSON.stringify(
        {
          API_BASE_URL: apiBaseUrlForRequest(request, env),
          GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID || "",
        },
        null,
        2
      )};\n`,
      {
        headers: {
          "content-type": "application/javascript; charset=utf-8",
          "cache-control": "no-store",
        },
      }
    )
  );

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/config.js") {
      return configResponse(request, env);
    }

    if (url.pathname.startsWith("/api/")) {
      const backendOrigin = String(env.HOME_API_BASE_URL || "https://home-api.zhaoyouning.com").replace(/\/+$/, "");
      const targetUrl = `${backendOrigin}${url.pathname}${url.search}`;
      return fetch(new Request(targetUrl, request));
    }

    if (url.pathname === "/admin") {
      url.pathname = "/admin/";
      return withSecurityHeaders(Response.redirect(url.toString(), 308));
    }

    return withSecurityHeaders(await env.STATIC_ASSETS.fetch(request));
  },
};
