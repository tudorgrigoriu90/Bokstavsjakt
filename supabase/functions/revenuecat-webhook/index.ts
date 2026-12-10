// Supabase Edge Function (Deno): RevenueCat → entitlements (BJ-260). Thin wiring only; the logic
// and its tests live in ../_shared/revenuecat.ts. Deploy with `--no-verify-jwt` (RevenueCat sends
// our shared secret, not a Supabase JWT). Secrets: REVENUECAT_WEBHOOK_SECRET (required),
// REVENUECAT_ALLOW_SANDBOX (optional "true", closed testing only); SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
// provided by Supabase.
import { handleWebhook, restApply } from '../_shared/revenuecat.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): unknown;
};

Deno.serve(async (req: Request): Promise<Response> => {
  const result = await handleWebhook(
    {
      method: req.method,
      authorization: req.headers.get('authorization'),
      readBody: () => req.text(),
    },
    {
      secret: Deno.env.get('REVENUECAT_WEBHOOK_SECRET'),
      allowSandbox: Deno.env.get('REVENUECAT_ALLOW_SANDBOX') === 'true',
      apply: restApply(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        fetch,
      ),
    },
  );
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { 'content-type': 'application/json' },
  });
});
