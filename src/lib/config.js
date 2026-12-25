import { createClient } from "@supabase/supabase-js";

const CONFIG_ENDPOINT = "/api/config";
const LOGOUT_ENDPOINT = "/api/logout";
const FETCH_TIMEOUT_MS = 10000;
const AUTH_STORAGE_KEY = "meldotmy-superadmin-auth";

let cachedEnv = null;
let supabaseClientInstance = null;
const fallbackMemoryStorage = Object.create(null);

function createSafeAuthStorage() {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (_) {}

  let canUseSessionStorage = false;
  try {
    const testKey = "__meldotmy_storage_probe__";
    window.sessionStorage.setItem(testKey, "1");
    window.sessionStorage.removeItem(testKey);
    canUseSessionStorage = true;
  } catch (_) {
    canUseSessionStorage = false;
  }

  if (canUseSessionStorage) {
    return window.sessionStorage;
  }

  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(fallbackMemoryStorage, key)
        ? fallbackMemoryStorage[key]
        : null;
    },
    setItem(key, value) {
      fallbackMemoryStorage[key] = String(value);
    },
    removeItem(key) {
      delete fallbackMemoryStorage[key];
    }
  };
}

async function loadEnvironmentConfig() {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, FETCH_TIMEOUT_MS);

  let response;
  try {
    response = await window.fetch(CONFIG_ENDPOINT, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      },
      signal: controller.signal
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error("Masa tamat semasa mendapatkan konfigurasi pelayan.");
    }
    throw new Error("Gagal menyambung ke titik hujung konfigurasi pelayan.");
  } finally {
    window.clearTimeout(timeoutId);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (_) {
    throw new Error("Format respons konfigurasi pelayan tidak sah.");
  }

  if (!response.ok || !payload || payload.ok === false) {
    const detail = payload && typeof payload.error === "string"
      ? payload.error
      : "Ralat HTTP " + response.status + " semasa memuatkan konfigurasi.";
    throw new Error(detail);
  }

  const supabaseUrl = typeof payload.SUPABASE_URL === "string" ? payload.SUPABASE_URL.trim() : "";
  const supabaseAnonKey = typeof payload.SUPABASE_ANON_KEY === "string" ? payload.SUPABASE_ANON_KEY.trim() : "";
  const supabaseSchema = typeof payload.SUPABASE_SCHEMA === "string" ? payload.SUPABASE_SCHEMA.trim() : "";
  const turnstileSiteKey = typeof payload.TURNSTILE_SITE_KEY === "string" ? payload.TURNSTILE_SITE_KEY.trim() : "";

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Pemboleh ubah SUPABASE_URL atau SUPABASE_ANON_KEY tiada atau kosong.");
  }

  const frozenEnv = {
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: supabaseAnonKey
  };

  if (supabaseSchema) {
    frozenEnv.SUPABASE_SCHEMA = supabaseSchema;
  }

  if (turnstileSiteKey) {
    frozenEnv.TURNSTILE_SITE_KEY = turnstileSiteKey;
  }

  cachedEnv = Object.freeze(frozenEnv);
  return cachedEnv;
}

export const envReady = loadEnvironmentConfig();

export function getEnv() {
  return cachedEnv;
}

export async function getSupabase() {
  const env = await envReady;
  if (supabaseClientInstance) {
    return supabaseClientInstance;
  }

  const clientOptions = {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: AUTH_STORAGE_KEY,
      storage: createSafeAuthStorage()
    }
  };

  if (env.SUPABASE_SCHEMA) {
    clientOptions.db = { schema: env.SUPABASE_SCHEMA };
  }

  supabaseClientInstance = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    clientOptions
  );

  return supabaseClientInstance;
}

export async function verifySuperAdminServer() {
  const supabase = await getSupabase();
  const sessionRes = await supabase.auth.getSession();
  if (sessionRes.error || !sessionRes.data || !sessionRes.data.session) {
    return null;
  }

  const userRes = await supabase.auth.getUser();
  if (userRes.error || !userRes.data || !userRes.data.user) {
    try {
      await supabase.auth.signOut();
    } catch (_) {}
    return null;
  }

  const adminCheckRes = await supabase.rpc("meldotmy_admin_semak");
  if (adminCheckRes.error || adminCheckRes.data !== true) {
    try {
      await supabase.auth.signOut();
    } catch (_) {}
    return null;
  }

  return userRes.data.user;
}

export async function notifyServerLogout() {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, FETCH_TIMEOUT_MS);

  try {
    const response = await window.fetch(LOGOUT_ENDPOINT, {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        Accept: "application/json"
      },
      signal: controller.signal
    });
    return response.ok;
  } catch (_) {
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}