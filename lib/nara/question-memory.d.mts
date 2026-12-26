export declare const MEMORY_RETENTION_DAYS:90;
export declare const MEMORY_MAX_LENGTH:140;
export declare const MEMORY_MIN_WORDS:3;
export declare const PLACEHOLDERS:Readonly<{email:string;number:string;link:string;id:string;name:string}>;
export declare function redactQuestionForMemory(question:unknown):{storable:boolean;text:string;redactions:string[]};
export type MemoryReason='sin_respuesta'|'baja_confianza';
export declare function memoryReason(
  answer:{status:string}|null|undefined,
  confidence?:{level:string}|null
):MemoryReason|null;
