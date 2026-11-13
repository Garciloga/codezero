import "server-only";
import {Buffer} from "node:buffer";

export const LEAVE_REQUEST_PAGE_SIZE=100;
type Cursor={createdAt:string;id:string};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTANT=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
export function decodeLeaveRequestCursor(raw:string):Cursor|null{
 if(raw.length>512||!raw.length||/[^A-Za-z0-9_-]/.test(raw))return null;
 try{
  const value=JSON.parse(Buffer.from(raw,"base64url").toString("utf8"));
  if(!value||typeof value!=="object"||Array.isArray(value)||value.v!==1||
    typeof value.id!=="string"||!UUID.test(value.id)||typeof value.createdAt!=="string"||
    value.id.trim()!==value.id||value.createdAt.trim()!==value.createdAt||
    !INSTANT.test(value.createdAt)||!Number.isFinite(Date.parse(value.createdAt)))return null;
  const day=value.createdAt.slice(0,10);
  if(new Date(day+"T00:00:00Z").toISOString().slice(0,10)!==day)return null;
  return {id:value.id,createdAt:value.createdAt};
 }catch{return null;}
}
/** Preserve PostgreSQL microseconds; Date.toISOString() would lose precision. */
export function encodeLeaveRequestCursor(row:{id:string;created_at:string}):string{
 return Buffer.from(JSON.stringify({v:1,id:row.id,createdAt:row.created_at})).toString("base64url");
}
