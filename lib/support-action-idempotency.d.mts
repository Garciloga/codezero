export type SupportReplayAction = 'customer_reply' | 'operator_reply' | 'operator_note';
export type SupportReplayRequest = Readonly<{
  action: SupportReplayAction;
  requestId: string;
  payload: Readonly<{body: string; status?: 'waiting_user' | 'in_progress'}>;
}>;
export const SUPPORT_REPLAY_ACTIONS: readonly SupportReplayAction[];
export function prepareSupportReplay(
  action: SupportReplayAction, requestId: string, body: string, status?: string | null
): SupportReplayRequest;
