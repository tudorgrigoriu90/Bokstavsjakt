-- BJ-472 · get_daily says when today's attempt started (`startedAt`, only while not played) and
-- how many of its seconds are left by the server's clock (`secondsLeft`, so a phone clock that is
-- off does not matter), so the app resumes a running attempt with the server's clock, or says the attempt is used,
-- instead of offering Start and refusing the answers 90 s later (`too_late`). A later Start keeps
-- the first time: one attempt a day (BJ-405). Additive: older apps ignore the field.

create or replace function public.get_daily(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_lang text;
  v_c public.daily_challenges;
  v_result jsonb;
  v_started timestamptz;
begin
  perform bj.check_payload(p, array['lang', 'start'], array[]::text[]);
  v_lang := bj.p_lang(p);
  v_c := bj.ensure_daily(bj.local_date(bj.now(), v_lang), v_lang);
  v_result := bj.daily_result(v_c.date, v_uid, v_lang);
  if p ? 'start' and bj.p_bool(p, 'start') and v_result is null then
    perform bj.ensure_profile_row(v_uid);
    insert into public.daily_starts (lang, date, user_id, started_at)
    values (v_lang, v_c.date, v_uid, bj.now())
    on conflict (lang, date, user_id) do nothing;
  end if;
  if v_result is null then
    select started_at into v_started from public.daily_starts
     where lang = v_lang and date = v_c.date and user_id = v_uid;
  end if;
  return pg_catalog.jsonb_build_object(
    'date', pg_catalog.to_char(v_c.date, 'YYYY-MM-DD'), 'letter', v_c.letter,
    'categories', v_c.categories, 'played', v_result is not null)
    || case when v_result is null then '{}'::jsonb
            else pg_catalog.jsonb_build_object('result', v_result) end
    || case when v_started is null then '{}'::jsonb
            else pg_catalog.jsonb_build_object(
              'startedAt', bj.iso(v_started),
              'secondsLeft', greatest(0, pg_catalog.ceil(extract(epoch from
                v_started + make_interval(secs => bj.config_int('daily', 'seconds', 90))
                - bj.now()))::integer)) end;
end
$$;

call bj.lockdown();
