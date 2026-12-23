-- 자동 단톡의 답장(인용) 연결.
-- 준비된 대사가 앞사람의 특정 말에 답할 때, 실제로 저장된 그 메시지의 id를 reply_to로 남긴다.
-- 표와 기존 메시지·진행도는 바꾸지 않는다. 함수 두 개의 본문만 교체한다.
-- (단톡을 보고 있는 동안에만 진행하는 기록은 진행도 story 안의 watch·seenAt에 들어가며 DB 변경이 필요 없다.)

-- 진행도와 함께 최근 단톡 메시지 12개(id·인물·내용)를 돌려준다. 답장으로 이을 실제 메시지를 여기서 찾는다.
create or replace function public.sheshe_story_status(p_user uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('story',s.story,'profile',s.profile,
    'busyUntil',coalesce((select floor(extract(epoch from max(deliver_at))*1000)::bigint from public.sheshe_outbox where user_id=p_user and thread_id='group'),0),
    'pending',exists(select 1 from public.sheshe_turns where user_id=p_user and thread_id='group' and status='pending' and updated_at>now()-interval '90 seconds'),
    'recent',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'sender',m.sender,'text',m.text) order by m.seq)
      from (select * from public.sheshe_messages where user_id=p_user and thread_id='group' order by seq desc limit 12) m),'[]'::jsonb))
  from public.sheshe_sessions s where s.user_id=p_user;
$$;

-- 대사의 reply_to는 이 사용자의 단톡에 실제로 있는 메시지일 때만 저장한다. 없으면 답장 없이 저장한다.
create or replace function public.sheshe_story_save(p_user uuid,p_expected jsonb,p_next jsonb,p_messages jsonb,p_interrupt boolean default false) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare v_current jsonb; v_item jsonb; v_row public.sheshe_messages; v_reply text;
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
    select id into v_reply from public.sheshe_messages where user_id=p_user and thread_id='group' and id=v_item->>'reply_to';
    v_row:=public.sheshe_add_message(p_user,'group',v_item->>'sender',v_item->>'text','text',v_reply,'["00:00","00:00","00:00","00:00"]');
    update public.sheshe_messages set created_at=to_timestamp((v_item->>'at')::double precision/1000),
      display_time=to_char(to_timestamp((v_item->>'at')::double precision/1000) at time zone 'Asia/Seoul','HH24:MI') where id=v_row.id;
  end loop;
  update public.sheshe_sessions set story=p_next where user_id=p_user;
  return true;
end $$;

revoke all on function public.sheshe_story_status(uuid) from public,anon,authenticated;
grant execute on function public.sheshe_story_status(uuid) to service_role;
revoke all on function public.sheshe_story_save(uuid,jsonb,jsonb,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.sheshe_story_save(uuid,jsonb,jsonb,jsonb,boolean) to service_role;
