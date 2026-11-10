import type {Notice} from './notification-types';
export function requestNotificationFeed(
  key:string,
  load?:typeof fetch,
  timeoutMs?:number
):Promise<{notices?:Notice[];incomplete?:boolean}>;
