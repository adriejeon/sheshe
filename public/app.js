import { firstUnread, nearBottom, profileInitials } from './chat-view.js';
import { withDeadline } from './request-deadline.js?v=20261229-3';
import { profilePhotos, photoIndex, MAX_PROFILE_PHOTOS } from './photo-gallery.js';
const $ = (s, root = document) => root.querySelector(s);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
 chat:'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z',
 friends:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
 me:'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 search:'m21 21-4.5-4.5M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0',
 plus:'M12 5v14M5 12h14',close:'m6 6 12 12M6 18 18 6',back:'m15 18-6-6 6-6',chevron:'m9 18 6-6-6-6',
 send:'m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13',smile:'M8 14s1.5 2 4 2 4-2 4-2M8.5 9h.01M15.5 9h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 more:'M5 12h.01M12 12h.01M19 12h.01',edit:'m16 3 5 5-13 13H3v-5L16 3ZM14 5l5 5',
 expand:'M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5',reply:'m9 10-5 5 5 5M4 15h10a6 6 0 0 0 0-12h-3',
 heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8',
 moon:'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
 info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',check:'m5 12 4 4L19 6',
 camera:'M14 4h-4L8 7H3v14h18V7h-5l-2-3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 reset:'M3 11a9 9 0 1 1 2.6 7M3 4v7h7',copy:'M9 9h12v12H9V9ZM5 15H3V3h12v2',pin:'m15 3 6 6-5 2-3 6-3-3-6 6M5 7l6-3',
};
function icon(name, size=21) { return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.chat}"/>${name === 'friends' ? '<circle cx="9" cy="7" r="4"/>' : ''}</svg>`; }
const ib = (name, action, label, attrs='') => { const extraClass=/class="([^"]*)"/.exec(attrs)?.[1] || ''; return `<button type="button" class="icon-button ${extraClass}" data-action="${action}" aria-label="${label}" title="${label}" ${attrs.replace(/class="[^"]*"/,'')}>${icon(name)}</button>`; };
let state, tab='chats', selected=null, search='', showSearch=false, pending=null, failed=null, replyTo=null, emojiOpen=false, mediaOpen=false, modal=null, modalError='', uploadPhotos=null, photoUploadBusy=false, swipeMutedUntil=0;
const drafts = new Map();
let unreadBoundary = null, readTimer = null, refreshTimer = null;
// stateEpoch: 화면 상태가 바뀔 때마다 올린다. 그 전에 출발한 조회 응답이 늦게 도착하면 버린다.
let stateEpoch = 0, pinned = true, followUntil = 0, sizeWatch = null;
// 서버 시계와 이 기기 시계의 차이. 도착·입력 중 시각은 서버 기준이라 비교할 때 더한다.
let clockSkew = 0, typingTimer = null;
const typingSaid = { sender:null, at:0 };
const serverNow = () => Date.now() + clockSkew;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const readRequests = new Set();
// ── 단톡을 보고 있는지 ──────────────────────────────────────────────────────
// 준비된 단톡 대화는 이 탭이 단톡 화면을 실제로 보여 주는 동안에만 진행한다. 그동안만 상태 조회에 '보는 중' 신호를 붙이고,
// 다른 화면·프로필 등 모달·탭 숨김·종료로 떠나면 바로 알린다. 알리지 못해도 신호가 끊기면 서버가 떠난 것으로 본다.
// viewerId는 이 탭(페이지 로드)만의 이름이라 다른 탭의 상태를 덮어쓰지 않고, n은 늦게 도착한 이전 신호를 서버가 버리게 한다.
const viewerId='v_'+(globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2)+'00000000').replaceAll('-','').slice(0,24);
const WATCH_BEAT=4000; // 요청 시작 기준 주기. 느린 응답 뒤에 4초를 또 기다리지 않는다.
let watching=false, watchSeq=0, pageGone=false;
const shouldWatch=()=>Boolean(state?.profile.onboarded) && selected==='group' && !document.hidden && !pageGone && (!modal || modal.type==='message-menu');
function syncWatch() {
 const next=shouldWatch(); if(next===watching) return;
 // 화면이 바뀌기 전에 출발한 조회 응답은 버린다(떠난 뒤 입력 중이 다시 켜지거나, 들어온 뒤 옛 상태로 덮이지 않게).
 watching=next; stateEpoch++;
 if(state) { state.typing=(state.typing || []).filter(x=>!x.auto); state.pendingReplies=(state.pendingReplies || []).filter(x=>!x.auto); }
 syncTyping();
 if(next) { if(!polling) refreshState(); }
 else { api('leave',{viewer:viewerId,n:++watchSeq},undefined,{keepalive:true}).catch(()=>{}); scheduleRefresh(); }
}
const app = $('#app'), modalRoot = $('#modal-root');
const person = id => state.characters.find(c => c.id === id);
const name = id => id === 'user' ? state.profile.nickname : person(id)?.displayName || '친구';
function avatar(id, cls='', lazy=true) {
 const p=id==='user'?state.profile:person(id), src=p?.avatar;
 const label=id==='user'?(p?.nickname || '내 프로필'):p?.displayName;
 const initials=profileInitials(p?.nickname);
 return src?`<img class="avatar ${cls}" src="${esc(src)}" alt="${esc(label)} 프로필" ${lazy?'loading="lazy"':''} decoding="async">`:`<span class="avatar avatar-fallback ${cls}" role="img" aria-label="${esc(label)}">${initials?esc(initials):icon('me',24)}</span>`;
}
function groupAvatar(cls='') { return `<span class="group-avatar ${cls}" aria-hidden="true">${['momo','joy','dan','dongdong'].map(id => `<img src="${esc(person(id).avatar)}" alt="">`).join('')}</span>`; }
const backendMode = document.querySelector('meta[name="sheshe-backend"]')?.content;
const localBackend = backendMode === 'local' ? import('./local-api.js') : backendMode === 'supabase' ? import('./supabase-api.js?v=20261229-3') : null;
async function api(path, body, query, {keepalive=false,signal}={}) { if(localBackend) return (await localBackend).handle(path, body, query, {keepalive,signal}); const res = await fetch(`api/${path}${query?`?${new URLSearchParams(query)}`:''}`, { method:body === undefined ? 'GET' : 'POST', credentials:'same-origin', keepalive, signal, headers:body === undefined ? {} : {'Content-Type':'application/json'}, body:body === undefined ? undefined : JSON.stringify(body) }); const data = await res.json(); if(!res.ok) throw new Error(data.error || '연결을 확인해줘.'); return data; }
function toast(text, id) { const el = document.createElement('div'); el.className='toast'; el.innerHTML = id ? `${avatar(id)}<div><strong>${esc(name(id))}에게 개인톡이 왔어</strong><small>${esc(text)}</small></div><button data-open-dm="${id}">보기</button>` : `<div>${esc(text)}</div>`; $('#toast-root').append(el); el.querySelector('button')?.addEventListener('click',()=>{openChat(id);el.remove();}); setTimeout(()=>el.remove(),id?7000:3500); }
function accept(next, {notify=true}={}) { stateEpoch++; const previousMessages=new Set(state?.messages.map(m=>m.id) || []); const previousIds=new Set(state?.threads.map(t=>t.id) || []); state=next; if(Number.isFinite(next.now)) clockSkew=next.now-Date.now(); scheduleRefresh(); syncTyping(); if(notify) for(const t of state.threads.filter(t=>t.kind==='dm' && t.id!==selected && t.lastMessage?.sender!=='user' && t.lastMessage && !previousMessages.has(t.lastMessage.id))) { if(!localStorage.getItem(`mute:${t.id}`)) toast(t.lastMessage.text,t.id); } if(selected && !state.threads.some(t=>t.id===selected)) selected=null; return previousIds; }
function navButton(id, glyph, label, mobile=false) { const unread=state.threads.some(t=>t.unread); return `<button class="${mobile?'':'rail-'}${mobile?'':'button'} ${tab===id?'active':''}" data-action="tab" data-id="${id}" aria-label="${label}">${icon(glyph,22)}${mobile?`<span>${label}</span>`:''}${id==='chats'&&unread?'<i class="nav-dot"></i>':''}</button>`; }
// 바뀐 부분만 갈아 끼운다. 전체를 다시 그리면 스크롤·입력 중인 글자·사진이 매번 끊긴다.
function patch(el, html) { if(!el || el._html===html) return false; el.innerHTML=html; el._html=html; return true; }
function railHTML() { return `<button class="rail-logo" data-action="tab" data-id="chats" aria-label="쉬쉬 홈">sh<span>.</span></button>${navButton('chats','chat','대화')}${navButton('friends','friends','친구')}<div class="rail-bottom">${navButton('me','me','내 프로필')}<button class="rail-self" data-action="edit-profile" aria-label="내 프로필 편집">${avatar('user')}</button></div>`; }
function render({bottom=false,entry=false}={}) {
 if(!state) return;
 const input=$('#message-input');
 if(input?.dataset.thread) drafts.set(input.dataset.thread,input.value);
 if(!$('.app-shell')) app.innerHTML='<div class="app-shell"><aside class="rail"></aside><section class="list-pane"></section><main class="conversation" aria-label="채팅"></main><nav class="mobile-nav" aria-label="메인 메뉴"></nav></div>';
 $('.app-shell').classList.toggle('in-chat',Boolean(selected));
 patch($('.rail'),railHTML());
 const list=$('.list-pane');list.setAttribute('aria-label',tab==='chats'?'대화 목록':tab==='friends'?'친구 목록':'내 프로필');
 patch(list,listPane());
 patch($('.mobile-nav'),`${navButton('chats','chat','대화',true)}${navButton('friends','friends','친구',true)}${navButton('me','me','내 프로필',true)}`);
 renderConversation({bottom,entry});
 syncWatch();
 if(showSearch && document.activeElement?.id!=='message-input') $('#list-search')?.focus({preventScroll:true});
}
function node(html, key) { const t=document.createElement('template'); t.innerHTML=html; const el=t.content.firstElementChild; el.dataset.key=key; el._html=html; return el; }
// 키가 같은 말풍선은 그대로 두고 새 것만 끼워 넣는다. 새로 만든 요소를 돌려준다.
function syncItems(box, items) {
 const old=new Map([...box.children].map(el=>[el.dataset.key,el])); const added=[]; let cursor=box.firstElementChild;
 for(const item of items) {
   let el=old.get(item.key);
   if(el) { old.delete(item.key); if(el._html!==item.html) { const next=node(item.html,item.key); el.replaceWith(next); if(cursor===el) cursor=next; el=next; } }
   else { el=node(item.html,item.key); added.push({el,item}); }
   if(el===cursor) cursor=cursor.nextElementSibling; else box.insertBefore(el,cursor);
 }
 for(const el of old.values()) el.remove();
 return added;
}
// 등장 효과는 한 번만: 끝나면 표시를 지워 이후 갱신에서 다시 재생되지 않게 한다.
function settle(el) { el.classList.add('arriving'); const done=()=>el.classList.remove('arriving'); el.addEventListener('animationend',done,{once:true}); setTimeout(done,600); }
function toBottom(scroll, smooth=false) {
 const far=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight>scroll.clientHeight*1.5;
 pinned=true;
 if(smooth && !far && !calm()) { followUntil=Date.now()+600; scroll.scrollTo({top:scroll.scrollHeight,behavior:'smooth'}); }
 else scroll.scrollTop=scroll.scrollHeight;
}
function renderConversation({bottom=false,entry=false}={}) {
 const main=$('.conversation');
 if(!selected) { sizeWatch?.disconnect(); if(main.dataset.thread) { delete main.dataset.thread; main._html=null; } patch(main,welcome()); return; }
 const group=selected==='group', c=person(selected);
 const rebuilt=entry || main.dataset.thread!==selected || !$('.message-scroll',main);
 if(rebuilt) {
   const focused=document.activeElement?.id==='message-input';
   main._html=null; main.dataset.thread=selected;
   main.innerHTML=`<header class="chat-header"></header><div class="message-scroll" role="log" aria-label="대화 내용" aria-live="polite"><div class="message-head"></div><div class="message-items"></div><div class="message-tail"></div></div><button class="jump-latest" data-action="latest" hidden></button><div class="composer-area"><div class="typing-indicator" aria-hidden="true"><span class="typing-face"></span><span class="typing-who"></span><span class="typing-label">입력 중</span><span class="typing-dots"><i></i><i></i><i></i></span></div><span class="sr-only typing-status" role="status"></span><div class="composer-extras"></div><form id="composer" class="composer"><div class="composer-tools">${ib('plus','media','더 보기')}${ib('smile','emojis','이모지','class="icon-button emoji-tool"')}</div><div class="composer-input"><textarea id="message-input" data-thread="${selected}" rows="1" maxlength="1000" enterkeyhint="send" aria-label="메시지"></textarea><button class="send-button" type="submit" aria-label="메시지 보내기">${icon('send',19)}</button></div></form><p class="composer-caption"></p></div>`;
   const fresh=$('.message-scroll',main);
   fresh.addEventListener('scroll',()=>{
     // 따라 내려가는 동안의 중간 위치는 '위로 올려 읽는 중'으로 보지 않는다.
     if(Date.now()>=followUntil || nearBottom(fresh)) pinned=nearBottom(fresh);
     clearTimeout(readTimer);readTimer=setTimeout(markRead,180);updateJump();
   },{passive:true});
   for(const type of ['wheel','touchstart','pointerdown']) fresh.addEventListener(type,()=>{followUntil=0;},{passive:true});
   // 입력창 높이·이모지 패널·모바일 키보드로 영역이 줄어도 하단을 보고 있었다면 하단을 유지한다.
   sizeWatch?.disconnect();
   if(globalThis.ResizeObserver) { sizeWatch=new ResizeObserver(()=>{ if(pinned && fresh.isConnected) fresh.scrollTop=fresh.scrollHeight; }); sizeWatch.observe(fresh); }
   if(focused) $('#message-input').focus({preventScroll:true});
 }
 const scroll=$('.message-scroll',main), wasBottom=rebuilt || pinned || nearBottom(scroll);
 const msgs=state.messages.filter(m=>m.thread_id===selected); const quote=state.messages.find(m=>m.id===replyTo);
 const pendingHere=pending?.threadId===selected;
 patch($('.chat-header',main),`${ib('back','back','대화 목록으로','class="back-button icon-button"')}<button class="header-person" data-action="${group?'members':'profile'}" data-id="${group?'':selected}">${group?groupAvatar('small'):avatar(selected)}<div><h1 class="chat-header-title">${group?'쉬쉬하는 사이':esc(c.displayName)}</h1><div class="chat-header-meta">${group?`<span class="header-presence-dot"></span>${state.scene.cast.length}명이 잠깐 수다 중`:`${esc(c.presence)}`}</div></div></button><div class="chat-header-actions">${group?`<button class="members-button" data-action="members">${icon('friends',16)} 11</button>`:''}${ib('more','chat-menu','대화 메뉴')}</div>`);
 patch($('.message-head',main),`<div class="day-divider"><span>함께한 ${state.scene.day}일째</span></div>${group?`<div class="system-note">${esc(state.profile.nickname)}님이 들어왔어요.</div>`:!msgs.length?`<div class="dm-empty">${avatar(selected)}<h2>${esc(c.displayName)}에게 먼저 인사해봐.</h2><p>${c.status?`${esc(c.status)}<br>`:''}어떤 이야기부터 나눠볼까?</p><div class="suggestions"><button class="suggestion" data-action="suggest" data-text="안녕! 지금 뭐 하고 있어?">지금 뭐 하고 있어?</button><button class="suggestion" data-action="suggest" data-text="오늘 하루는 어땠어?">오늘 하루는 어땠어?</button></div></div>`:''}`);
 const added=syncItems($('.message-items',main),msgs.flatMap(m=>[...(m.id===unreadBoundary?[{key:'unread-divider',html:'<div class="unread-divider" role="separator" aria-label="여기까지 읽은 메시지"><span>여기까지 읽은 메시지</span></div>'}]:[]),{key:m.id,html:messageHTML(m),message:m}]));
 // 등장 효과는 지금 막 도착한 상대 메시지에만. 이력 복원·방 입장·내 메시지의 저장 확정에는 붙이지 않는다.
 // 자리를 비운 사이 이미 도착해 있던 메시지는 조용히 끼워 넣는다(새 메시지처럼 재생하지 않는다).
 const arrived=rebuilt?[]:added.filter(x=>x.item.message && x.item.message.sender!=='user' && serverNow()-Number(x.item.message.created_at)<12000);
 for(const x of arrived) settle(x.el);
 const tailChanged=patch($('.message-tail',main),`${pendingHere&&!msgs.some(m=>m.id===pending.persistedId)?messageHTML({...pending,id:'optimistic',thread_id:selected,sender:'user',display_time:'',reply_to:pending.replyTo,optimistic:true}):''}${failed?.threadId===selected?`<div class="send-error"><span>${esc(failed.error)}</span><button data-action="retry">다시 시도</button><button data-action="dismiss-error" aria-label="오류 닫기">${icon('close',15)}</button></div>`:''}`);
 patch($('.composer-extras',main),`${quote?`<div class="reply-preview"><div><strong>${esc(name(quote.sender))}에게 답장</strong><span>${esc(quote.text)}</span></div>${ib('close','cancel-reply','답장 취소')}</div>`:''}${emojiOpen?`<div class="emoji-picker">${['☺️','🤍','ㅋㅋ','🥹','🫶','😴','👀','🎧','☕','🙃','✨','ㅠㅠ'].map(e=>`<button data-action="emoji" data-text="${e}" aria-label="${e}">${e}</button>`).join('')}</div>`:''}${mediaOpen?`<div class="media-menu"><button data-action="members">${icon('friends',18)}친구 프로필 보기</button><button data-action="emojis">${icon('smile',18)}이모지 보내기</button></div>`:''}`);
 // 입력창은 다시 만들지 않는다(한글 조합·커서·포커스 유지). 값이 실제로 달라졌을 때만 맞춘다.
 const box=$('#message-input',main), draft=drafts.get(selected)||'';
 if(box.value!==draft) box.value=draft;
 box.placeholder=group?'편하게 한마디 남겨봐.':`${c.displayName}에게 메시지 보내기`;
 $('.send-button',main).disabled=Boolean(pending)||!draft.trim();
 patch($('.composer-caption',main),`AI 친구들과 나누는 가상의 이야기${state.mode==='demo'?' · 지금은 미리 준비한 데모 답장':''}`);
 if(rebuilt) {
   const marker=unreadBoundary && $('.unread-divider',main);
   if(marker) scroll.scrollTop=Math.max(0,marker.offsetTop-scroll.offsetTop-12); else scroll.scrollTop=scroll.scrollHeight;
   pinned=nearBottom(scroll); followUntil=0;
 } else if(bottom || wasBottom && (added.length || tailChanged)) toBottom(scroll,arrived.length>0 || bottom);
 updateJump();
 syncTyping();
}
// 입력 중 표시. 서버가 알려 준 구간(인물·시작·도착 시각)에만 켠다. 이 구간은 실제 키 입력이 아니라
// 도착 일정에서 추정한 연출이고, 아직 도착하지 않은 대사 내용은 브라우저에 없다.
// 대화 목록을 다시 그리지 않고 이 요소 하나만 바꾼다. 영역은 미리 비워 둬 목록·입력창을 밀지 않는다.
function syncTyping() {
 clearTimeout(typingTimer);
 const el=$('.typing-indicator'), t=serverNow();
 // 도착 시각이 지나도 새 상태를 받기 전까지 잠깐(통신 지연) 유지하고, 메시지가 오면 상태에서 빠져 바로 꺼진다.
 const mine=state && selected && pending?.threadId!==selected ? (state.typing || []).find(x=>x.threadId===selected && (!x.auto || watching) && x.until+2500>t && person(x.sender)) : null;
 const active=mine && mine.from<=t ? mine : null;
 if(mine) typingTimer=setTimeout(syncTyping,Math.max(50,(active?mine.until+2500:mine.from)-t+15));
 if(!el) return;
 const key=active?active.sender:'';
 if((el.dataset.sender || '')===key) return;
 el.dataset.sender=key; el.classList.toggle('on',Boolean(active));
 const status=$('.typing-status');
 if(!active) { if(status) status.textContent=''; return; } // 글자는 남겨 둬 사라지는 동안 모양이 변하지 않게 한다.
 // 작은 프로필과 이름 옆에 입력 중 말풍선(점 세 개)을 둔다. 단톡·개인톡 모두 같은 모양.
 $('.typing-face',el).innerHTML=avatar(active.sender,'',false);
 $('.typing-who',el).textContent=name(active.sender);
 // 화면 읽기 프로그램에는 같은 사람을 15초 안에 거듭 알리지 않는다.
 if(status && (typingSaid.sender!==active.sender || Date.now()-typingSaid.at>15000)) { status.textContent=`${name(active.sender)} 입력 중`; typingSaid.sender=active.sender; typingSaid.at=Date.now(); }
}
function listPane() {
 const header=`<header class="brand-header"><div><div class="wordmark">sheshe<span>.</span></div><p class="brand-caption">우리끼리 쉬쉬하는 사이</p></div><button class="self-button" data-action="edit-profile" aria-label="내 프로필 편집">${avatar('user')}</button></header>`;
 if(tab==='me') return header+myPage();
 if(tab==='friends') return header+`<div class="list-heading"><div class="list-title"><h1>친구</h1><span class="total-count">${state.characters.length}</span></div>${ib('info','about','쉬쉬 소개')}</div><div class="friends-list">${state.characters.map(c=>`<div class="friend-row"><button class="friend-profile" data-action="profile" data-id="${c.id}" aria-label="${esc(c.displayName)} 프로필 보기">${avatar(c.id)}<div class="friend-row-main"><div class="friend-name">${esc(c.displayName)} <small>${c.age}</small></div>${c.status?`<div class="friend-status">${esc(c.status)}</div>`:''}</div>${c.active?'<i class="friend-online" title="지금 이야기 중"></i>':''}</button><button class="friend-chat" data-action="start-dm" data-id="${c.id}" aria-label="${esc(c.displayName)}에게 일대일 대화 시작">${icon('chat',17)}<span>1:1</span></button></div>`).join('')}</div>`;
 const threads=state.threads.filter(t=>(t.id==='group'?'쉬쉬하는 사이':name(t.id)).toLowerCase().includes(search.toLowerCase()));
 return header+`<div class="list-heading"><div class="list-title"><h1>대화</h1><span class="total-count">${state.threads.length}</span></div>${ib('search','search','대화 검색')}</div>${showSearch?`<label class="search-field">${icon('search',17)}<input id="list-search" placeholder="이름으로 대화 찾기" value="${esc(search)}" aria-label="대화 검색">${ib('close','clear-search','검색 닫기')}</label>`:''}<div class="thread-list">${threads.length?threads.map(threadRow).join(''):`<div class="list-empty"><strong>${search?'찾는 대화가 없어':'아직 대화가 없어'}</strong>${search?'다른 이름으로 찾아봐.':'친구 목록에서 대화를 시작해봐.'}</div>`}</div>`;
}
function threadRow(t) { const last=t.lastMessage; return `<button class="thread-row ${selected===t.id?'active':''}" data-action="chat" data-id="${t.id}">${t.kind==='group'?groupAvatar():avatar(t.id)}<div class="thread-main"><div class="thread-title"><span class="thread-name">${t.kind==='group'?'쉬쉬하는 사이':esc(name(t.id))}</span><span class="thread-kind ${t.kind==='group'?'group':'dm'}">${t.kind==='group'?'단톡':'1:1'}</span>${t.kind==='group'?'<span class="member-count">11</span>':''}</div><div class="thread-preview">${last?`${t.kind==='group'?esc(name(last.sender))+': ':''}${esc(last.text)}`:'아직 나눈 이야기가 없어. 먼저 인사해봐.'}</div></div><div class="thread-side"><time class="thread-time">${last?.display_time || ''}</time>${t.unread?`<span class="unread">${t.unread>99?'99+':t.unread}</span>`:t.kind==='group'?`<span class="pin-icon">${icon('pin',13)}</span>`:''}</div></button>`; }

function welcome() { return `<div class="conversation-empty"><p class="conversation-placeholder">대화를 선택해 주세요.</p></div>`; }

function rich(text) { return String(text).split(/(https:\/\/[^\s<>"']+)/g).map(part=>{ if(!part.startsWith('https://')) return esc(part).replace(/\n/g,'<br>'); try { const u=new URL(part); return `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(u.hostname)} 링크</a>`; } catch { return esc(part); } }).join(''); }
function messageHTML(m) { const self=m.sender==='user'; const quote=m.reply_to?state.messages.find(x=>x.id===m.reply_to):null; return `<article class="message ${self?'self':''}" data-message="${esc(m.id)}">${!self?`<button class="avatar-button" data-action="profile" data-id="${m.sender}" aria-label="${esc(name(m.sender))} 프로필">${avatar(m.sender)}</button>`:''}<div class="message-content">${!self?`<button class="message-name" data-action="profile" data-id="${m.sender}">${esc(name(m.sender))}</button>`:''}<div class="bubble-wrap"><div class="bubble" data-message-bubble="${esc(m.id)}">${quote?`<div class="quote"><strong>${esc(name(quote.sender))}에게 답장</strong><span>${esc(quote.text.slice(0,80))}</span></div>`:''}${m.kind==='music'?musicCard():rich(m.text)}</div><time class="message-time">${m.display_time || ''}</time>${!m.optimistic?`<button class="message-action" data-action="reply" data-id="${esc(m.id)}" aria-label="답장">${icon('reply',15)}</button>`:''}</div></div></article>`; }
function musicCard() { return `오늘의 노동요!!<a class="music-card" href="https://www.youtube.com/results?search_query=work+chill+playlist" target="_blank" rel="noopener noreferrer" aria-label="유튜브에서 노동요 플레이리스트 찾기"><div class="music-art"><div class="vinyl"></div><div class="music-lettering">work a little.<br>groove a lot.</div><span class="music-play">▶</span></div><div class="music-info"><strong>일할 때 듣기 좋은 플레이리스트</strong><small>YouTube에서 찾아보기</small></div></a>`; }
function myPage() { return `<div class="list-heading"><h1>내 프로필</h1></div><div class="profile-page"><div class="my-card"><button class="my-photos-button" data-action="profile" data-id="user" aria-label="내 프로필 사진 보기">${avatar('user')}</button><h2>${esc(state.profile.nickname)}</h2><p>${esc(state.profile.status || '상태 메시지를 남겨봐.')}</p><button class="secondary-button" data-action="edit-profile">프로필 편집</button></div><div class="settings-list"><button class="setting-row" data-action="feedback">${icon('heart')}<span>써보니 어땠어?</span>${icon('chevron',16)}</button><button class="setting-row" data-action="about">${icon('info')}<span>쉬쉬는 어떤 곳이야?</span>${icon('chevron',16)}</button><button class="setting-row" data-action="reset">${icon('reset')}<span>처음부터 다시 만나기</span>${icon('chevron',16)}</button></div><div class="mode-note">${state.mode==='demo'?'지금은 데모로 만나는 중이야.<br>준비된 답장으로 단톡과 개인톡의 흐름을 체험할 수 있어.':'AI 친구들이 네 말에 맞춰 답장하고 있어.<br>캐릭터마다 취향과 대화 속도가 달라.'}</div><p class="settings-note">같은 브라우저에서는 이야기가 이어져.<br>이 체험은 가상의 성인 캐릭터들과 함께해.<br>개인정보나 민감한 이야기는 적지 않아도 돼.</p></div>`; }
function updateJump() {
 const button=$('.jump-latest');if(!button)return;
 const unread=state.threads.find(t=>t.id===selected)?.unread || 0;
 const label=`새 메시지 ${unread>99?'99+':unread}개 ↓`;
 if(unread && button.textContent!==label) button.textContent=label;
 button.hidden=nearBottom($('.message-scroll')) || !unread;
}
function openChat(id) { modal=null;renderModal();tab='chats';if(selected===id)return;location.hash=`/chat/${id}`; }
async function markRead() {
 if(!selected || document.hidden || modal || readRequests.has(selected))return;
 const id=selected, scroll=$('.message-scroll');if(!scroll)return;
 const edge=scroll.getBoundingClientRect().bottom;
 const visible=[...scroll.querySelectorAll('[data-message]')].filter(el=>el.getBoundingClientRect().bottom<=edge+2);
 const ids=new Set(visible.map(el=>el.dataset.message));
 const throughSeq=state.messages.filter(m=>m.thread_id===id && ids.has(m.id)).at(-1)?.seq || 0;
 const thread=state.threads.find(t=>t.id===id);if(!thread || throughSeq<=(thread.readSeq || 0))return;
 readRequests.add(id);
 try {
   const next=await api('read',{threadId:id,throughSeq});
   // 늦게 도착한 읽음 응답이 새 메시지나 작성 중인 입력을 덮어쓰지 않게 한다.
   const ack=next.threads.find(t=>t.id===id);const live=state.threads.find(t=>t.id===id);
   if(ack && live) {
     live.readSeq=Math.max(live.readSeq || 0,ack.readSeq || throughSeq);
     live.unread=state.messages.filter(m=>m.thread_id===id && m.sender!=='user' && m.seq>live.readSeq).length;
     render();
   }
 }catch{}finally{readRequests.delete(id);}
}
function route() {
 const match=/^#\/chat\/([a-z]+)$/.exec(location.hash);const id=match?.[1];
 selected=id&&(id==='group'||person(id))?id:null;replyTo=null;emojiOpen=mediaOpen=false;
 unreadBoundary=selected?firstUnread(state.messages,state.threads.find(t=>t.id===selected))?.id || null:null;
 if(selected)tab='chats';render({bottom:!unreadBoundary,entry:true});if(selected)markRead();
}
async function startDM(id) { try{ accept(await api('thread',{characterId:id}),{notify:false});search='';showSearch=false;openChat(id); }catch(e){toast(e.message);} }
async function send(payload) {
 if(pending)return;
 const threadId=payload?.threadId || selected, text=payload?.text || $('#message-input')?.value.trim(); if(!text)return;
 const requestId=payload?.requestId || ('turn_'+(globalThis.crypto?.randomUUID?.() || Date.now()+'_'+Math.random().toString(36).slice(2))).replaceAll('-','_');
 pending={threadId,text,requestId,replyTo:payload?.replyTo || replyTo,persistedId:payload?.persistedId};failed=null;drafts.set(threadId,'');if($('#message-input'))$('#message-input').value='';replyTo=null;emojiOpen=mediaOpen=false;render({bottom:true});
 for(const el of document.querySelectorAll('.message-tail > .message')) settle(el);
 const outgoing={...pending,...(watching&&threadId==='group'?{watch:{viewer:viewerId,n:++watchSeq}}:{})};
 try { const next=await api('message',outgoing);accept(next); pending=null;render(); if(selected===threadId)await markRead(); }
 catch(e) { pending=null;failed={...outgoing,error:e.message}; try{accept(await api('state'),{notify:false});failed.persistedId=state.messages.filter(m=>m.thread_id===threadId&&m.sender==='user'&&m.text===text).at(-1)?.id;}catch{} render({bottom:true}); }
}
function openModal(type,id,index=0) { modal={type,id,index};modalError='';uploadPhotos=type==='edit-profile'?profilePhotos(state.profile):null;renderModal(); }
function closeModal() { if(modal?.type==='onboarding')return;modal=null;renderModal(); }
function modalFrame(title,content,cls='') { return `<div class="modal-backdrop"><section class="modal ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h2>${title}</h2>${modal.type==='onboarding'?'':`<button class="modal-close" data-action="close-modal" aria-label="닫기">${icon('close',19)}</button>`}</div><div class="modal-body">${content}</div></section></div>`; }
function galleryPhotos(id) { return profilePhotos(id==='user'?state.profile:person(id)); }
function galleryThumbs(id,photos,index) {
 if(photos.length<2)return '';
 return `<div class="photo-thumbnails" aria-label="프로필 사진 선택">${photos.map((src,i)=>`<button type="button" data-action="photo-select" data-id="${id}" data-index="${i}" aria-label="${i+1}번째 사진 보기" aria-pressed="${i===index}"><img src="${esc(src)}" alt="${i+1}번째 프로필 사진" loading="lazy"></button>`).join('')}</div>`;
}
function galleryControls(photos,index) {
 return photos.length>1?`<button type="button" class="photo-nav photo-prev" data-action="photo-prev" aria-label="이전 사진">${icon('back',24)}</button><button type="button" class="photo-nav photo-next" data-action="photo-next" aria-label="다음 사진">${icon('chevron',24)}</button><span class="photo-counter" aria-live="polite">${index+1} / ${photos.length}</span>`:'';
}
// 사진 넘김: 모달을 다시 그리지 않고 사진 층만 바꾼다. 버튼·스와이프·방향키·썸네일이 모두 이 경로를 쓴다.
let photoToken=0;
const photoAlt=(id,index)=>`${id==='user'?(state.profile.nickname || '내 프로필'):name(id)} 프로필 사진 ${index+1}`;
function warmPhotos(photos,index) { if(photos.length<2)return; for(const i of [index+1,index-1]) { const img=new Image(); img.decoding='async'; img.src=photos[photoIndex(i,photos.length)]; } }
function showPhoto(index, direction) {
 const stage=modalRoot.querySelector('.photo-stage'), photos=galleryPhotos(modal.id);
 modal.index=index=photoIndex(index,photos.length);
 if(!stage) { renderModal(); return; }
 // 번호와 썸네일은 조작 즉시 맞추고, 사진은 받아 온 뒤에 바꾼다. 그동안은 이전 사진이 그대로 보인다.
 const counter=modalRoot.querySelector('.photo-counter'); if(counter) counter.textContent=`${index+1} / ${photos.length}`;
 for(const thumb of modalRoot.querySelectorAll('[data-action="photo-select"]')) thumb.setAttribute('aria-pressed',String(Number(thumb.dataset.index)===index));
 const token=++photoToken, owner=modal, img=new Image();
 img.className='photo-layer'; img.alt=photoAlt(modal.id,index); img.draggable=false; img.decoding='async'; img.src=photos[index];
 const swap=()=>{
   // 빠르게 여러 번 넘기면 마지막 요청만 화면에 반영한다.
   if(token!==photoToken || modal!==owner || !stage.isConnected) return;
   if(calm()) { stage.replaceChildren(img); }
   else {
     for(const old of stage.querySelectorAll('.photo-layer')) {
       if(old.classList.contains('leaving')) { old.remove(); continue; }
       old.classList.remove('from-next','from-prev'); old.classList.add('leaving',direction<0?'to-next':'to-prev');
       const drop=()=>old.remove(); old.addEventListener('animationend',drop,{once:true}); setTimeout(drop,400);
     }
     img.classList.add(direction<0?'from-prev':'from-next'); stage.append(img);
   }
   warmPhotos(photos,index);
 };
 (img.decode ? img.decode() : Promise.resolve()).then(swap,swap);
}
function movePhoto(delta) {
 if(!modal || !['profile','photo'].includes(modal.type))return;
 const count=galleryPhotos(modal.id).length; if(count<2)return;
 showPhoto(modal.index+delta,delta<0?-1:1);
}
function photoEditor() {
 const photos=uploadPhotos || [];
 return `<div class="photo-editor-heading"><span>프로필 사진 <small>${photos.length} / ${MAX_PROFILE_PHOTOS}</small></span><span class="photo-upload-status" role="status">${photoUploadBusy?'사진을 준비하고 있어.':'첫 번째 사진이 대표 사진이야.'}</span></div><div class="photo-editor-list">${photos.map((src,i)=>`<div class="photo-editor-item"><button type="button" data-action="photo-cover" data-index="${i}" aria-label="${i+1}번째 사진을 대표 사진으로" ${photoUploadBusy?'disabled':''}><img src="${esc(src)}" alt="${i+1}번째 등록 사진"><span>${i===0?'대표':'대표로 설정'}</span></button><button type="button" class="photo-remove" data-action="photo-remove" data-index="${i}" aria-label="${i+1}번째 사진 삭제" ${photoUploadBusy?'disabled':''}>${icon('close',13)}</button></div>`).join('')}${photos.length<MAX_PROFILE_PHOTOS?`<label class="photo-add ${photoUploadBusy?'busy':''}">${icon('plus',22)}<span>사진 추가</span><input type="file" id="avatar-file" accept="image/*" multiple class="sr-only" ${photoUploadBusy?'disabled':''}></label>`:''}</div>`;
}
function updatePhotoEditor(){const root=$('.profile-photo-editor');if(root)root.innerHTML=photoEditor();const button=$('#profile-form button[type=submit]');if(button)button.disabled=photoUploadBusy;}
async function preparePhoto(file) {
 if(!file.type.startsWith('image/'))throw new Error('사진 파일을 골라줘.');
 if(file.size>15000000)throw new Error('15MB 이하의 사진을 골라줘.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas');let edge=640;
  while(edge>=160){
   const scale=Math.min(1,edge/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [.82,.68,.54]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=65000)return data;}
   edge=Math.floor(edge*.75);
  }
  throw new Error('사진 크기를 줄이지 못했어. 다른 사진을 골라줘.');
 }finally{URL.revokeObjectURL(url);}
}
function renderModal() { drawModal(); syncWatch(); }
function drawModal() {
 photoToken++; // 모달을 닫거나 다시 그리면 진행 중이던 사진 전환은 버린다.
 app.inert=Boolean(modal);
 if(!modal){modalRoot.innerHTML='';return;}
 const {type,id}=modal;const err=modalError?`<div class="modal-error" role="alert">${esc(modalError)}</div>`:'';
 if(type==='profile') {
 const own=id==='user',c=own?state.profile:person(id);if(!c){closeModal();return;}
 const label=own?(c.nickname || '내 프로필'):c.displayName,photos=galleryPhotos(id),index=photoIndex(modal.index,photos.length);modal.index=index;
 modalRoot.innerHTML=`<div class="modal-backdrop"><section class="modal profile-modal" role="dialog" aria-modal="true" aria-label="${esc(label)} 프로필"><div class="profile-hero" data-photo-gallery>${photos.length?`<div class="photo-stage" data-action="photo" data-id="${id}"><img class="photo-layer" src="${esc(photos[index])}" alt="${esc(photoAlt(id,index))}" draggable="false"></div>`:`<div class="profile-photo-empty">${avatar(id,'',false)}</div>`}<button class="modal-close" data-action="close-modal" aria-label="닫기">${icon('close',19)}</button>${photos.length?`<button class="photo-expand" data-action="photo" data-id="${id}" aria-label="사진 크게 보기">${icon('expand',17)}</button>`:''}${galleryControls(photos,index)}</div>${galleryThumbs(id,photos,index)}<div class="profile-details"><h2>${esc(label)}</h2>${!own?`<p class="job">${c.age}세 · ${esc(c.job)}</p>`:''}${c.status?`<p class="profile-message">${esc(c.status)}</p>`:''}${c.bio?`<p class="profile-bio">${esc(c.bio)}</p>`:''}${own?`<button class="primary-button" data-action="edit-profile">프로필 편집</button>`:`<button class="profile-edit-name" data-action="alias" data-id="${id}">${icon('edit',12)} 나에게 보이는 이름 바꾸기</button><button class="primary-button" data-action="start-dm" data-id="${id}">${icon('chat',17)} 1:1 대화하기</button>`}</div></section></div>`;warmPhotos(photos,index);return;
 }
 if(type==='photo'){
 const photos=galleryPhotos(id),index=photoIndex(modal.index,photos.length);modal.index=index;
 if(!photos.length){openModal('profile',id);return;}
 modalRoot.innerHTML=`<div class="full-photo" data-photo-gallery role="dialog" aria-modal="true" aria-label="${esc(name(id))} 프로필 사진 확대"><div class="photo-stage"><img class="photo-layer" src="${esc(photos[index])}" alt="${esc(photoAlt(id,index))}" draggable="false"></div><button class="modal-close" data-action="photo-back" data-id="${id}" aria-label="사진 닫기">${icon('close',23)}</button>${galleryControls(photos,index)}${galleryThumbs(id,photos,index)}</div>`;warmPhotos(photos,index);return;
 }
 if(type==='members') modalRoot.innerHTML=modalFrame('함께 있는 친구들',`<p>각자의 일상을 살다가, 잠깐씩 만나.</p><div class="members-grid">${state.characters.map(c=>`<button class="member-item" data-action="profile" data-id="${c.id}">${avatar(c.id)}<strong>${esc(c.displayName)}</strong><small>${c.age}세 · ${c.active?'이야기 중':'자리 비움'}</small></button>`).join('')}<button class="member-item" data-action="edit-profile">${avatar('user')}<strong>${esc(state.profile.nickname)} <small>나</small></strong><small>반가워!</small></button></div>`);
 else if(type==='onboarding'||type==='edit-profile') {
 const first=type==='onboarding',p=state.profile;
 modalRoot.innerHTML=modalFrame(first?'': '내 프로필',`${first?`<div class="wordmark">sheshe<span>.</span></div><p class="intro">우리끼리 쉬쉬하는 사이<small>새로운 친구들에게, 너를 알려줘.</small></p><div class="mini-faces">${['momo','joy','cell','dan','hoi'].map(id=>avatar(id)).join('')}</div>`:`<div class="profile-photo-editor">${photoEditor()}</div>`}<form id="profile-form">${err}<label class="field"><span class="field-label">대화명</span><input name="nickname" maxlength="16" required placeholder="어떻게 불러줄까?" value="${first?'':esc(p.nickname)}" autocomplete="nickname"></label><label class="field"><span class="field-label">나이 <span style="color:var(--muted);font-weight:400">선택</span></span><input name="age" type="number" min="18" max="99" inputmode="numeric" placeholder="18세 이상" value="${p.age || ''}"></label>${!first?`<label class="field"><span class="field-label">상태 메시지</span><input name="status" maxlength="80" placeholder="요즘의 나를 한 줄로" value="${esc(p.status)}"></label>`:`<label class="checkbox-row"><input type="checkbox" name="adult" required><span>만 14세 이상이며, 가상의 AI 캐릭터들과 나누는 이야기라는 걸 확인했습니다.</span></label>`}<button class="primary-button" type="submit">${first?'편하게 들어가기':'저장하기'}</button>${first?'<p class="onboard-footnote">여기서 나누는 이야기는 이 브라우저에 이어져.</p>':''}</form>`,first?'onboarding':'');
 } else if(type==='alias') modalRoot.innerHTML=modalFrame('나에게 보이는 이름',`<p>캐릭터의 원래 이름은 ${esc(person(id).nickname)}야.<br>이름은 내 대화 목록에서만 바뀌어.</p><form id="alias-form">${err}<label class="field"><span class="field-label">친구 이름</span><input name="alias" maxlength="20" value="${esc(state.aliases[id]||'')}" placeholder="${esc(person(id).nickname)}"></label><button class="primary-button">저장하기</button></form>`);
 else if(type==='chat-menu') modalRoot.innerHTML=modalFrame('대화 메뉴',`<button class="action" data-action="${selected==='group'?'members':'profile'}" data-id="${selected}">${icon('friends')} ${selected==='group'?'참여자 보기':'친구 프로필 보기'}</button><button class="action" data-action="mute">${icon('bell')} ${localStorage.getItem(`mute:${selected}`)?'개인톡 알림 켜기':'개인톡 알림 끄기'}</button><button class="action" data-action="about">${icon('info')} 쉬쉬 소개</button>`,'action-sheet');
 else if(type==='message-menu') modalRoot.innerHTML=modalFrame('메시지',`<button class="action" data-action="reply" data-id="${esc(id)}">${icon('reply')} 답장하기</button><button class="action" data-action="copy" data-id="${esc(id)}">${icon('copy')} 복사하기</button>`,'action-sheet');
 else if(type==='about') modalRoot.innerHTML=modalFrame('안녕, 쉬쉬야.',`<div class="about-mark"><div class="wordmark">sheshe<span>.</span></div></div><div class="about-copy"><p style="color:var(--ink)">우리끼리 쉬쉬하는 사이</p><p>각자의 하루를 보내는 열 명의 친구.<br>단톡에서 웃고 떠들다가,<br>마음이 맞으면 둘만의 이야기가 시작돼.</p><p>모두 가상의 성인 AI 캐릭터야.<br>따로 누르지 않아도 이야기는 이어져.<br>보고 있다가 편하게 끼어들어도 돼.</p><p>${state.mode==='demo'?'현재는 준비된 대사를 쓰는 데모 모드야.<br>AI 연결 후에는 네 말에 따라 답장이 달라져.':'지금은 AI가 네 이야기를 듣고 답장하고 있어.'}</p></div>`);
 else if(type==='reset') modalRoot.innerHTML=modalFrame('처음부터 다시 만날까?',`<p>이 브라우저의 단톡과 개인톡 이야기가 지워져.<br>내 프로필은 그대로 남아 있어.</p>${err}<div class="confirm-actions"><button class="secondary-button" data-action="close-modal">계속 이야기하기</button><button class="primary-button" data-action="confirm-reset">다시 만나기</button></div>`);
 else if(type==='feedback') modalRoot.innerHTML=modalFrame('써보니 어땠어?',`<p>어떤 친구가 기억에 남았어?<br>다음 쉬쉬를 만드는 데 참고할게.</p><form id="feedback-form">${err}<label class="field"><span class="field-label">마음에 남는 친구</span><select name="favorite"><option value="">아직 고르는 중</option>${state.characters.map(c=>`<option value="${c.id}">${esc(c.displayName)}</option>`).join('')}</select></label><label class="field"><span class="field-label">한마디 남기기</span><textarea name="note" maxlength="1500" required placeholder="재밌었던 점, 아쉬웠던 점 모두 좋아."></textarea></label><button class="primary-button">의견 남기기</button></form>`);
 else if(type==='feedback-done') modalRoot.innerHTML=modalFrame('고마워!',`<div class="feedback-success"><div class="success-icon">${icon('check',25)}</div><h3>네 이야기, 잘 받았어.</h3><p>조금 더 재밌는 쉬쉬로 만나자.</p><button class="primary-button" data-action="close-modal">계속 이야기하기</button></div>`);
 queueMicrotask(()=>modalRoot.querySelector('input:not([type=file]):not([type=checkbox]),textarea')?.focus({preventScroll:true}));
}
async function action(event) {
 if(Date.now()<swipeMutedUntil)return;
 const el=event.target.closest('[data-action]');if(!el)return;const a=el.dataset.action,id=el.dataset.id;
 if(a==='tab'){tab=id;selected=null;location.hash='';render();}
 else if(a==='chat')openChat(id);
 else if(a==='latest'){const scroll=$('.message-scroll');if(scroll)toBottom(scroll,true);markRead();updateJump();}
 else if(a==='back'){selected=null;location.hash='';render();}
 else if(a==='search'){showSearch=!showSearch;render();}
 else if(a==='clear-search'){showSearch=false;search='';render();}
 else if(['profile','members','edit-profile','alias','photo','about','feedback','reset','chat-menu'].includes(a)){mediaOpen=false;openModal(a,id,a==='photo'?(modal?.index || 0):0);}
 else if(a==='photo-back')openModal('profile',id,modal?.index || 0);
 else if(a==='photo-prev')movePhoto(-1);
 else if(a==='photo-next')movePhoto(1);
 else if(a==='photo-select'){const to=photoIndex(el.dataset.index,galleryPhotos(modal.id).length);if(to!==modal.index)showPhoto(to,to<modal.index?-1:1);}
 else if(a==='photo-cover'&&!photoUploadBusy){const i=Number(el.dataset.index);if(uploadPhotos?.[i]){uploadPhotos.unshift(...uploadPhotos.splice(i,1));updatePhotoEditor();}}
 else if(a==='photo-remove'&&!photoUploadBusy){uploadPhotos?.splice(Number(el.dataset.index),1);updatePhotoEditor();}
 else if(a==='start-dm')await startDM(id);
 else if(a==='close-modal')closeModal();
 else if(a==='reply'){replyTo=id;modal=null;renderModal();render();$('#message-input')?.focus();}
 else if(a==='cancel-reply'){replyTo=null;render();}
 else if(a==='emojis'){emojiOpen=!emojiOpen;mediaOpen=false;render();}
 else if(a==='media'){mediaOpen=!mediaOpen;emojiOpen=false;render();}
 else if(a==='emoji'){const input=$('#message-input');input.value+=el.dataset.text;drafts.set(selected,input.value);emojiOpen=false;render();$('#message-input')?.focus();}
 else if(a==='suggest'){drafts.set(selected,el.dataset.text);render();$('#message-input')?.focus();}
 else if(a==='retry')send(failed);
 else if(a==='dismiss-error'){failed=null;render();}
 else if(a==='mute'){const key=`mute:${selected}`;if(localStorage.getItem(key))localStorage.removeItem(key);else localStorage.setItem(key,'1');closeModal();toast('이 브라우저의 알림 설정을 바꿨어.');}
 else if(a==='copy'){try{await navigator.clipboard.writeText(state.messages.find(m=>m.id===id)?.text||'');closeModal();toast('메시지를 복사했어.');}catch{toast('이 브라우저에서는 복사를 사용할 수 없어.');}}
 else if(a==='confirm-reset'){el.disabled=true;try{accept(await api('reset',{}),{notify:false});drafts.clear();failed=null;replyTo=null;closeModal();selected=null;location.hash='';render();toast('새로운 첫날이 시작됐어.');}catch(e){modalError=e.message;renderModal();}}
}
document.addEventListener('click',action);
document.addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))closeModal();});
document.addEventListener('input',e=>{if(e.target.id==='message-input'){drafts.set(selected,e.target.value);$('.send-button').disabled=Boolean(pending)||!e.target.value.trim();}if(e.target.id==='list-search'){const p=e.target.selectionStart;search=e.target.value;render();$('#list-search')?.setSelectionRange(p,p);}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();// Enter는 화면 크기와 상관없이 전송, Shift+Enter는 줄바꿈. 한글 조합 중의 Enter(글자 확정)는 전송하지 않는다.
 if(e.target.id==='message-input'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();send();}});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(e.target.id==='composer'){send();return;}const data=Object.fromEntries(new FormData(e.target));const button=e.target.querySelector('button[type=submit],button.primary-button');if(button)button.disabled=true;
 try{
 if(e.target.id==='profile-form'){if(photoUploadBusy)return;if(modal.type==='onboarding'&&data.adult!=='on')throw new Error('성인 참여 확인을 체크해줘.');accept(await api('profile',{nickname:data.nickname,age:data.age,status:data.status ?? state.profile.status,...(uploadPhotos===null?{}:{photos:uploadPhotos})}),{notify:false});const joined=modal.type==='onboarding';modal=null;renderModal();render();toast(joined?'반가워, '+state.profile.nickname+'!':'프로필을 저장했어.');}
 else if(e.target.id==='alias-form'){const id=modal.id;accept(await api('alias',{characterId:id,alias:data.alias}),{notify:false});openModal('profile',id);render();}
 else if(e.target.id==='feedback-form'){await api('feedback',data);openModal('feedback-done');}
 }catch(error){modalError=error.message;renderModal();}
});
document.addEventListener('change',async e=>{
 if(e.target.id!=='avatar-file'||photoUploadBusy)return;
 const files=Array.from(e.target.files || []);if(!files.length)return;
 if((uploadPhotos?.length || 0)+files.length>MAX_PROFILE_PHOTOS){toast('사진은 최대 4장까지 등록할 수 있어.');e.target.value='';return;}
 const owner=modal;photoUploadBusy=true;updatePhotoEditor();
 try{const photos=[];for(const file of files)photos.push(await preparePhoto(file));if(modal===owner)uploadPhotos=[...new Set([...uploadPhotos,...photos])];}
 catch(error){toast(error.message || '사진을 읽지 못했어. 다른 사진을 골라줘.');}
 finally{photoUploadBusy=false;if(modal?.type==='edit-profile')updatePhotoEditor();}
});
let photoGesture=null;
document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-photo-gallery]')&&!e.target.closest('button'))photoGesture={x:e.clientX,y:e.clientY,pointer:e.pointerId};});
document.addEventListener('pointercancel',()=>photoGesture=null);
document.addEventListener('pointerup',e=>{if(!photoGesture||e.pointerId!==photoGesture.pointer)return;const dx=e.clientX-photoGesture.x,dy=e.clientY-photoGesture.y;photoGesture=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.2){swipeMutedUntil=Date.now()+350;movePhoto(dx<0?1:-1);}});
document.addEventListener('keydown',e=>{if(modal&&['profile','photo'].includes(modal.type)&&!e.target.matches?.('input,textarea,select')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();movePhoto(e.key==='ArrowLeft'?-1:1);}});

let longPress;document.addEventListener('pointerdown',e=>{const bubble=e.target.closest('[data-message-bubble]');if(!bubble||e.target.closest('a'))return;longPress=setTimeout(()=>openModal('message-menu',bubble.dataset.messageBubble),550);});for(const type of ['pointerup','pointercancel','pointermove'])document.addEventListener(type,()=>clearTimeout(longPress));
document.addEventListener('contextmenu',e=>{const bubble=e.target.closest('[data-message-bubble]');if(bubble){e.preventDefault();openModal('message-menu',bubble.dataset.messageBubble);}});
window.addEventListener('hashchange',route);
// 저장된 대화를 먼저 받아 온 뒤에만 화면을 그리고 주기 조회를 시작한다.
let booting=false;
async function boot(){
 if(booting)return;booting=true;
 try{accept(await api('state'),{notify:false});route();if(!state.profile.onboarded)openModal('onboarding');}
 catch(e){app.innerHTML=`<div class="load-error"><div class="wordmark">sheshe<span>.</span></div><p>잠깐 연결이 끊겼어.<br>${esc(e.message)}</p><button class="primary-button" id="reload">다시 들어가기</button></div>`;$('#reload').onclick=boot;}
 finally{booting=false;}
}
let polling=false, refreshFailed=false;
async function refreshState(){
 if(!state)return;
 if(pending||document.hidden||polling){scheduleRefresh();return;}
 polling=true;
 const requestedAt=Date.now();
 // 단톡을 보고 있을 때만 '보는 중' 신호를 붙인다. 신호 없는 조회는 준비된 대화를 진행시키지 않는다.
 const signal=watching?{watch:'group',viewer:viewerId,n:++watchSeq}:null;
 try{
   const epoch=stateEpoch;
   const next=await withDeadline(abortSignal=>api('state',undefined,signal || undefined,{signal:abortSignal}));
   refreshFailed=false;
   // 기다리는 사이 전송·읽음 처리·화면 이동으로 화면이 더 새로워졌다면 이 응답은 과거다. 덮어쓰지 않고 다음 조회에 맡긴다.
   if(epoch!==stateEpoch||pending)return;
   // 조회가 오가는 사이 끝난 읽음 처리는 버리지 않고 합친다. (예전에는 이 경우 응답 전체를 버려, 그 응답에 실려 온 새 말풍선이
   // 다음 조회 때 다음 말풍선과 함께 두 개씩 나타났다.)
   for(const t of next.threads){const live=state.threads.find(x=>x.id===t.id);if(live&&(live.readSeq||0)>(t.readSeq||0)){t.readSeq=live.readSeq;t.unread=next.messages.filter(m=>m.thread_id===t.id&&m.sender!=='user'&&m.seq>t.readSeq).length;}}
   const changed=next.messages.at(-1)?.seq!==state.messages.at(-1)?.seq || JSON.stringify(next.threads)!==JSON.stringify(state.threads);
   if(changed){
     if(selected && !(pinned || nearBottom($('.message-scroll'))) && !unreadBoundary) unreadBoundary=firstUnread(next.messages,next.threads.find(t=>t.id===selected))?.id || null;
     accept(next);render();if(selected)markRead();
   }else{state.pendingReplies=next.pendingReplies;state.typing=next.typing;if(Number.isFinite(next.now)){state.now=next.now;clockSkew=next.now-Date.now();}syncTyping();}
 }catch{if(watching&&!refreshFailed){refreshFailed=true;toast('연결이 늦어지고 있어. 다시 연결하고 있어.');}}finally{polling=false;scheduleRefresh(watching&&!signal,requestedAt);} // 조회 도중 단톡에 들어왔다면 바로 신호를 보낸다.
}
// 다음 도착 시각에 맞춰 확인해 짧은 연속 메시지도 차례로 보여준다.
function scheduleRefresh(soon=false,requestedAt=null){
 clearTimeout(refreshTimer);
 if(!state)return;
 const due=Math.min(...(state?.pendingReplies || []).map(m=>m.deliverAt));
 const elapsed=Number.isFinite(requestedAt)?Math.max(0,Date.now()-requestedAt):0;
 const idle=watching?Math.max(120,WATCH_BEAT-elapsed):6000;
 const delay=refreshFailed ? WATCH_BEAT : soon ? 0 : document.hidden || !Number.isFinite(due) ? idle : Math.max(120,Math.min(idle,due-serverNow()+60));
 refreshTimer=setTimeout(refreshState,delay);
}
document.addEventListener('visibilitychange',()=>{syncWatch();if(!document.hidden){refreshState();markRead();}});
// 새로고침·탭 닫기·앱 전환: 떠난다고 알리고(keepalive), 뒤로 가기 캐시에서 돌아오면 다시 들어온 것으로 본다.
window.addEventListener('pagehide',()=>{pageGone=true;syncWatch();});
window.addEventListener('pageshow',()=>{if(pageGone){pageGone=false;syncWatch();}});
window.visualViewport?.addEventListener('resize',()=>{const scroll=$('.message-scroll');if(scroll && pinned)scroll.scrollTop=scroll.scrollHeight;});
boot();
