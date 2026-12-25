import { getEnv } from "./config.js";

const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_VERIFY_ENDPOINT = "/api/verify-turnstile";
const SCRIPT_TIMEOUT_MS = 10000;
const VERIFY_TIMEOUT_MS = 10000;
const POLL_INTERVAL_MS = 100;
const MAX_TOKEN_LENGTH = 2048;

let scriptLoadPromise = null;

function isTurnstileReady() {
  return (
    typeof window !== "undefined" &&
    Boolean(window.turnstile) &&
    typeof window.turnstile.render === "function"
  );
}

function resolveWidgetTheme(preferredTheme) {
  if (preferredTheme === "light" || preferredTheme === "dark" || preferredTheme === "auto") {
    return preferredTheme;
  }
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return "dark";
  }
  return "light";
}

function createAbortError() {
  const err = new Error("Permintaan pengesahan keselamatan dibatalkan.");
  err.name = "AbortError";
  return err;
}

export function getTurnstileSiteKey() {
  const env = getEnv();
  if (env && typeof env.TURNSTILE_SITE_KEY === "string") {
    return env.TURNSTILE_SITE_KEY.trim();
  }
  return "";
}

export function loadTurnstileScript() {
  if (isTurnstileReady()) {
    return Promise.resolve(window.turnstile);
  }

  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Persekitaran pelayar tidak tersedia untuk memuatkan CAPTCHA."));
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    let settled = false;
    let timeoutId = null;
    let pollId = null;
    let scriptEl = document.querySelector('script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]');
    const createdByModule = !scriptEl;

    function cleanup() {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
      if (scriptEl) {
        scriptEl.removeEventListener("load", handleLoad);
        scriptEl.removeEventListener("error", handleError);
      }
    }

    function finishSuccess() {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(window.turnstile);
    }

    function finishError(message) {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (createdByModule && scriptEl && scriptEl.parentNode) {
        scriptEl.parentNode.removeChild(scriptEl);
      }
      scriptLoadPromise = null;
      reject(new Error(message));
    }

    function waitForGlobalReady() {
      if (isTurnstileReady()) {
        finishSuccess();
        return;
      }
      if (pollId !== null) {
        return;
      }
      pollId = window.setInterval(() => {
        if (isTurnstileReady()) {
          finishSuccess();
        }
      }, POLL_INTERVAL_MS);
    }

    function handleLoad() {
      waitForGlobalReady();
    }

    function handleError() {
      finishError("Gagal memuatkan skrip pengesahan keselamatan (CAPTCHA). Sila semak sambungan rangkaian.");
    }

    timeoutId = window.setTimeout(() => {
      finishError("Masa tamat semasa memuatkan pengesahan keselamatan (CAPTCHA). Sila cuba semula.");
    }, SCRIPT_TIMEOUT_MS);

    if (createdByModule) {
      scriptEl = document.createElement("script");
      scriptEl.src = TURNSTILE_SCRIPT_SRC;
      scriptEl.async = true;
      scriptEl.defer = true;
      scriptEl.setAttribute("data-turnstile-loader", "meldotmy");
      scriptEl.addEventListener("load", handleLoad);
      scriptEl.addEventListener("error", handleError);
      document.head.appendChild(scriptEl);
    } else {
      scriptEl.addEventListener("load", handleLoad);
      scriptEl.addEventListener("error", handleError);
      waitForGlobalReady();
    }
  });

  return scriptLoadPromise;
}

export async function renderTurnstileWidget(containerEl, options = {}) {
  if (!containerEl) {
    return null;
  }

  const opts = options && typeof options === "object" ? options : {};
  const siteKey = typeof opts.siteKey === "string" && opts.siteKey.trim() !== ""
    ? opts.siteKey.trim()
    : getTurnstileSiteKey();

  if (!siteKey) {
    return null;
  }

  const turnstileApi = await loadTurnstileScript();
  if (!turnstileApi || typeof turnstileApi.render !== "function") {
    throw new Error("Antaramuka pengesahan keselamatan (CAPTCHA) tidak tersedia.");
  }

  const widgetId = turnstileApi.render(containerEl, {
    sitekey: siteKey,
    theme: resolveWidgetTheme(opts.theme),
    callback: (token) => {
      if (typeof opts.onVerify === "function") {
        opts.onVerify(String(token || ""));
      }
    },
    "expired-callback": () => {
      if (typeof opts.onExpire === "function") {
        opts.onExpire();
      }
    },
    "error-callback": () => {
      if (typeof opts.onError === "function") {
        opts.onError();
      }
    },
    "timeout-callback": () => {
      if (typeof opts.onTimeout === "function") {
        opts.onTimeout();
      }
    }
  });

  return widgetId;
}

export function resetTurnstileWidget(widgetId) {
  if (
    widgetId === null ||
    widgetId === undefined ||
    !isTurnstileReady() ||
    typeof window.turnstile.reset !== "function"
  ) {
    return;
  }
  try {
    window.turnstile.reset(widgetId);
  } catch (_) {}
}

export function removeTurnstileWidget(widgetId) {
  if (
    widgetId === null ||
    widgetId === undefined ||
    !isTurnstileReady() ||
    typeof window.turnstile.remove !== "function"
  ) {
    return;
  }
  try {
    window.turnstile.remove(widgetId);
  } catch (_) {}
}

export async function verifyTurnstileServerSide(token, externalSignal) {
  const cleanedToken = typeof token === "string" ? token.trim() : "";
  if (!cleanedToken || cleanedToken.length > MAX_TOKEN_LENGTH) {
    throw new Error("Token pengesahan keselamatan (CAPTCHA) tiada atau tidak sah.");
  }

  if (externalSignal && externalSignal.aborted) {
    throw createAbortError();
  }

  const controller = new AbortController();
  let timedOut = false;

  const handleExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal && typeof externalSignal.addEventListener === "function") {
    externalSignal.addEventListener("abort", handleExternalAbort, { once: true });
  }

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, VERIFY_TIMEOUT_MS);

  let response;
  try {
    response = await window.fetch(TURNSTILE_VERIFY_ENDPOINT, {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({ token: cleanedToken }),
      signal: controller.signal
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      if (timedOut) {
        throw new Error("Masa tamat semasa menyambung ke pelayan pengesahan keselamatan (CAPTCHA).");
      }
      throw err;
    }
    throw new Error("Gagal menyambung ke pelayan pengesahan keselamatan (CAPTCHA).");
  } finally {
    window.clearTimeout(timeoutId);
    if (externalSignal && typeof externalSignal.removeEventListener === "function") {
      externalSignal.removeEventListener("abort", handleExternalAbort);
    }
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (_) {
    throw new Error("Respons pengesahan keselamatan pelayan tidak sah.");
  }

  if (!response.ok || !payload || payload.ok !== true) {
    const msg = payload && typeof payload.error === "string"
      ? payload.error
      : "Pengesahan keselamatan (CAPTCHA) gagal. Sila cuba semula.";
    throw new Error(msg);
  }

  return true;
}