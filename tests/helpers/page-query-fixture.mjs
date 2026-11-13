/** Local thenable query double. Records executed reads, not merely constructed builders. */
export function pageQueryFixture(rows = {}, {cap = Infinity, wait = async () => {}} = {}) {
  const calls = [];
  const client = {from(table) {
    const query = {table, filters: []};
    const read = async single => {
      calls.push(query); await wait(query);
      let data = [...(rows[table] ?? [])];
      for (const {kind, column, value} of query.filters) {
        if (kind === 'eq') data = data.filter(row => row[column] === value);
        if (kind === 'in') data = data.filter(row => value.includes(row[column]));
      }
      data = data.slice(0, Math.min(cap, query.max ?? Infinity));
      return {data: single ? data[0] ?? null : data, error: null};
    };
    const builder = {
      select(columns) {query.columns = columns; return this;},
      order() {return this;},
      limit(max) {query.max = max; return this;},
      maybeSingle() {return read(true);},
      then(resolve, reject) {return read(false).then(resolve, reject);},
    };
    for (const kind of ['eq', 'in', 'gte', 'lte', 'neq']) builder[kind] = function(column, value) {
      query.filters.push({kind, column, value}); return this;
    };
    return builder;
  }};
  return {calls, client};
}
