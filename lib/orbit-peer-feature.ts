/** Disabled until multi-tenant review and the explicit final integration gate. */
export function orbitPeerEndorsementsEnabled(){
 return process.env.ORBIT_PEER_ENDORSEMENTS_ENABLED === 'true';
}
