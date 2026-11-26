export interface KitLineInput {
  productId: string; quantity: number; unit: string; unitScale: number; lotId?: string | null;
}
export interface KitLine extends KitLineInput { lotId: string | null; }
export interface KitOutput { productId: string; quantity: number; unitScale: number; lotId?: string | null; }
export interface KitDefinitionInput {
  name: string; description?: string | null;
  lines: KitLineInput[];
  outputProductId?: string | null; outputQuantity?: number; outputUnitScale?: number;
}
export interface KitDefinition {
  name: string; description: string | null;
  lines: KitLine[];
  output: { productId: string; quantity: number; unitScale: number } | null;
}
export interface ConsumptionLine {
  productId: string; lotId: string | null; unit: string; unitScale: number;
  perKit: number; total: number;
}
export interface BalanceLine { productId: string; locationId: string; lotId?: string | null; available: number; }
export interface Shortage { productId: string; lotId: string | null; required: number; available: number; }
export interface StockEventDescriptor {
  kind: "production" | "kit_reversal" | "receive" | "adjust_out";
  productId: string; locationId: string; lotId: string | null;
  quantity: number; referenceId: string | null; reason: string;
}
export interface ProductionRecord {
  id: string; status: "produced" | "reversed";
  locationId: string; reason: string;
  consumption: ConsumptionLine[];
  output?: { productId: string; quantity: number; lotId?: string | null } | null;
}
export declare const MAX_LINES: number;
export declare function kitQuantityToBaseUnits(text: string, scale: number): number;
export declare function kitQuantityFromBaseUnits(n: number, scale: number): string;
export declare function validateKitLine(line: KitLineInput, index: number): KitLine;
export declare function validateKitDefinition(def: KitDefinitionInput): KitDefinition;
export declare function computeConsumption(lines: readonly KitLine[], kitQuantity: number): ConsumptionLine[];
export declare function validateAvailability(consumption: readonly ConsumptionLine[], balances: readonly BalanceLine[], locationId: string): { ok: boolean; shortages: Shortage[] };
export declare function buildProductionEvents(args: {
  productionId: string; locationId: string; lines: readonly KitLine[];
  kitQuantity: number; output?: KitOutput | null; reason: string;
}): StockEventDescriptor[];
export declare function buildReversalEvents(production: ProductionRecord): StockEventDescriptor[];
