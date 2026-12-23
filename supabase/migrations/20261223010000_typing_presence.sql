-- 입력 중 표시와 답장 뒤 여백.
-- 예약한 답장(item)에 typing_at(입력 시작 시각, ms)과 quiet_ms(도착 뒤 준비된 대화를 멈춰 둘 시간)를 함께 저장한다.
-- 두 값 모두 선택 항목이라 표와 기존 예약분·메시지·진행도는 바꾸지 않는다. 함수 본문만 교체한다.

-- 방마다 가장 먼저 도착할 한 건의 시각과 인물만 알려 준다. 아직 도착하지 않은 대사 내용은 내보내지 않는다.
create or replace function public.sheshe_pending_replies(p_user uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select distinct on (thread_id) thread_id as "threadId",
      floor(extract(epoch from deliver_at) * 1000)::bigint as "deliverAt",
      item ->> 'sender' as "sender", (item ->> 'typing_at')::bigint as "typingAt"
    from public.sheshe_outbox where user_id = p_user order by thread_id, deliver_at, id
  ) x;
$$;

-- 단톡 답장이 도착하면 그 답장이 정한 시간만큼(없으면 18초) 준비된 대화를 미룬다.
create or replace function public.sheshe_flush_outbox(p_user uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare v record; v_row public.sheshe_messages; v_quiet bigint:=0;
begin
  perform 1 from public.sheshe_sessions where user_id=p_user for update;
  for v in select * from public.sheshe_outbox where user_id=p_user and deliver_at<=clock_timestamp() order by deliver_at,id for update loop
    v_row:=public.sheshe_add_message(p_user,v.thread_id,v.item->>'sender',v.item->>'text','text',v.item->>'reply_to',v.times);
    update public.sheshe_messages set created_at=v.deliver_at,display_time=to_char(v.deliver_at at time zone 'Asia/Seoul','HH24:MI') where id=v_row.id;
    if v.thread_id='group' then v_quiet:=greatest(v_quiet,coalesce((v.item->>'quiet_ms')::bigint,18000)); end if;
    delete from public.sheshe_outbox where id=v.id;
  end loop;
  if v_quiet>0 then
    update public.sheshe_sessions set story=jsonb_set(story,'{nextAt}',to_jsonb(greatest((story->>'nextAt')::bigint,floor(extract(epoch from clock_timestamp())*1000)::bigint+v_quiet)))
    where user_id=p_user and story is not null and not coalesce((story->>'finished')::boolean,false);
  end if;
end $$;

revoke all on function public.sheshe_pending_replies(uuid) from public,anon,authenticated;
grant execute on function public.sheshe_pending_replies(uuid) to service_role;
revoke all on function public.sheshe_flush_outbox(uuid) from public,anon,authenticated;
grant execute on function public.sheshe_flush_outbox(uuid) to service_role;
