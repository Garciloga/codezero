import {companyName} from '../engine.ts';
import type {SimulatedCompany, SimulatedCompanyInput} from './contracts.ts';

const SENSITIVE_PATTERN = /(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:https?:\/\/\S+)|(?:\+?\d[\d\s().-]{7,}\d)/iu;
function safeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') throw new Error('INVALID_SYNTHETIC_CONTEXT');
  const normalized = value.normalize('NFC').trim();
  if (!normalized || [...normalized].length > maxLength ||
      /[\p{Cc}\p{Cf}<>]/u.test(normalized) || SENSITIVE_PATTERN.test(normalized)) {
    throw new Error('INVALID_SYNTHETIC_CONTEXT');
  }
  return normalized;
}
function safeList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    throw new Error('INVALID_SYNTHETIC_CONTEXT');
  }
  return value.map(entry => safeText(entry, 240));
}
/** Structural checks only; synthetic provenance must additionally be attested/reviewed server-side. */
export function configureSyntheticCompany(input: SimulatedCompanyInput): SimulatedCompany {
  if (!input || typeof input !== 'object') throw new Error('INVALID_SYNTHETIC_CONTEXT');
  const name = companyName(input.name);
  if (SENSITIVE_PATTERN.test(name)) throw new Error('INVALID_SYNTHETIC_CONTEXT');
  return {
    name,
    sector: safeText(input.sector, 80),
    context: safeText(input.context, 2000),
    challenges: safeList(input.challenges),
    resources: safeList(input.resources),
    objectives: safeList(input.objectives),
    dataClassification: 'synthetic',
  };
}
