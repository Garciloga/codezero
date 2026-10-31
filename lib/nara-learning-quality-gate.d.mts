export interface NaraSyntheticReadiness {
 syntheticGatePassed:boolean;scope:'synthetic-only';total:number;passed:number;failed:number;reasons:readonly string[];
}
export declare function auditNaraSyntheticReadiness(scenarios?:readonly unknown[]):Readonly<NaraSyntheticReadiness>;
