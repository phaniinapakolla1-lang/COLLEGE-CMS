/**
 * Optional Cloudflare Worker Cron Keep-Alive for Supabase Free Tier
 * Prevents Supabase Free Tier from auto-pausing after 7 days of inactivity during college vacations.
 *
 * Deploy as a tiny separate Cloudflare Worker with Cron Trigger: "0 6 */3 * *" (every 3 days at 6 AM UTC)
 * and Environment Variables: SUPABASE_URL, SUPABASE_ANON_KEY.
 */
export default {
  async scheduled(_event, env) {
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return;
    await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/get_public_college_branding`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
  },
};
