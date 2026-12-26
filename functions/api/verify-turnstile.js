const SITEVERIFY_ENDPOINT = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 10000;
const MAX_BODY_BYTES = 4096;
const MAX_TOKEN_LENGTH = 2048;

function jsonResponse(payload, status) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow"
    }
  });
}

function buildAllowedTargets(requestUrl, env) {
  const origins = new Set([requestUrl.origin]);
  const hostnames = new Set([requestUrl.hostname.toLowerCase()]);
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
        hostnames.add(parsed.hostname.toLowerCase());
      } catch (_) {}
    }
  }

  return { origins, hostnames };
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
        error: "Permintaan pengesahan keselamatan tidak sah."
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
        error: "Alamat permintaan pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  const allowedTargets = buildAllowedTargets(requestUrl, env);
  if (!isValidSameOriginRequest(request, allowedTargets.origins)) {
    return jsonResponse(
      {
        ok: false,
        error: "Sumber permintaan tidak dibenarkan."
      },
      403
    );
  }

  const secretKey = typeof env.TURNSTILE_SECRET_KEY === "string"
    ? env.TURNSTILE_SECRET_KEY.trim()
    : "";

  if (!secretKey) {
    return jsonResponse(
      {
        ok: false,
        error: "Konfigurasi pengesahan keselamatan pelayan tidak lengkap."
      },
      500
    );
  }

  const rawContentType = request.headers.get("Content-Type") || "";
  const contentType = rawContentType.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return jsonResponse(
      {
        ok: false,
        error: "Format permintaan pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  const declaredLength = request.headers.get("Content-Length");
  if (declaredLength !== null && declaredLength.trim() !== "") {
    const parsedLength = Number(declaredLength);
    if (
      !Number.isFinite(parsedLength) ||
      parsedLength < 0 ||
      parsedLength > MAX_BODY_BYTES
    ) {
      return jsonResponse(
        {
          ok: false,
          error: "Format data pengesahan keselamatan tidak sah."
        },
        400
      );
    }
  }

  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch (_) {
    return jsonResponse(
      {
        ok: false,
        error: "Format permintaan pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  if (!rawBody || new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return jsonResponse(
      {
        ok: false,
        error: "Format data pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  let body = null;
  try {
    body = JSON.parse(rawBody);
  } catch (_) {
    return jsonResponse(
      {
        ok: false,
        error: "Format permintaan pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(
      {
        ok: false,
        error: "Format permintaan pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    return jsonResponse(
      {
        ok: false,
        error: "Token pengesahan keselamatan (CAPTCHA) tiada atau tidak sah."
      },
      400
    );
  }

  const formBody = new URLSearchParams();
  formBody.set("secret", secretKey);
  formBody.set("response", token);

  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp && clientIp.trim() !== "") {
    formBody.set("remoteip", clientIp.trim());
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(function () {
    controller.abort();
  }, VERIFY_TIMEOUT_MS);

  let verifyRes;
  try {
    verifyRes = await fetch(SITEVERIFY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: formBody.toString(),
      signal: controller.signal
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      return jsonResponse(
        {
          ok: false,
          error: "Masa tamat semasa menyemak pengesahan keselamatan dengan Cloudflare."
        },
        504
      );
    }
    return jsonResponse(
      {
        ok: false,
        error: "Gagal berhubung dengan pelayan pengesahan keselamatan Cloudflare."
      },
      502
    );
  } finally {
    clearTimeout(timeoutId);
  }

  let outcome = null;
  try {
    outcome = await verifyRes.json();
  } catch (_) {
    return jsonResponse(
      {
        ok: false,
        error: "Respons pelayan pengesahan keselamatan tidak dapat dibaca."
      },
      502
    );
  }

  if (!verifyRes.ok || !outcome || outcome.success !== true) {
    return jsonResponse(
      {
        ok: false,
        error: "Pengesahan keselamatan (CAPTCHA) gagal atau telah tamat tempoh. Sila cuba semula."
      },
      403
    );
  }

  const outcomeHostname = typeof outcome.hostname === "string"
    ? outcome.hostname.trim().toLowerCase()
    : "";
  if (!outcomeHostname || !allowedTargets.hostnames.has(outcomeHostname)) {
    return jsonResponse(
      {
        ok: false,
        error: "Domain pengesahan keselamatan (CAPTCHA) tidak sepadan."
      },
      403
    );
  }

  return jsonResponse({ ok: true }, 200);
}