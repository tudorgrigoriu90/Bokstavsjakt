// Supabase Edge Function (Deno): sends queued room-invite pushes (BJ-241). Thin wiring only; the
// logic and its tests live in ../_shared/push.ts. Deploy with `--no-verify-jwt`: a call only
// drains the queue the database already filled, so it needs no caller secret. The database pokes
// it every minute while the queue is not empty (app_config 'pushSender'). SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase; Expo needs no key.
import { drain, restDeps } from '../_shared/push.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): unknown;
};

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const result = await drain(
    restDeps(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      fetch,
    ),
  );
  return new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json' } });
});
