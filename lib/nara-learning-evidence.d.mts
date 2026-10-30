export interface NaraKnowledgeEvidenceAudit{
 readonly sourceMatches:boolean;
 readonly scope:'git-blob-integrity-only';
 readonly reasons:readonly string[];
 readonly mayPublish:false;
}
export declare function auditNaraKnowledgeSource(
 proposal:unknown,file:unknown,checkedOn:unknown
):Readonly<NaraKnowledgeEvidenceAudit>;
