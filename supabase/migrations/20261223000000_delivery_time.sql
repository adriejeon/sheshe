-- 자리를 비운 사이 도착 시각이 지난 답장은 재접속 시각이 아니라 원래 도착 시각으로 남긴다.
-- 순서(seq)와 기존 메시지는 바꾸지 않는다. 함수 본문만 교체한다.
create or replace function public.sheshe_flush_outbox(p_user uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare v record; v_row public.sheshe_messages; v_group boolean:=false;
begin
  perform 1 from public.sheshe_sessions where user_id=p_user for update;
  for v in select * from public.sheshe_outbox where user_id=p_user and deliver_at<=clock_timestamp() order by deliver_at,id for update loop
    v_row:=public.sheshe_add_message(p_user,v.thread_id,v.item->>'sender',v.item->>'text','text',v.item->>'reply_to',v.times);
    update public.sheshe_messages set created_at=v.deliver_at,display_time=to_char(v.deliver_at at time zone 'Asia/Seoul','HH24:MI') where id=v_row.id;
    if v.thread_id='group' then v_group:=true; end if;
    delete from public.sheshe_outbox where id=v.id;
  end loop;
  if v_group then
    update public.sheshe_sessions set story=jsonb_set(story,'{nextAt}',to_jsonb(greatest((story->>'nextAt')::bigint,floor(extract(epoch from clock_timestamp())*1000)::bigint+18000)))
    where user_id=p_user and story is not null and not coalesce((story->>'finished')::boolean,false);
  end if;
end $$;

revoke all on function public.sheshe_flush_outbox(uuid) from public,anon,authenticated;
grant execute on function public.sheshe_flush_outbox(uuid) to service_role;
