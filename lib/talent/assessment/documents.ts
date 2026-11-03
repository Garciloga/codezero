import {createHash} from "node:crypto";
import {text,invalid} from "./domain.ts";
export function validateDocument(bytes:Uint8Array,mime:string,name:string) {
  if(bytes.length<1 || bytes.length>5242880 || !text(name,160).trim() || /[\\/\r\n\u0000]/.test(name)) invalid();
  const b=Buffer.from(bytes);
  const valid=mime==="application/pdf"?b.subarray(0,5).toString()==="%PDF-":
    mime==="image/png"?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
    mime==="image/jpeg"?b[0]===255&&b[1]===216&&b[2]===255:
    mime==="text/plain"?!b.includes(0)&&Buffer.from(new TextDecoder("utf-8",{fatal:true}).decode(b)).equals(b):false;
  if(!valid) invalid();
  return {content_base64:b.toString("base64"),byte_size:b.length,sha256:createHash("sha256").update(b).digest("hex")};
}
