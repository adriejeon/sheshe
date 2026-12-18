-- sheshe: SQLite 스키마(server.mjs)를 Supabase Postgres로 옮긴다.
-- 새 테이블/함수만 만든다. 기존 객체를 지우거나 바꾸지 않는다(이름이 겹치면 실패하고 멈춘다).
-- 쓰기는 모두 Edge Function(service_role)이 sheshe_* 함수를 통해 수행한다.
-- 브라우저 역할(anon, authenticated)은 자기 세션·대화방·메시지 읽기만 가능하다.

create table public.sheshe_sessions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  profile jsonb not null,
  aliases jsonb not null default '{}'::jsonb,
  scene integer not null default 0,
  day integer not null default 1,
  turn_count integer not null default 0,
  last_auto_turn integer not null default -9,
  auto_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.sheshe_threads (
  user_id uuid not null references public.sheshe_sessions (user_id) on delete cascade,
  id text not null,
  read_seq bigint not null default 0,
  primary key (user_id, id)
);

create table public.sheshe_messages (
  seq bigint generated always as identity primary key,
  id text not null unique default ('msg_' || gen_random_uuid()::text),
  user_id uuid not null references public.sheshe_sessions (user_id) on delete cascade,
  thread_id text not null,
  sender text not null,
  text text not null,
  kind text not null default 'text',
  reply_to text,
  created_at timestamptz not null default now(),
  display_time text not null
);
create index sheshe_messages_lookup on public.sheshe_messages (user_id, thread_id, seq);

create table public.sheshe_relations (
  user_id uuid not null references public.sheshe_sessions (user_id) on delete cascade,
  character_id text not null,
  familiarity integer not null default 0,
  interest integer not null default 0,
  evidence jsonb not null default '[]'::jsonb,
  contacted boolean not null default false,
  primary key (user_id, character_id)
);

create table public.sheshe_turns (
  user_id uuid not null references public.sheshe_sessions (user_id) on delete cascade,
  request_id text not null,
  thread_id text not null,
  user_message_id text not null,
  status text not null check (status in ('pending', 'done', 'failed')),
  updated_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

-- 사용자별 일일 호출량. 대화를 초기화해도 남는다.
create table public.sheshe_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (user_id, day)
);

-- 전체 일일 호출량. 사용자 행과 분리해 두어, 익명 계정을 새로 만들거나 지워도 줄지 않는다.
create table public.sheshe_usage_daily (
  day date primary key,
  calls integer not null default 0
);

create table public.sheshe_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  favorite text,
  note text not null,
  created_at timestamptz not null default now()
);

-- ── RLS ──────────────────────────────────────────────────────────────
alter table public.sheshe_sessions enable row level security;
alter table public.sheshe_threads enable row level security;
alter table public.sheshe_messages enable row level security;
alter table public.sheshe_relations enable row level security;
alter table public.sheshe_turns enable row level security;
alter table public.sheshe_usage enable row level security;
alter table public.sheshe_usage_daily enable row level security;
alter table public.sheshe_feedback enable row level security;

revoke all on table
  public.sheshe_sessions, public.sheshe_threads, public.sheshe_messages, public.sheshe_relations,
  public.sheshe_turns, public.sheshe_usage, public.sheshe_usage_daily, public.sheshe_feedback
from anon, authenticated;

grant select on table public.sheshe_sessions, public.sheshe_threads, public.sheshe_messages to authenticated;

create policy sheshe_sessions_select_own on public.sheshe_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy sheshe_threads_select_own on public.sheshe_threads
  for select to authenticated using ((select auth.uid()) = user_id);
create policy sheshe_messages_select_own on public.sheshe_messages
  for select to authenticated using ((select auth.uid()) = user_id);
-- relations / turns / usage / usage_daily / feedback: 정책 없음 = 브라우저 역할은 접근 불가.

-- ── 함수 ─────────────────────────────────────────────────────────────
-- p_times: 장면별 시작 시각 배열(["10:42", ...]). 현재 장면은 DB의 sessions.scene으로 고른다.

create function public.sheshe_message_json(m public.sheshe_messages) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('seq', m.seq, 'id', m.id, 'thread_id', m.thread_id, 'sender', m.sender, 'text', m.text,
    'kind', m.kind, 'reply_to', m.reply_to, 'created_at', floor(extract(epoch from m.created_at) * 1000)::bigint, 'display_time', m.display_time);
$$;

create function public.sheshe_add_message(p_user uuid, p_thread text, p_sender text, p_text text, p_kind text, p_reply_to text, p_times jsonb)
returns public.sheshe_messages language plpgsql set search_path = public, pg_temp as $$
declare
  v_scene integer; v_count integer; v_parts text[]; v_minute integer; v_row public.sheshe_messages;
begin
  select scene into strict v_scene from public.sheshe_sessions where user_id = p_user;
  select count(*) into v_count from public.sheshe_messages where user_id = p_user and thread_id = p_thread;
  v_parts := string_to_array(p_times ->> v_scene, ':');
  v_minute := (v_parts[1]::integer * 60 + v_parts[2]::integer + v_count / 8) % 1440;
  insert into public.sheshe_threads (user_id, id) values (p_user, p_thread) on conflict do nothing;
  insert into public.sheshe_messages (user_id, thread_id, sender, text, kind, reply_to, display_time)
  values (p_user, p_thread, p_sender, p_text, coalesce(p_kind, 'text'), p_reply_to,
    lpad((v_minute / 60)::text, 2, '0') || ':' || lpad((v_minute % 60)::text, 2, '0'))
  returning * into v_row;
  return v_row;
end $$;

-- p_items: [{sender, text, kind?, reply_to?}]
create function public.sheshe_add_messages(p_user uuid, p_thread text, p_items jsonb, p_times jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
declare v_item jsonb;
begin
  for v_item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(value, ord) order by ord loop
    perform public.sheshe_add_message(p_user, p_thread, v_item ->> 'sender', v_item ->> 'text', v_item ->> 'kind', v_item ->> 'reply_to', p_times);
  end loop;
end $$;

create function public.sheshe_session_json(p_user uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select to_jsonb(s) - 'user_id' - 'created_at' from public.sheshe_sessions s where s.user_id = p_user;
$$;

-- 세션이 없으면 만들고 첫 장면을 채운다. 동시에 두 번 불려도 한 번만 채운다.
create function public.sheshe_ensure_session(p_user uuid, p_profile jsonb, p_characters jsonb, p_seed jsonb, p_times jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare v_created integer;
begin
  insert into public.sheshe_sessions (user_id, profile) values (p_user, p_profile) on conflict (user_id) do nothing;
  get diagnostics v_created = row_count;
  if v_created = 1 then
    insert into public.sheshe_relations (user_id, character_id) select p_user, value from jsonb_array_elements_text(p_characters);
    perform public.sheshe_add_messages(p_user, 'group', p_seed, p_times);
  end if;
  return public.sheshe_session_json(p_user);
end $$;

create function public.sheshe_snapshot(p_user uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'session', public.sheshe_session_json(p_user),
    'threads', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'read_seq', t.read_seq)) from public.sheshe_threads t where t.user_id = p_user), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(public.sheshe_message_json(m) order by m.seq)
      from (select * from public.sheshe_messages where user_id = p_user order by seq desc limit 1200) m), '[]'::jsonb),
    'calls', coalesce((select u.calls from public.sheshe_usage u where u.user_id = p_user and u.day = (now() at time zone 'Asia/Seoul')::date), 0));
$$;

-- AI 입력에 쓰는 기록. 단톡 24개, 해당 개인톡 18개, 등장 캐릭터와의 관계.
create function public.sheshe_context(p_user uuid, p_thread text, p_cast jsonb) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'group_history', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'text', m.text) order by m.seq)
      from (select * from public.sheshe_messages where user_id = p_user and thread_id = 'group' order by seq desc limit 24) m), '[]'::jsonb),
    'own_history', case when p_thread = 'group' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'text', m.text) order by m.seq)
      from (select * from public.sheshe_messages where user_id = p_user and thread_id = p_thread order by seq desc limit 18) m), '[]'::jsonb) end,
    'relations', coalesce((select jsonb_object_agg(r.character_id, jsonb_build_object('familiarity', r.familiarity, 'interest', r.interest, 'evidence', r.evidence))
      from public.sheshe_relations r where r.user_id = p_user and r.character_id in (select jsonb_array_elements_text(p_cast))), '{}'::jsonb));
$$;

-- 한 요청(request_id)을 한 번만 처리하게 한다.
--  done: 이미 끝남 / run: 지금 처리 / busy: 같은 요청이 처리 중 / conflict: 같은 ID에 다른 내용
create function public.sheshe_begin_turn(p_user uuid, p_request_id text, p_thread text, p_text text, p_reply_to text, p_times jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_turn public.sheshe_turns; v_msg public.sheshe_messages; v_reply text;
begin
  select * into v_turn from public.sheshe_turns where user_id = p_user and request_id = p_request_id for update;
  if found then
    if v_turn.status = 'done' then return jsonb_build_object('status', 'done'); end if;
    select * into v_msg from public.sheshe_messages where id = v_turn.user_message_id and user_id = p_user;
    if not found or v_turn.thread_id <> p_thread or v_msg.text <> p_text then return jsonb_build_object('status', 'conflict'); end if;
    if v_turn.status = 'pending' and v_turn.updated_at > now() - interval '90 seconds' then return jsonb_build_object('status', 'busy'); end if;
    update public.sheshe_turns set status = 'pending', updated_at = now() where user_id = p_user and request_id = p_request_id;
  else
    begin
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
    'reply_sender', (select sender from public.sheshe_messages where id = v_msg.reply_to and user_id = p_user));
end $$;

-- 호출 한도 예약. 하루 합계 행을 잠가 모든 예약을 직렬화하므로 사용자별·전체 한도가 원자적으로 지켜진다.
create function public.sheshe_reserve_call(p_user uuid, p_per_user integer, p_per_day integer)
returns text language plpgsql set search_path = public, pg_temp as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date; v_total integer; v_used integer;
begin
  insert into public.sheshe_usage_daily (day) values (v_day) on conflict (day) do nothing;
  select calls into v_total from public.sheshe_usage_daily where day = v_day for update;
  select calls into v_used from public.sheshe_usage where user_id = p_user and day = v_day;
  if coalesce(v_used, 0) >= p_per_user then return 'session_limit'; end if;
  if v_total >= p_per_day then return 'daily_limit'; end if;
  update public.sheshe_usage_daily set calls = calls + 1 where day = v_day;
  insert into public.sheshe_usage (user_id, day, calls) values (p_user, v_day, 1)
  on conflict (user_id, day) do update set calls = public.sheshe_usage.calls + 1;
  return 'ok';
end $$;

create function public.sheshe_record_usage(p_user uuid, p_input bigint, p_output bigint)
returns void language sql set search_path = public, pg_temp as $$
  update public.sheshe_usage set input_tokens = input_tokens + greatest(coalesce(p_input, 0), 0), output_tokens = output_tokens + greatest(coalesce(p_output, 0), 0)
  where user_id = p_user and day = (now() at time zone 'Asia/Seoul')::date;
$$;

-- p_messages: [{sender, text, reply_to}], p_relations: [{id, delta, entry}]
create function public.sheshe_complete_turn(p_user uuid, p_request_id text, p_thread text, p_messages jsonb, p_relations jsonb, p_times jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
declare v_rel jsonb;
begin
  perform public.sheshe_add_messages(p_user, p_thread, p_messages, p_times);
  for v_rel in select value from jsonb_array_elements(coalesce(p_relations, '[]'::jsonb)) loop
    update public.sheshe_relations r set
      familiarity = r.familiarity + 1,
      interest = greatest(0, least(30, r.interest + greatest(-4, least(3, (v_rel ->> 'delta')::integer)))),
      evidence = (select coalesce(jsonb_agg(x.e order by x.ord), '[]'::jsonb)
        from (select e, ord from jsonb_array_elements(r.evidence || jsonb_build_array(v_rel -> 'entry')) with ordinality as t(e, ord) order by ord desc limit 8) x)
    where r.user_id = p_user and r.character_id = v_rel ->> 'id';
  end loop;
  update public.sheshe_sessions set turn_count = turn_count + 1 where user_id = p_user;
  update public.sheshe_turns set status = 'done', updated_at = now() where user_id = p_user and request_id = p_request_id;
end $$;

create function public.sheshe_fail_turn(p_user uuid, p_request_id text)
returns void language sql set search_path = public, pg_temp as $$
  update public.sheshe_turns set status = 'failed', updated_at = now() where user_id = p_user and request_id = p_request_id and status = 'pending';
$$;

-- 먼저 개인톡을 보낼 캐릭터(없으면 null). 조건은 server.mjs의 maybeContact와 같다.
create function public.sheshe_contact_candidate(p_user uuid, p_excluded jsonb)
returns text language sql stable set search_path = public, pg_temp as $$
  select r.character_id
  from public.sheshe_relations r join public.sheshe_sessions s on s.user_id = r.user_id
  where r.user_id = p_user and s.auto_count < 2 and s.turn_count - s.last_auto_turn >= 3
    and r.familiarity >= 2 and r.interest >= 4 and not r.contacted
    and r.character_id not in (select jsonb_array_elements_text(coalesce(p_excluded, '[]'::jsonb)))
    and not exists (select 1 from public.sheshe_threads t where t.user_id = p_user and t.id = r.character_id)
  order by r.interest desc, r.familiarity desc, r.character_id
  limit 1;
$$;

create function public.sheshe_auto_contact(p_user uuid, p_character text, p_messages jsonb, p_times jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
begin
  perform public.sheshe_add_messages(p_user, p_character, p_messages, p_times);
  update public.sheshe_relations set contacted = true where user_id = p_user and character_id = p_character;
  update public.sheshe_sessions set auto_count = auto_count + 1, last_auto_turn = turn_count where user_id = p_user;
end $$;

create function public.sheshe_set_profile(p_user uuid, p_profile jsonb)
returns void language sql set search_path = public, pg_temp as $$
  update public.sheshe_sessions set profile = p_profile where user_id = p_user;
$$;

create function public.sheshe_set_alias(p_user uuid, p_character text, p_alias text)
returns void language sql set search_path = public, pg_temp as $$
  update public.sheshe_sessions set aliases = case when coalesce(p_alias, '') = '' then aliases - p_character
    else jsonb_set(aliases, array[p_character], to_jsonb(p_alias)) end
  where user_id = p_user;
$$;

create function public.sheshe_open_thread(p_user uuid, p_thread text)
returns void language sql set search_path = public, pg_temp as $$
  insert into public.sheshe_threads (user_id, id) values (p_user, p_thread) on conflict do nothing;
$$;

create function public.sheshe_mark_read(p_user uuid, p_thread text)
returns void language sql set search_path = public, pg_temp as $$
  update public.sheshe_threads t set read_seq = coalesce((select max(seq) from public.sheshe_messages m where m.user_id = p_user and m.thread_id = p_thread), 0)
  where t.user_id = p_user and t.id = p_thread;
$$;

-- 현재 장면이 p_from일 때만 넘긴다(중복 요청으로 두 번 넘어가지 않게).
create function public.sheshe_advance_scene(p_user uuid, p_from integer, p_next integer, p_day_inc integer, p_seed jsonb, p_times jsonb)
returns boolean language plpgsql set search_path = public, pg_temp as $$
declare v_updated integer;
begin
  update public.sheshe_sessions set scene = p_next, day = day + p_day_inc where user_id = p_user and scene = p_from;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then return false; end if;
  perform public.sheshe_add_messages(p_user, 'group', p_seed, p_times);
  return true;
end $$;

create function public.sheshe_add_feedback(p_user uuid, p_favorite text, p_note text)
returns void language sql set search_path = public, pg_temp as $$
  insert into public.sheshe_feedback (user_id, favorite, note) values (p_user, p_favorite, p_note);
$$;

-- 이 사용자의 대화만 처음으로 되돌린다. 프로필·별명·호출량은 남긴다.
create function public.sheshe_reset(p_user uuid, p_characters jsonb, p_seed jsonb, p_times jsonb)
returns void language plpgsql set search_path = public, pg_temp as $$
begin
  delete from public.sheshe_turns where user_id = p_user;
  delete from public.sheshe_messages where user_id = p_user;
  delete from public.sheshe_threads where user_id = p_user;
  delete from public.sheshe_relations where user_id = p_user;
  update public.sheshe_sessions set scene = 0, day = 1, turn_count = 0, last_auto_turn = -9, auto_count = 0 where user_id = p_user;
  insert into public.sheshe_relations (user_id, character_id) select p_user, value from jsonb_array_elements_text(p_characters);
  perform public.sheshe_add_messages(p_user, 'group', p_seed, p_times);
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
