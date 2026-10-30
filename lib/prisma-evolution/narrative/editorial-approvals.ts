/**
 * Editorial approval record. A chapter version may be `published` only if it is
 * listed here with the fingerprint that was approved; tests enforce it. A new
 * contentVersion needs a new entry, so approval never silently carries over.
 */
export type EditorialApproval = Readonly<{
  date: string;
  approver: string;
  scope: string;
  chapters: readonly Readonly<{key: string; version: number; fingerprint: string}>[];
}>;

export const EDITORIAL_APPROVALS: readonly EditorialApproval[] = Object.freeze([
  {
    date: '2026-10-30',
    approver: 'Propietario del producto Garciloga (aprobación explícita en la sesión de desarrollo de Frente 2)',
    scope: 'Texto es-MX de las temporadas 01–12 (36 capítulos) en sus versiones vigentes. No cubre traducciones.',
    chapters: [
      {key:'pe-s01-c1', version:1, fingerprint:'82c4e279'},
      {key:'pe-s01-c2', version:1, fingerprint:'24176ceb'},
      {key:'pe-s01-c3', version:1, fingerprint:'1f3efa92'},
      {key:'pe-s02-c1', version:1, fingerprint:'342d7936'},
      {key:'pe-s02-c2', version:1, fingerprint:'0ec45ebb'},
      {key:'pe-s02-c3', version:1, fingerprint:'896a32a2'},
      {key:'pe-s03-c1', version:1, fingerprint:'4e18e6f1'},
      {key:'pe-s03-c2', version:1, fingerprint:'9616147a'},
      {key:'pe-s03-c3', version:1, fingerprint:'79cf5721'},
      {key:'pe-s04-c1', version:1, fingerprint:'6279e4ef'},
      {key:'pe-s04-c2', version:2, fingerprint:'df3d53c0'},
      {key:'pe-s04-c3', version:1, fingerprint:'609f72d0'},
      {key:'pe-s05-c1', version:1, fingerprint:'c6e5b106'},
      {key:'pe-s05-c2', version:1, fingerprint:'b7370317'},
      {key:'pe-s05-c3', version:1, fingerprint:'49c6ca2f'},
      {key:'pe-s06-c1', version:1, fingerprint:'2facba79'},
      {key:'pe-s06-c2', version:1, fingerprint:'6d94bb21'},
      {key:'pe-s06-c3', version:1, fingerprint:'6134f6b7'},
      {key:'pe-s07-c1', version:1, fingerprint:'c5da115c'},
      {key:'pe-s07-c2', version:1, fingerprint:'860e0cac'},
      {key:'pe-s07-c3', version:1, fingerprint:'01658a41'},
      {key:'pe-s08-c1', version:1, fingerprint:'3432bf9c'},
      {key:'pe-s08-c2', version:1, fingerprint:'96993da4'},
      {key:'pe-s08-c3', version:1, fingerprint:'babe80a0'},
      {key:'pe-s09-c1', version:1, fingerprint:'55c8ce82'},
      {key:'pe-s09-c2', version:1, fingerprint:'b1943e3d'},
      {key:'pe-s09-c3', version:1, fingerprint:'2249571f'},
      {key:'pe-s10-c1', version:1, fingerprint:'e36b715d'},
      {key:'pe-s10-c2', version:1, fingerprint:'ed496242'},
      {key:'pe-s10-c3', version:1, fingerprint:'3de04810'},
      {key:'pe-s11-c1', version:1, fingerprint:'9119d7df'},
      {key:'pe-s11-c2', version:1, fingerprint:'513b0620'},
      {key:'pe-s11-c3', version:1, fingerprint:'92d62866'},
      {key:'pe-s12-c1', version:1, fingerprint:'095e8540'},
      {key:'pe-s12-c2', version:1, fingerprint:'aae23421'},
      {key:'pe-s12-c3', version:1, fingerprint:'1488b120'},
    ],
  },
]);

/**
 * Translation approvals. The fingerprint covers the whole overlay (chapter strings
 * and generated-text unknowns); any edit to the English needs a new approval.
 */
export const TRANSLATION_APPROVALS: readonly Readonly<{locale: 'en'; date: string; approver: string; fingerprint: string}>[] = Object.freeze([
  {locale: 'en', date: '2026-10-30', approver: 'Propietario del producto Garciloga (aprobación explícita en la sesión de desarrollo de Frente 2)', fingerprint: '1cb891ef'},
]);
