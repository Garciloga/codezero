export interface NaraKnowledgeProposal {
 id:string;question:string;answer:string;category:string;keywords:readonly string[];
 evidence:Readonly<{sourcePath:string;sourceSha:string;verifiedOn:string}>;
 digest:string;status:'pending_review';
}
export declare function naraKnowledgePrivacyFlags(values:unknown):string[];
export declare function createNaraKnowledgeProposal(input:unknown):Readonly<NaraKnowledgeProposal>|null;
export declare function recordNaraEditorialDecision(proposal:NaraKnowledgeProposal,review:unknown):
 Readonly<{id:string;digest:string;decision:'approve'|'reject';reviewerId:string;reviewedOn:string;publication:'requires-separate-verified-release'}>|null;
export declare function naraKnowledgeQueueStats(proposals:unknown):Readonly<{pending:number;duplicates:number;invalid:number}>;
