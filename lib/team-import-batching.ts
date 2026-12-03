import {createHash} from 'node:crypto';
import {IMPORT_CHUNK_ROWS,type ImportRow} from './team-import.ts';

/** Stable boundaries use the original spreadsheet row, not the changing set of pending invitations. */
export function importRowsForChunk(rows:ImportRow[],index:number):ImportRow[]{
 return rows.filter(row=>Math.floor((row.row-2)/IMPORT_CHUNK_ROWS)===index);
}
export function importChunkHash(rows:ImportRow[]):string{
 return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}
export function importChunkRequestId(requestId:string,index:number):string{
 const hex=createHash('sha256').update(`${requestId}:${index}`).digest('hex');
 return `${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-${((parseInt(hex[16],16)&3)|8).toString(16)}${hex.slice(17,20)}-${hex.slice(20,32)}`;
}
export function importChunkReceiptFingerprint(fileFingerprint:string,hash:string):string{
 return createHash('sha256').update(`${fileFingerprint}:${hash}`).digest('hex');
}
