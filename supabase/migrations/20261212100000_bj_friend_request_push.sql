-- BJ-454 · Friend request push (FR-101, ADR 0010, OQ-84).
-- * A new friend request queues one push in push_outbox for the other player when they turned
--   friend notifications on (the BJ-241 switch stores their token); nothing otherwise.
-- * At most one per sender per day (rate_limit_events 'friend_request_push', scope = addressee),
--   so cancelling and asking again cannot spam. A request answered by asking back is accepted at
--   once and queues nothing. Blocks: send_friend_request refuses across a block, and a block drops
--   anything still queued between the two (BJ-241 trigger).
-- * The push-sender Edge Function writes "<nickname> vill bli din vän i Kubi" and the tap opens
--   the friends list. Like room invites, nothing is sent until the Expo processor is confirmed.

create or replace function bj.queue_friend_request_push(p_uid uuid, p_other uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.push_tokens where user_id = p_other) then
    return;
  end if;
  if exists (select 1 from public.rate_limit_events
              where user_id = p_uid and action = 'friend_request_push' and scope = p_other::text
                and created_at > bj.now() - interval '1 day') then
    return;
  end if;
  perform bj.rate_limit_record(p_uid, 'friend_request_push', p_other::text);
  insert into public.push_outbox (user_id, from_id, payload, created_at)
  select p_other, p_uid,
         pg_catalog.jsonb_build_object('kind', 'friend_request', 'fromNickname', pr.nickname),
         bj.now()
    from public.profiles pr
   where pr.id = p_uid;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: send_friend_request({ userId }) (BJ-223) now queues the push.
-------------------------------------------------------------------------------------------------
create or replace function public.send_friend_request(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_other uuid;
  v_f public.friendships;
begin
  perform bj.check_payload(p, array['userId'], array['userId']);
  v_other := bj.p_uuid(p, 'userId');
  if v_other = v_uid or not exists (select 1 from public.profiles where id = v_other) then
    perform bj.raise('invalid_payload', '{"field": "userId"}');
  end if;
  perform bj.check_not_banned(v_uid);

  v_f := bj.friendship(v_uid, v_other);
  if v_f.status = 'accepted' or (v_f.status = 'pending' and v_f.requester_id = v_uid) then
    return pg_catalog.jsonb_build_object('status', v_f.status);
  end if;
  if bj.blocked_either(v_uid, v_other) then
    perform bj.raise('friend_not_allowed');
  end if;
  if v_f.status = 'pending' then -- they asked me first: that is a yes both ways
    update public.friendships set status = 'accepted', accepted_at = bj.now()
     where requester_id = v_other and addressee_id = v_uid;
    return '{"status": "accepted"}';
  end if;
  if bj.last_played_together(v_uid, v_other) is null then
    perform bj.raise('friend_not_allowed');
  end if;
  if (select count(*) from public.friendships
       where v_uid in (requester_id, addressee_id)) >= 100 then
    perform bj.raise('friend_limit');
  end if;
  perform bj.ensure_profile_row(v_uid);
  insert into public.friendships (requester_id, addressee_id, status, created_at)
  values (v_uid, v_other, 'pending', bj.now());
  perform bj.queue_friend_request_push(v_uid, v_other);
  return '{"status": "pending"}';
end
$$;

call bj.lockdown();
