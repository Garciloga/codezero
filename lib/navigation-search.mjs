function normalize(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

// Built only from the current user's authorized menu; never shared or persisted.
export function indexNavigation(groups) {
  return groups.flatMap(group => group.items
    .filter(item => item.length >= 2)
    .map(([label, href]) => ({label, href, category: group.title,
      searchText: normalize(label + ' ' + group.title)})));
}

export function searchNavigation(destinations, query) {
  const search = normalize(query.trim());
  const results = [];
  for (const destination of destinations) {
    if (!search || destination.searchText.includes(search)) {
      results.push(destination);
      if (results.length === 10) break;
    }
  }
  return results;
}
