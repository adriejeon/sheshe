-- Durable delayed replies: reserve no message sequence until a bubble actually arrives.
create table public.sheshe_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.sheshe_sessions(user_id) on delete cascade,
  thread_id text not null,
  item jsonb not null,
  times jsonb not null,
  deliver_at timestamptz not null
);
create index sheshe_outbox_due on public.sheshe_outbox(user_id, deliver_at, id);
alter table public.sheshe_outbox enable row level security;
revoke all on public.sheshe_outbox from public, anon, authenticated;
grant all on public.sheshe_outbox to service_role;
revoke all on sequence public.sheshe_outbox_id_seq from public, anon, authenticated;
grant all on sequence public.sheshe_outbox_id_seq to service_role;

create function public.sheshe_flush_outbox(p_user uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare v record;
begin
  perform 1 from public.sheshe_sessions where user_id = p_user for update;
  for v in select * from public.sheshe_outbox where user_id = p_user and deliver_at <= clock_timestamp() order by deliver_at, id for update loop
    perform public.sheshe_add_message(p_user, v.thread_id, v.item ->> 'sender', v.item ->> 'text', 'text', v.item ->> 'reply_to', v.times);
    delete from public.sheshe_outbox where id = v.id;
  end loop;
end $$;

create function public.sheshe_pending_replies(p_user uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select thread_id as "threadId", floor(extract(epoch from min(deliver_at)) * 1000)::bigint as "deliverAt"
    from public.sheshe_outbox where user_id = p_user group by thread_id
  ) x;
$$;

create or replace function public.sheshe_add_messages(p_user uuid, p_thread text, p_items jsonb, p_times jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
declare v_item jsonb;
begin
  for v_item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(value, ord) order by ord loop
    if v_item ? 'deliver_at' then
      insert into public.sheshe_outbox(user_id, thread_id, item, times, deliver_at)
      values (p_user, p_thread, v_item, p_times, to_timestamp((v_item ->> 'deliver_at')::double precision / 1000));
    else
      perform public.sheshe_add_message(p_user, p_thread, v_item ->> 'sender', v_item ->> 'text', v_item ->> 'kind', v_item ->> 'reply_to', p_times);
    end if;
  end loop;
end $$;

create or replace function public.sheshe_begin_turn(p_user uuid, p_request_id text, p_thread text, p_text text, p_reply_to text, p_times jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_turn public.sheshe_turns; v_msg public.sheshe_messages; v_reply text;
begin
  perform 1 from public.sheshe_sessions where user_id = p_user for update;
  if exists (select 1 from public.sheshe_turns where user_id = p_user and request_id <> p_request_id and status = 'pending' and updated_at > now() - interval '90 seconds') then
    return jsonb_build_object('status', 'busy');
  end if;
  select * into v_turn from public.sheshe_turns where user_id = p_user and request_id = p_request_id for update;
  if found then
    if v_turn.status = 'done' then return jsonb_build_object('status', 'done'); end if;
    select * into v_msg from public.sheshe_messages where id = v_turn.user_message_id and user_id = p_user;
    if not found or v_turn.thread_id <> p_thread or v_msg.text <> p_text then return jsonb_build_object('status', 'conflict'); end if;
    if v_turn.status = 'pending' and v_turn.updated_at > now() - interval '90 seconds' then return jsonb_build_object('status', 'busy'); end if;
    update public.sheshe_turns set status = 'pending', updated_at = now() where user_id = p_user and request_id = p_request_id;
  else
    begin
      delete from public.sheshe_outbox where user_id = p_user and thread_id = p_thread;
      if p_reply_to is not null then
        select id into v_reply from public.sheshe_messages where id = p_reply_to and user_id = p_user and thread_id = p_thread;
      end if;
      v_msg := public.sheshe_add_message(p_user, p_thread, 'user', p_text, 'text', v_reply, p_times);
      insert into public.sheshe_turns (user_id, request_id, thread_id, user_message_id, status) values (p_user, p_request_id, p_thread, v_msg.id, 'pending');
    exception when unique_violation then
      -- 같은 요청이 동시에 들어와 먼저 기록됨. 방금 넣은 메시지는 이 블록과 함께 되돌려진다.
      return jsonb_build_object('status', 'busy');
    end;
  end if;
  return jsonb_build_object('status', 'run', 'user_message_id', v_msg.id, 'reply_to', v_msg.reply_to,
    'reply_target', (select jsonb_build_object('id', id, 'sender', sender, 'text', text) from public.sheshe_messages where id = v_msg.reply_to and user_id = p_user and thread_id = p_thread),
    'reply_sender', (select sender from public.sheshe_messages where id = v_msg.reply_to and user_id = p_user));
end $$;


-- Bound read acknowledgement: an unseen concurrent arrival stays unread.
create function public.sheshe_mark_read_through(p_user uuid, p_thread text, p_through bigint) returns void
language sql set search_path = public, pg_temp as $$
  update public.sheshe_threads t set read_seq = greatest(t.read_seq, least(greatest(p_through, 0),
    coalesce((select max(seq) from public.sheshe_messages m where m.user_id = p_user and m.thread_id = p_thread), 0)))
  where t.user_id = p_user and t.id = p_thread;
$$;

create or replace function public.sheshe_reset(p_user uuid, p_characters jsonb, p_seed jsonb, p_times jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
begin
  delete from public.sheshe_outbox where user_id = p_user;
  delete from public.sheshe_turns where user_id = p_user;
  delete from public.sheshe_messages where user_id = p_user;
  delete from public.sheshe_threads where user_id = p_user;
  delete from public.sheshe_relations where user_id = p_user;
  update public.sheshe_sessions set scene = 0, day = 1, turn_count = 0, last_auto_turn = -9, auto_count = 0 where user_id = p_user;
  insert into public.sheshe_relations (user_id, character_id) select p_user, value from jsonb_array_elements_text(p_characters);
  perform public.sheshe_add_messages(p_user, 'group', p_seed, p_times);
end $$;


create or replace function public.sheshe_advance_scene(p_user uuid, p_from integer, p_next integer, p_day_inc integer, p_seed jsonb, p_times jsonb)
returns boolean language plpgsql set search_path = public, pg_temp as $$
declare v_updated integer;
begin
  update public.sheshe_sessions set scene = p_next, day = day + p_day_inc where user_id = p_user and scene = p_from;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then return false; end if;
  delete from public.sheshe_outbox where user_id = p_user and thread_id = 'group';
  perform public.sheshe_add_messages(p_user, 'group', p_seed, p_times);
  return true;
end $$;


-- 함수는 service_role(Edge Function)만 실행한다. p_user를 인자로 받으므로 브라우저 역할에 열면 안 된다.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'sheshe\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
