/** Vista previa de planes 360° propuestos en «Mi plan». Apagada por defecto; nunca habilita cobros. */
export const proposedPlansPreview = (env: Record<string, string | undefined>) => env.GARCILOGA_360_PROPOSAL_PREVIEW === '1';
