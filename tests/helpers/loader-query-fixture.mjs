/** In-memory transport for server-loader tests. Applies filters/ranges, records
 * executed reads, and can retain a read to inspect concurrency without timing. */
export function loaderQueryFixture(rows, {wait = async () => {}, errorTable = null, observe = row => row, apiCap = Infinity} = {}) {
  const calls = [];
  const client = {from(table) {
    const query = {table, filters: [], orders: []};
    async function read(single = false) {
      calls.push(query); await wait(query);
      if (table === errorTable) return {data: null, error: {message: 'fixture unavailable'}};
      let data = [...(rows[table] ?? [])];
      for (const {kind, column, value} of query.filters) {
        data = data.filter(row => kind === 'in' ? value.includes(row[column]) : row[column] === value);
      }
      data.sort((a, b) => {
        for (const {column, ascending} of query.orders) {
          if (a[column] !== b[column]) return (a[column] > b[column] ? 1 : -1) * (ascending ? 1 : -1);
        }
        return 0;
      });
      const count = query.count ? data.length : null;
      if (query.range) data = data.slice(query.range[0], query.range[1] + 1);
      if (query.max) data = data.slice(0, query.max);
      data = data.slice(0, apiCap);
      data = data.map(row => observe(row, table));
      return {data: single ? data[0] ?? null : data, error: null, count};
    }
    const builder = {
      select(columns, options) {query.columns = columns; if (options?.count) query.count = options.count; return this;},
      order(column, {ascending = true} = {}) {query.orders.push({column, ascending}); return this;},
      range(start, end) {query.range = [start, end]; return this;},
      limit(max) {query.max = max; return this;},
      maybeSingle() {return read(true);},
      then(resolve, reject) {return read().then(resolve, reject);},
    };
    for (const kind of ['eq', 'in', 'is']) builder[kind] = function(column, value) {
      query.filters.push({kind, column, value}); return this;
    };
    return builder;
  }};
  return {client, calls};
}
