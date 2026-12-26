import type {Text, WorldDefinition} from '../types.ts';

export const t = (es: string, en: string): Text => ({es, en});

/** Variables ocultas comunes de Customer Success. Cada escenario puede reemplazarlas. */
export const CS_WORLD: WorldDefinition = {
  humorCliente: [
    {id: 'receptivo', weight: 2, label: t('Receptivo', 'Receptive')},
    {id: 'tenso', weight: 2, label: t('Tenso', 'Tense')},
    {id: 'agotado', weight: 1, label: t('Agotado por el problema', 'Worn out by the issue')},
  ],
  presupuesto: [
    {id: 'holgado', weight: 1, label: t('Holgado', 'Comfortable')},
    {id: 'ajustado', weight: 2, label: t('Ajustado', 'Tight')},
  ],
  competidor: [
    {id: 'cerca', weight: 1, label: t('Un competidor ya está en conversaciones', 'A competitor is already in talks')},
    {id: 'lejos', weight: 2, label: t('Sin competidor activo', 'No active competitor')},
  ],
  interlocutor: [
    {id: 'politico', weight: 1, label: t('Político: cuida su posición interna', 'Political: protects their internal position')},
    {id: 'tecnico', weight: 1, label: t('Técnico: quiere evidencia y detalle', 'Technical: wants evidence and detail')},
  ],
};

export const INVESTIGATE_COST = {tiempo: -6} as const;
