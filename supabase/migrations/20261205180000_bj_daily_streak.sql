-- BJ-215 · Daily streak (FR-073): consecutive Europe/Stockholm days with a daily submission.
-- Stored per user in daily_streaks, because individual daily answers are deleted after 7 days
-- (BJ-310); updated by a trigger on each new daily_answers row. Reading: the stored streak while
-- its last day is today or yesterday (today may still be played), otherwise 0. Deleted with the
-- account (cascade, "Radera mina data").

create table public.daily_streaks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  streak integer not null check (streak >= 1),
  last_date date not null
);

create or replace function bj.tg_daily_answers_streak() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.daily_streaks (user_id, streak, last_date)
  values (new.user_id, 1, new.date)
  on conflict (user_id) do update
    set streak = case when public.daily_streaks.last_date = excluded.last_date - 1
                      then public.daily_streaks.streak + 1
                      when public.daily_streaks.last_date = excluded.last_date
                      then public.daily_streaks.streak
                      else 1 end,
        last_date = greatest(public.daily_streaks.last_date, excluded.last_date);
  return null;
end
$$;

create trigger daily_answers_streak after insert on public.daily_answers
  for each row execute function bj.tg_daily_answers_streak();

-- Replaces BJ-212's placeholder.
create or replace function bj.daily_streak(p_uid uuid) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce((select streak from public.daily_streaks
                    where user_id = p_uid
                      and last_date >= bj.stockholm_date(bj.now()) - 1), 0)
$$;

call bj.lockdown();
