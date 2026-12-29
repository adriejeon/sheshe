import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore, buildModelContext } from '../server.mjs';
import generatedCards from '../supabase/functions/_shared/generated/cards.js';

const { characters } = JSON.parse(readFileSync(new URL('../design/runtime_character_cards.v1.json', import.meta.url)));

test('단톡에도 각자의 관계 반응을 전달하되 비공개 취향과 개인톡 이력은 분리한다', () => {
  const store = createStore();
  try {
    const sid = store.createSession().id;
    for (const card of characters) {
      const build = threadId => buildModelContext({ store, sessionId: sid, threadId, cast: [card.id], text: '너는 어떤 편이야?', replyTo: null });
      const group = build('group');
      assert.deepEqual(group.characters[0].conversation_persona, card.conversation_persona);
      assert.equal(group.characters[0].private, undefined);
      assert.equal(group.characters[0].relationship, undefined);
      assert.equal(JSON.stringify(group.characters).includes('intimacy_preferences'), false);
      assert.deepEqual(group.own_private_history, []);
      const dm = build(card.id);
      assert.deepEqual(dm.characters[0].private.intimacy_preferences, card.own_private_card.intimacy_preferences);
      assert.equal(dm.characters.length, 1);
      assert.deepEqual(dm.characters[0].conversation_persona, group.characters[0].conversation_persona);
    }
  } finally { store.db.close(); }
});

test('개인톡에는 본인의 실제 교류와 관계만 전달하고 다른 개인톡을 섞지 않는다',()=>{
  const store=createStore();
  try{
    const sid=store.createSession().id;
    const build=()=>buildModelContext({store,sessionId:sid,threadId:'momo',cast:['momo'],text:'오늘 어땠어?',replyTo:null});
    store.message(sid,'momo','user','오늘 어땠어?');
    store.message(sid,'joy','joy','다른 개인톡에서 받은 답장');
    let ctx=build();assert.deepEqual(ctx.characters[0].relationship,{familiarity:0});
    assert.equal(ctx.own_private_history.length,1);
    assert.equal(JSON.stringify(ctx).includes('다른 개인톡에서 받은 답장'),false);
    // 단톡에서 이미 친해진 첫 개인톡은 이력이 없는 낯선 상대와 구분한다.
    store.sql('UPDATE relations SET familiarity=4 WHERE session_id=? AND character_id=?',sid,'momo');
    ctx=build();assert.equal(ctx.characters[0].relationship.familiarity,4);
    store.message(sid,'momo','momo','일 끝내고 쉬는 중');
    ctx=build();assert.equal(ctx.own_private_history.at(-1).text,'일 끝내고 쉬는 중');
    assert.equal(ctx.characters[0].relationship.familiarity,4);
  }finally{store.db.close();}
});

test('배포용 카드에도 성격 반응과 무성향 중심의 분포가 보존된다', () => {
  assert.equal(characters.filter(c => c.own_private_card.intimacy_preferences.label === '무성향').length, 8);
  for (const card of characters) {
    const generated = generatedCards.find(c => c.id === card.id);
    assert.deepEqual(generated.public_card, card.public_card);
    assert.deepEqual(generated.conversation_persona, card.conversation_persona);
    assert.deepEqual(generated.own_private_card, card.own_private_card);
    const prefs = card.own_private_card.intimacy_preferences;
    assert(prefs.room_scale >= 1 && prefs.room_scale <= 10);
    assert(card.public_card.age >= 18);
    assert.equal(JSON.stringify(card.public_card).includes('intimacy_preferences'), false);
  }
});
