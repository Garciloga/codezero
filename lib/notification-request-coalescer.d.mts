import type {Notice} from './notification-types';
export function requestNotificationFeed(
  key:string,
  load?:typeof fetch
):Promise<{notices?:Notice[];incomplete?:boolean}>;
