export async function onRequestGet(context) {
  const env = context && context.env ? context.env : {};
  const supabaseUrl = typeof env.SUPABASE_URL === "string"
    ? env.SUPABASE_URL.trim().replace(/\/+$/, "")
    : "";
  const supabaseAnonKey = typeof env.SUPABASE_ANON_KEY === "string" ? env.SUPABASE_ANON_KEY.trim() : "";
  const supabaseSchema = typeof env.SUPABASE_SCHEMA === "string" ? env.SUPABASE_SCHEMA.trim() : "";
  const turnstileSiteKey = typeof env.TURNSTILE_SITE_KEY === "string" ? env.TURNSTILE_SITE_KEY.trim() : "";

  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow"
  };

  if (!supabaseUrl || !supabaseAnonKey || !supabaseSchema) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Konfigurasi persekitaran pelayan tidak lengkap."
      }),
      {
        status: 500,
        headers
      }
    );
  }

  const payload = {
    ok: true,
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: supabaseAnonKey,
    SUPABASE_SCHEMA: supabaseSchema
  };

  if (turnstileSiteKey) {
    payload.TURNSTILE_SITE_KEY = turnstileSiteKey;
  }

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers
  });
}