import type {Command} from '../detroid/engine.ts';
import type {ConversationView} from './model.ts';

/**
 * Garciloga Evolution · Frente 1 · saved attempts (migration 20261103130000). The server replays the
 * commands with the canonical engine and derives every stored field from that replay. Owner-only:
 * leaders and admins never read practice attempts.
 */
export type SavedAttempt = {id: string; conversation_id: string; conversation_version: number; difficulty: 'guided' | 'standard';
  commands: Command[]; finished: boolean; metrics: Record<string, number>; positive: number; negative: number; revision: number; updated_at: string};
export function attemptSummary(view: ConversationView) {
  const f = view.evaluation?.findings ?? [];
  return {finished: view.finished, metrics: view.metrics, positive: f.reduce((n, x) => n + x.positive.length, 0), negative: f.reduce((n, x) => n + x.negative.length, 0)};
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type AttemptRequest =
  | {action: 'save'; attemptId: string | null; revision: number; conversation: string; difficulty: 'guided' | 'standard'; commands: unknown[]}
  | {action: 'delete'; attemptId: string};
export function decodeAttemptRequest(b: unknown): AttemptRequest | null {
  const o = (b && typeof b === 'object' && !Array.isArray(b) ? b : null) as Record<string, unknown> | null;
  if (!o) return null;
  if (o.action === 'delete') return typeof o.attemptId === 'string' && UUID.test(o.attemptId) ? {action: 'delete', attemptId: o.attemptId} : null;
  if (o.action !== 'save' || typeof o.conversation !== 'string' || !['guided', 'standard'].includes(String(o.difficulty)) || !Array.isArray(o.commands) || o.commands.length > 40) return null;
  const attemptId = o.attemptId === null || o.attemptId === undefined ? null : typeof o.attemptId === 'string' && UUID.test(o.attemptId) ? o.attemptId : 'x';
  const revision = attemptId ? Number(o.revision) : 0;
  if (attemptId === 'x' || !Number.isInteger(revision) || revision < 0) return null;
  return {action: 'save', attemptId, revision, conversation: o.conversation, difficulty: o.difficulty as 'guided' | 'standard', commands: o.commands};
}
export function conversationSaveEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_PRISMA_CONVERSATION_SAVE === '1';
}
