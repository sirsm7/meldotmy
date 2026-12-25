function jsonResponse(payload, status, extraHeaders) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow"
  };

  if (extraHeaders && typeof extraHeaders === "object") {
    const keys = Object.keys(extraHeaders);
    for (let i = 0; i < keys.length; i += 1) {
      headers[keys[i]] = extraHeaders[keys[i]];
    }
  }

  return new Response(JSON.stringify(payload), {
    status,
    headers
  });
}

function buildAllowedOrigins(requestUrl, env) {
  const origins = new Set([requestUrl.origin]);
  const rawAppOrigin = env && typeof env.APP_ORIGIN === "string" ? env.APP_ORIGIN : "";

  if (rawAppOrigin.trim() !== "") {
    const entries = rawAppOrigin.split(",");
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i].trim();
      if (!entry) {
        continue;
      }
      try {
        const parsed = new URL(entry);
        origins.add(parsed.origin);
      } catch (_) {}
    }
  }

  return origins;
}

function isValidSameOriginRequest(request, allowedOrigins) {
  const secFetchSite = request.headers.get("Sec-Fetch-Site");
  if (secFetchSite && secFetchSite.trim().toLowerCase() !== "same-origin") {
    return false;
  }

  const rawOrigin = request.headers.get("Origin");
  if (!rawOrigin || rawOrigin.trim() === "") {
    return false;
  }

  try {
    const normalizedOrigin = new URL(rawOrigin.trim()).origin;
    return allowedOrigins.has(normalizedOrigin);
  } catch (_) {
    return false;
  }
}

export async function onRequestPost(context) {
  const env = context && context.env ? context.env : {};
  const request = context && context.request ? context.request : null;

  if (!request) {
    return jsonResponse(
      {
        ok: false,
        error: "Permintaan log keluar tidak sah."
      },
      400
    );
  }

  let requestUrl;
  try {
    requestUrl = new URL(request.url);
  } catch (_) {
    return jsonResponse(
      {
        ok: false,
        error: "Alamat permintaan log keluar tidak sah."
      },
      400
    );
  }

  const allowedOrigins = buildAllowedOrigins(requestUrl, env);
  if (!isValidSameOriginRequest(request, allowedOrigins)) {
    return jsonResponse(
      {
        ok: false,
        error: "Sumber permintaan tidak dibenarkan."
      },
      403
    );
  }

  return jsonResponse(
    { ok: true },
    200,
    {
      "Clear-Site-Data": "\"cache\", \"cookies\", \"storage\""
    }
  );
}