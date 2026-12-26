export function normalizeProgramQuery(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ")
    .trim();
}
export function filterProgramCatalog(programs, query) {
  const terms = normalizeProgramQuery(query).split(" ").filter(Boolean);
  if (terms.length === 0) return [...programs];
  return programs.filter(program => {
    const haystack = normalizeProgramQuery(program.title + " " + program.key.replace(/[_-]/g, " ") + " " + (program.searchTerms ?? ""));
    return terms.every(term => haystack.includes(term));
  });
}
