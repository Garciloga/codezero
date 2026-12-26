import { PGlite } from "@electric-sql/pglite";
import { bootstrap, read, setupPaths, testPaths } from "./service360-sql-fixtures.mjs";

// These fixtures compare statement timestamps, so execute each top-level
// command separately, as psql does with ON_ERROR_STOP.
const timestampFixtures = new Set([
  "tests/sql/service360-web.sql",
  "tests/sql/service360-response-metrics.sql",
  "tests/sql/service360-csat.sql",
]);

const database = new PGlite();
let path;
try {
  await database.exec(bootstrap);
  for (path of setupPaths) {
    await database.exec(read(path));
    console.log("PASS", path);
  }
  for (path of testPaths) {
    const sql = read(path);
    if (timestampFixtures.has(path)) {
      const tokens = /--[^\n]*|\$\$[\s\S]*?\$\$|'(?:''|[^'])*'|;/g;
      let start = 0;
      for (const match of sql.matchAll(tokens)) {
        if (match[0] !== ";") continue;
        await database.exec(sql.slice(start, match.index + 1));
        start = match.index + 1;
      }
      if (sql.slice(start).trim()) await database.exec(sql.slice(start));
    } else {
      for (const batch of sql.split(/(?=^begin;\n)|(?<=^rollback;\n)/mi)) {
        if (batch.trim()) await database.exec(batch);
      }
    }
    console.log("PASS", path);
  }
} catch (error) {
  console.error("FAIL", path ?? "bootstrap", error.message);
  process.exitCode = 1;
} finally {
  await database.close();
}
