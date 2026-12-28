/**
 * Text helpers for @mentions in comment and reply boxes. Pure, so the
 * behaviour is tested without rendering (comment-mentions.test.ts).
 */
import type { MemberInfo } from '@/features/core/model';

/** How many people the @mention list shows at once. */
export const MENTION_SUGGESTION_LIMIT = 5;

/**
 * The word being typed after an "@" right before the cursor, or null when
 * the cursor is not in a mention. "Hi @ad|" gives "ad"; "Hi @|" gives "".
 */
export function mentionQueryAt(text: string, cursor: number): string | null {
  const match = text.slice(0, cursor).match(/@(\w*)$/);
  return match ? match[1] : null;
}

/** People whose name contains the query (case-insensitive), first few only. */
export function mentionSuggestions(members: MemberInfo[], query: string): MemberInfo[] {
  const needle = query.toLowerCase();
  const matches = needle ? members.filter(member => member.name.toLowerCase().includes(needle)) : members;
  return matches.slice(0, MENTION_SUGGESTION_LIMIT);
}

/**
 * Replaces the "@partial" before the cursor with "@FirstName " and returns
 * the new text and where the cursor goes (just after the inserted mention).
 */
export function insertMention(text: string, cursor: number, member: MemberInfo): { text: string; cursor: number } {
  const before = text.slice(0, cursor).replace(/@\w*$/, `@${member.name.split(' ')[0]} `);
  return { text: before + text.slice(cursor), cursor: before.length };
}

/**
 * The people picked from the @mention list whose "@FirstName" is still in
 * the text, so deleting a mention before sending doesn't notify them.
 */
export function mentionsStillInText(pickedIds: string[], members: MemberInfo[], text: string): string[] {
  return pickedIds.filter(id => {
    const member = members.find(candidate => candidate.id === id);
    return member ? text.includes(`@${member.name.split(' ')[0]}`) : false;
  });
}
