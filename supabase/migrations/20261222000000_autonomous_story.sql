-- Autonomous authored conversations. State and message insertion commit together.
alter table public.sheshe_sessions add column story jsonb;

-- The first read after a long absence also leaves breathing room after delivered replies.
create or replace function public.sheshe_flush_outbox(p_user uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare v record; v_group boolean:=false;
begin
  perform 1 from public.sheshe_sessions where user_id=p_user for update;
  for v in select * from public.sheshe_outbox where user_id=p_user and deliver_at<=clock_timestamp() order by deliver_at,id for update loop
    perform public.sheshe_add_message(p_user,v.thread_id,v.item->>'sender',v.item->>'text','text',v.item->>'reply_to',v.times);
    if v.thread_id='group' then v_group:=true; end if;
    delete from public.sheshe_outbox where id=v.id;
  end loop;
  if v_group then
    update public.sheshe_sessions set story=jsonb_set(story,'{nextAt}',to_jsonb(greatest((story->>'nextAt')::bigint,floor(extract(epoch from clock_timestamp())*1000)::bigint+18000)))
    where user_id=p_user and story is not null and not coalesce((story->>'finished')::boolean,false);
  end if;
end $$;

create function public.sheshe_story_status(p_user uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('story',s.story,'profile',s.profile,
    'busyUntil',coalesce((select floor(extract(epoch from max(deliver_at))*1000)::bigint from public.sheshe_outbox where user_id=p_user and thread_id='group'),0),
    'pending',exists(select 1 from public.sheshe_turns where user_id=p_user and thread_id='group' and status='pending' and updated_at>now()-interval '90 seconds'))
  from public.sheshe_sessions s where s.user_id=p_user;
$$;

create function public.sheshe_story_save(p_user uuid,p_expected jsonb,p_next jsonb,p_messages jsonb,p_interrupt boolean default false) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare v_current jsonb; v_item jsonb; v_row public.sheshe_messages;
begin
  select story into v_current from public.sheshe_sessions where user_id=p_user for update;
  if not found or v_current is distinct from p_expected then return false; end if;
  if p_interrupt then
    if jsonb_array_length(p_messages)>0 then raise exception 'interrupt cannot insert messages'; end if;
  elsif exists(select 1 from public.sheshe_turns where user_id=p_user and thread_id='group' and status='pending' and updated_at>now()-interval '90 seconds')
     or exists(select 1 from public.sheshe_outbox where user_id=p_user and thread_id='group') then
    -- Updating a pause is fine, but never let an authored line overtake a generated answer.
    if jsonb_array_length(p_messages)>0 then return false; end if;
  end if;
  for v_item in select value from jsonb_array_elements(p_messages) loop
    v_row:=public.sheshe_add_message(p_user,'group',v_item->>'sender',v_item->>'text','text',null,'["00:00","00:00","00:00","00:00"]');
    update public.sheshe_messages set created_at=to_timestamp((v_item->>'at')::double precision/1000),
      display_time=to_char(to_timestamp((v_item->>'at')::double precision/1000) at time zone 'Asia/Seoul','HH24:MI') where id=v_row.id;
  end loop;
  update public.sheshe_sessions set story=p_next where user_id=p_user;
  return true;
end $$;

-- Always create the group thread even when the new experience has no prerecorded backlog.
create or replace function public.sheshe_ensure_session(p_user uuid,p_profile jsonb,p_characters jsonb,p_seed jsonb,p_times jsonb) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare v_created integer;
begin
  insert into public.sheshe_sessions(user_id,profile) values(p_user,p_profile) on conflict do nothing;
  get diagnostics v_created=row_count;
  if v_created=1 then
    insert into public.sheshe_threads(user_id,id) values(p_user,'group');
    insert into public.sheshe_relations(user_id,character_id) select p_user,value from jsonb_array_elements_text(p_characters);
    perform public.sheshe_add_messages(p_user,'group',p_seed,p_times);
  end if;
  return public.sheshe_session_json(p_user);
end $$;

-- Keep the old function signature for clients; new conversations use real Korean wall time.
create or replace function public.sheshe_add_message(p_user uuid,p_thread text,p_sender text,p_text text,p_kind text,p_reply_to text,p_times jsonb)
returns public.sheshe_messages language plpgsql set search_path = public, pg_temp as $$
declare v_row public.sheshe_messages;
begin
  insert into public.sheshe_threads(user_id,id) values(p_user,p_thread) on conflict do nothing;
  insert into public.sheshe_messages(user_id,thread_id,sender,text,kind,reply_to,display_time)
  values(p_user,p_thread,p_sender,p_text,coalesce(p_kind,'text'),p_reply_to,to_char(clock_timestamp() at time zone 'Asia/Seoul','HH24:MI')) returning * into v_row;
  return v_row;
end $$;

create or replace function public.sheshe_reset(p_user uuid,p_characters jsonb,p_seed jsonb,p_times jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  perform 1 from public.sheshe_sessions where user_id=p_user for update;
  delete from public.sheshe_outbox where user_id=p_user;
  delete from public.sheshe_turns where user_id=p_user;
  delete from public.sheshe_messages where user_id=p_user;
  delete from public.sheshe_threads where user_id=p_user;
  delete from public.sheshe_relations where user_id=p_user;
  update public.sheshe_sessions set scene=0,day=1,turn_count=0,last_auto_turn=-9,auto_count=0,story=null where user_id=p_user;
  insert into public.sheshe_threads(user_id,id) values(p_user,'group');
  insert into public.sheshe_relations(user_id,character_id) select p_user,value from jsonb_array_elements_text(p_characters);
  perform public.sheshe_add_messages(p_user,'group',p_seed,p_times);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'sheshe\_%' loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    execute format('grant execute on function %s to service_role',f.sig);
  end loop;
end $$;
