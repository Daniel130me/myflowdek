import assert from 'node:assert/strict';
import test from 'node:test';
import type { MemberInfo } from '@/features/core/model';
import { insertMention, mentionQueryAt, mentionSuggestions, mentionsStillInText, MENTION_SUGGESTION_LIMIT } from './comment-mentions';

const member = (id: string, name: string) => ({ id, name } as MemberInfo);

test('mentionQueryAt finds the word after @ before the cursor', () => {
  assert.equal(mentionQueryAt('Hi @ad', 6), 'ad');
  assert.equal(mentionQueryAt('Hi @', 4), '');
  assert.equal(mentionQueryAt('Hi @ada there', 13), null, 'cursor after a finished mention');
  assert.equal(mentionQueryAt('mail me@x', 9), 'x', 'any @ directly before the cursor counts');
  assert.equal(mentionQueryAt('', 0), null);
});

test('mentionSuggestions matches names case-insensitively and caps the list', () => {
  const people = Array.from({ length: 8 }, (_, i) => member(`u${i}`, `Ada ${i}`));
  assert.equal(mentionSuggestions(people, '').length, MENTION_SUGGESTION_LIMIT);
  assert.deepEqual(mentionSuggestions([member('a', 'Ada Obi'), member('b', 'Tunde')], 'OBI').map(m => m.id), ['a']);
  assert.deepEqual(mentionSuggestions([member('a', 'Ada')], 'zz'), []);
});

test('insertMention replaces the partial mention and places the cursor after it', () => {
  const result = insertMention('Hi @ad, thanks', 6, member('a', 'Ada Obi'));
  assert.equal(result.text, 'Hi @Ada , thanks');
  assert.equal(result.cursor, 'Hi @Ada '.length);
});

test('mentionsStillInText drops people whose mention was deleted', () => {
  const people = [member('a', 'Ada Obi'), member('t', 'Tunde Bello')];
  assert.deepEqual(mentionsStillInText(['a', 't'], people, 'Thanks @Ada!'), ['a']);
  assert.deepEqual(mentionsStillInText(['gone'], people, '@Ada'), [], 'unknown ids are dropped');
});
