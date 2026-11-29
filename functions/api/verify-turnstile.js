const SITEVERIFY_ENDPOINT = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 10000;

function jsonResponse(payload, status) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function onRequestPost(context) {
  const env = context && context.env ? context.env : {};
  const secretKey = typeof env.TURNSTILE_SECRET_KEY === "string"
    ? env.TURNSTILE_SECRET_KEY.trim()
    : "";

  if (!secretKey) {
    return jsonResponse(
      {
        ok: false,
        error: "Konfigurasi pengesahan keselamatan pelayan (TURNSTILE_SECRET_KEY) belum ditetapkan."
      },
      500
    );
  }

  let body = null;
  try {
    body = await context.request.json();
  } catch (_) {
    return jsonResponse(
      {
        ok: false,
        error: "Format permintaan pengesahan keselamatan tidak sah."
      },
      400
    );
  }

  const token = body && typeof body.token === "string" ? body.token.trim() : "";
  if (!token || token.length > 2048) {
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

  const clientIp = context.request.headers.get("CF-Connecting-IP");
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
    const errorCodes = outcome && Array.isArray(outcome["error-codes"])
      ? outcome["error-codes"]
      : [];
    return jsonResponse(
      {
        ok: false,
        error: "Pengesahan keselamatan (CAPTCHA) gagal atau telah tamat tempoh. Sila cuba semula.",
        codes: errorCodes
      },
      403
    );
  }

  return jsonResponse({ ok: true }, 200);
}