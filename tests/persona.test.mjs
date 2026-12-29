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
      assert.equal(JSON.stringify(group.characters).includes('intimacy_preferences'), false);
      assert.deepEqual(group.own_private_history, []);
      const dm = build(card.id);
      assert.deepEqual(dm.characters[0].private.intimacy_preferences, card.own_private_card.intimacy_preferences);
      assert.equal(dm.characters.length, 1);
      assert.deepEqual(dm.characters[0].conversation_persona, group.characters[0].conversation_persona);
    }
  } finally { store.db.close(); }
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
