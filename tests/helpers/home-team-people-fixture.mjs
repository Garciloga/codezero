export function homePeopleFixture(count = 1000) {
  let inspections = 0;
  const people = Array.from({length: count}, (_, i) => ({user_id: `person-${i}`, display_name: `Persona ${i}`, job_title: i % 2 ? 'Puesto' : null, alert: i % 3 ? null : 'Revisión pendiente'}));
  const rows = people.map((person, i) => Object.defineProperty({percent: i % 101, total: 4, completed: i % 5,
    pending: [{}], overdue: [{}, {}], strengths: [{name: 'Comunicación'}], gaps: [{name: 'Planificación'}],
    competencies: [{name: 'Competencia con evidencia', count: 3, level: 3}, {name: 'Evidencia insuficiente', count: 2, level: 4}],
  }, 'user_id', {enumerable: true, get() {inspections++; return person.user_id;}}));
  return {people, insight: {rows, errors: []}, inspections: () => inspections};
}
