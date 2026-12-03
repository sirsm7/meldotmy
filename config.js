(function () {
  "use strict";

  const CONFIG_ENDPOINT = "/api/config";
  const FETCH_TIMEOUT_MS = 10000;
  const AUTH_STORAGE_KEY = "meldotmy-superadmin-auth";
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
      getItem: function (key) {
        return Object.prototype.hasOwnProperty.call(fallbackMemoryStorage, key)
          ? fallbackMemoryStorage[key]
          : null;
      },
      setItem: function (key, value) {
        fallbackMemoryStorage[key] = String(value);
      },
      removeItem: function (key) {
        delete fallbackMemoryStorage[key];
      }
    };
  }

  async function loadEnvironmentConfig() {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(function () {
      controller.abort();
    }, FETCH_TIMEOUT_MS);

    let response;
    try {
      response = await window.fetch(CONFIG_ENDPOINT, {
        method: "GET",
        cache: "no-store",
        headers: {
          "Accept": "application/json"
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
    const gasEndpointUrl = typeof payload.GAS_ENDPOINT_URL === "string" ? payload.GAS_ENDPOINT_URL.trim() : "";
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

    if (gasEndpointUrl) {
      frozenEnv.GAS_ENDPOINT_URL = gasEndpointUrl;
    }

    if (turnstileSiteKey) {
      frozenEnv.TURNSTILE_SITE_KEY = turnstileSiteKey;
    }

    Object.freeze(frozenEnv);
    window.__ENV = frozenEnv;
    return frozenEnv;
  }

  window.ENV_READY = loadEnvironmentConfig();

  window.getSupabaseClient = async function () {
    const env = await window.ENV_READY;
    if (supabaseClientInstance) {
      return supabaseClientInstance;
    }
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("Pustaka klien Supabase tidak dimuatkan.");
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
    supabaseClientInstance = window.supabase.createClient(
      env.SUPABASE_URL,
      env.SUPABASE_ANON_KEY,
      clientOptions
    );
    window._supabase = supabaseClientInstance;
    return supabaseClientInstance;
  };

  window.verifySuperAdminServer = async function () {
    const supabase = await window.getSupabaseClient();
    const sessionRes = await supabase.auth.getSession();
    if (sessionRes.error || !sessionRes.data || !sessionRes.data.session) {
      return null;
    }
    const userRes = await supabase.auth.getUser();
    if (userRes.error || !userRes.data || !userRes.data.user) {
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
  };

  window.getAuthenticatedAdmin = window.verifySuperAdminServer;
})();