#!/usr/bin/env node
/** Offline catalog reconciliation. No credentials, database client or network calls. */
import ts from 'typescript';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { inventoryFromSources, readLocalSources } from './garciloga-local-schema-inventory.mjs';
export const QA_REF = 'lfbviwinvgcydgcpfezp';
const identifier = /^[a-zA-Z_][a-zA-Z0-9_$]*$/;
const literal = node => node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : null;
function access(node) { return ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node); }
function method(node) { return ts.isCallExpression(node) && access(node.expression) ? (ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : literal(node.expression.argumentExpression)) : null; }
function receiver(node) { return node.expression.expression; }
function hasProperty(node, name) { if (!node)
    return false; if (ts.isPropertyAccessExpression(node))
    return node.name.text === name || hasProperty(node.expression, name); if (ts.isCallExpression(node))
    return hasProperty(node.expression, name); return false; }
function ignored(node) { const r = receiver(node); return ts.isIdentifier(r) && ['Array', 'Buffer', 'Object'].includes(r.text); }
function operation(node) { let n = node; while (ts.isCallExpression(n) && access(n.expression)) {
    if (method(n) === 'from')
        return n;
    n = receiver(n);
} return null; }
function schemaFor(node) { let n = receiver(node); while (ts.isCallExpression(n) && access(n.expression)) {
    if (method(n) === 'schema')
        return literal(n.arguments[0]);
    n = receiver(n);
} return 'public'; }
function splitProjection(text) { let depth = 0, start = 0, out = []; for (let i = 0; i < text.length; i++) {
    if (text[i] === '(')
        depth++;
    if (text[i] === ')')
        depth--;
    if (depth < 0)
        return null;
    if (text[i] === ',' && depth === 0) {
        out.push(text.slice(start, i));
        start = i + 1;
    }
} if (depth)
    return null; out.push(text.slice(start)); return out; }
export function projectionColumns(text) {
    const columns = [], unresolved = [];
    if (text === null)
        return { columns, unresolved: ['dynamic_projection'], wildcard: false };
    const parts = splitProjection(text);
    if (!parts)
        return { columns, unresolved: ['invalid_projection'], wildcard: false };
    let wildcard = false;
    for (const raw of parts) {
        const part = raw.trim();
        if (part === '*') {
            wildcard = true;
            continue;
        }
        if (part.includes('::')) {
            unresolved.push('cast_projection');
            continue;
        }
        if (part.includes('(')) {
            unresolved.push('joined_or_aggregate_projection');
            continue;
        }
        const name = part.includes(':') ? part.slice(part.lastIndexOf(':') + 1) : part, base = name.split(/->>?/)[0];
        if (identifier.test(base))
            columns.push(base);
        else
            unresolved.push('non_scalar_projection');
    }
    return { columns: [...new Set(columns)].sort(), unresolved: [...new Set(unresolved)].sort(), wildcard };
}
export function extractApplicationContract(sources) {
    const tables = new Map(), rpcs = [], storage = [], unresolved = [];
    let parsed = 0;
    for (const { path, source } of [...sources].sort((a, b) => a.path.localeCompare(b.path))) {
        const sf = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
        if (sf.parseDiagnostics.length)
            throw Error('SOURCE_PARSE_FAILED:' + path);
        parsed++;
        const location = node => ({ file: path, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 });
        const resource = node => {
            const name = literal(node.arguments[0]), schema = schemaFor(node);
            if (!name || !schema || !identifier.test(name) || !identifier.test(schema))
                return null;
            const key = schema + '.' + name;
            if (!tables.has(key))
                tables.set(key, { schema, name, columns: new Set(), references: [], wildcard: false });
            return tables.get(key);
        };
        const visit = node => {
            if (ts.isPropertyAccessExpression(node) && ['from', 'rpc'].includes(node.name.text) && !(ts.isIdentifier(node.expression) && ['Array', 'Buffer', 'Object'].includes(node.expression.text)) && !(ts.isCallExpression(node.parent) && node.parent.expression === node))
                unresolved.push({ kind: 'indirect_database_method', ...location(node) });
            if (ts.isCallExpression(node) && access(node.expression)) {
                const name = method(node);
                if (name === 'from' && !ignored(node)) {
                    if (hasProperty(receiver(node), 'storage'))
                        storage.push({ bucket: literal(node.arguments[0]), ...location(node) });
                    else {
                        const table = resource(node);
                        if (table)
                            table.references.push(location(node));
                        else
                            unresolved.push({ kind: 'dynamic_relation', ...location(node) });
                    }
                }
                if (name === 'rpc') {
                    const schema = schemaFor(node), rpc = literal(node.arguments[0]);
                    const args = node.arguments[1];
                    let complete = true, parameters = [];
                    if (args) {
                        if (ts.isObjectLiteralExpression(args)) {
                            for (const prop of args.properties) {
                                if (ts.isSpreadAssignment(prop) || !prop.name || ts.isComputedPropertyName(prop.name)) {
                                    complete = false;
                                    continue;
                                }
                                const key = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null;
                                if (key && identifier.test(key))
                                    parameters.push(key);
                                else
                                    complete = false;
                            }
                        }
                        else
                            complete = false;
                    }
                    if (!rpc || !schema || !identifier.test(rpc) || !identifier.test(schema))
                        unresolved.push({ kind: 'dynamic_rpc', ...location(node) });
                    else {
                        rpcs.push({ schema, name: rpc, parameters: [...new Set(parameters)].sort(), arguments_complete: complete, ...location(node) });
                        if (!complete)
                            unresolved.push({ kind: 'dynamic_rpc_arguments', ...location(node) });
                    }
                }
                if (['select', 'eq', 'neq', 'in', 'is', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'order', 'contains', 'containedBy', 'overlaps', 'filter', 'match', 'or'].includes(name)) {
                    const root = operation(receiver(node));
                    if (root && !ignored(root) && !hasProperty(receiver(root), 'storage')) {
                        const table = resource(root);
                        if (table) {
                            if (name === 'select') {
                                const projection = projectionColumns(node.arguments.length ? literal(node.arguments[0]) : '*');
                                projection.columns.forEach(c => table.columns.add(c));
                                table.wildcard ||= projection.wildcard;
                                projection.unresolved.forEach(kind => unresolved.push({ kind, ...location(node) }));
                            }
                            else if (['or', 'match'].includes(name))
                                unresolved.push({ kind: 'compound_filter', ...location(node) });
                            else {
                                const col = literal(node.arguments[0]);
                                if (col && identifier.test(col))
                                    table.columns.add(col);
                                else
                                    unresolved.push({ kind: 'dynamic_or_nested_column', ...location(node) });
                            }
                        }
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(sf);
    }
    if (!tables.size && !rpcs.length)
        throw Error('EMPTY_APPLICATION_CONTRACT');
    const fingerprint = createHash('sha256');
    for (const s of [...sources].sort((a, b) => a.path.localeCompare(b.path)))
        fingerprint.update(s.path + '\0' + createHash('sha256').update(s.source).digest('hex') + '\n');
    return { files: parsed, source_fingerprint: fingerprint.digest('hex'), relations: [...tables.values()].map(t => ({ ...t, columns: [...t.columns].sort() })).sort((a, b) => (a.schema + '.' + a.name).localeCompare(b.schema + '.' + b.name)), rpcs, storage_references: storage, unresolved };
}
export function readApplicationSources(root) {
    const out = [];
    function visit(path) { for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const full = join(path, entry.name);
        if (entry.isSymbolicLink())
            throw Error('SYMLINK_IN_SOURCE');
        if (entry.isDirectory())
            visit(full);
        else if (/\.(?:ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts'))
            out.push({ path: relative(root, full).replaceAll('\\', '/'), source: readFileSync(full, 'utf8') });
    } }
    for (const dir of ['app', 'lib']) {
        const full = resolve(root, dir);
        if (!lstatSync(full).isDirectory())
            throw Error('MISSING_SOURCE_DIRECTORY');
        visit(full);
    }
    return out;
}
export function validateCatalogSnapshot(snapshot, { projectRef = QA_REF, now = new Date(), maxAgeHours = 24 } = {}) {
    if (snapshot?.schema_version !== 1 || snapshot.project_ref !== projectRef || projectRef !== QA_REF)
        throw Error('UNTRUSTED_SNAPSHOT_TARGET');
    if (!Number.isFinite(now.getTime()) || !Number.isFinite(maxAgeHours) || maxAgeHours <= 0)
        throw Error('INVALID_CAPTURE_WINDOW');
    const c = snapshot.catalog;
    if (!c || typeof c !== 'object')
        throw Error('INVALID_CATALOG_SHAPE');
    const t = Date.parse(c.captured_at);
    if (!Number.isFinite(t) || t > now.getTime() + 300000 || now.getTime() - t > maxAgeHours * 3600000)
        throw Error('STALE_OR_INVALID_SNAPSHOT_TIME');
    for (const key of ['relations', 'functions', 'foreign_keys'])
        if (!Array.isArray(c[key]))
            throw Error('INVALID_CATALOG_SHAPE');
    if (!c.relations.length)
        throw Error('EMPTY_CATALOG');
    const seen = new Set();
    for (const rel of c.relations) {
        const key = rel.schema + '.' + rel.name;
        if (!identifier.test(rel.schema) || !identifier.test(rel.name) || seen.has(key) || !['r', 'p', 'v', 'm'].includes(rel.kind) || typeof rel.rls !== 'boolean' || typeof rel.force_rls !== 'boolean' || typeof rel.security_invoker !== 'boolean' || !Array.isArray(rel.columns) || !Array.isArray(rel.policies) || !Array.isArray(rel.grants))
            throw Error('INVALID_RELATION_METADATA');
        seen.add(key);
        for (const g of rel.grants)
            if (!g || typeof g.role !== 'string' || typeof g.privilege !== 'string')
                throw Error('INVALID_GRANT_METADATA');
        for (const p of rel.policies)
            if (!p || typeof p.name !== 'string' || typeof p.command !== 'string' || !Array.isArray(p.roles) || p.roles.some(r => typeof r !== 'string') || typeof p.permissive !== 'string')
                throw Error('INVALID_POLICY_METADATA');
        const names = new Set();
        for (const col of rel.columns) {
            if (!identifier.test(col.name) || names.has(col.name) || typeof col.type !== 'string' || typeof col.nullable !== 'boolean')
                throw Error('INVALID_COLUMN_METADATA');
            names.add(col.name);
        }
    }
    const funcs = new Set();
    for (const f of c.functions) {
        const key = f.schema + '.' + f.name + '(' + f.identity_arguments + ')';
        if (!identifier.test(f.schema) || !identifier.test(f.name) || typeof f.identity_arguments !== 'string' || funcs.has(key) || !Array.isArray(f.parameters) || !Number.isInteger(f.required_count) || f.required_count < 0 || f.required_count > f.parameters.length || typeof f.security_definer !== 'boolean')
            throw Error('INVALID_RPC_METADATA');
        funcs.add(key);
        for (const p of f.parameters)
            if (typeof p.name !== 'string' || p.name && !identifier.test(p.name) || typeof p.type !== 'string')
                throw Error('INVALID_RPC_PARAMETER');
    }
    return c;
}
export function reconcileDataContract(contract, snapshot, options = {}) {
    const c = validateCatalogSnapshot(snapshot, options), relations = new Map(c.relations.map(r => [r.schema + '.' + r.name, r]));
    const missingRelations = [], missingColumns = [], rpcIssues = [], securityWarnings = [];
    for (const t of contract.relations) {
        const name = t.schema + '.' + t.name, actual = relations.get(name);
        if (!actual) {
            missingRelations.push(name);
            continue;
        }
        const fields = new Set(actual.columns.map(x => x.name));
        for (const col of t.columns)
            if (!fields.has(col))
                missingColumns.push({ relation: name, column: col });
        const exposed = actual.grants.some(g => ['anon', 'authenticated'].includes(g.role));
        if (exposed && ['r', 'p'].includes(actual.kind) && !actual.rls)
            securityWarnings.push({ resource: name, issue: 'EXPOSED_TABLE_WITHOUT_RLS' });
        if (exposed && ['v', 'm'].includes(actual.kind) && !actual.security_invoker)
            securityWarnings.push({ resource: name, issue: 'EXPOSED_VIEW_REQUIRES_REVIEW' });
    }
    for (const call of contract.rpcs) {
        const candidates = c.functions.filter(f => f.schema === call.schema && f.name === call.name);
        if (!candidates.length) {
            rpcIssues.push({ ...call, issue: 'MISSING_RPC' });
            continue;
        }
        if (!call.arguments_complete) {
            rpcIssues.push({ ...call, issue: 'RPC_ARGUMENTS_UNRESOLVED' });
            continue;
        }
        const matches = candidates.filter(f => call.parameters.every(p => f.parameters.some(a => a.name === p)) && f.parameters.slice(0, f.required_count).every(p => call.parameters.includes(p.name)));
        if (matches.length !== 1)
            rpcIssues.push({ ...call, issue: matches.length ? 'AMBIGUOUS_RPC_OVERLOAD' : 'RPC_ARGUMENT_MISMATCH', candidates: candidates.map(f => ({ parameters: f.parameters.map(p => p.name), required_count: f.required_count })) });
    }
    const blockers = missingRelations.length + missingColumns.length + rpcIssues.length + securityWarnings.length + contract.unresolved.length;
    return { report_kind: 'READONLY_STRUCTURAL_RECONCILIATION', typescript_version: ts.version, project_ref: snapshot.project_ref, captured_at: c.captured_at, source_fingerprint: contract.source_fingerprint,
        summary: { source_files: contract.files, referenced_relations: contract.relations.length, rpc_calls: contract.rpcs.length, observed_relations: c.relations.length, observed_functions: c.functions.length, missing_relations: missingRelations.length, missing_columns: missingColumns.length, rpc_issues: rpcIssues.length, security_warnings: securityWarnings.length, unresolved_references: contract.unresolved.length },
        missing_relations: missingRelations, missing_columns: missingColumns, rpc_issues: rpcIssues, security_warnings: securityWarnings, unresolved: contract.unresolved, storage_references: contract.storage_references,
        structurally_compatible: blockers === 0, e2e_certified: false, production_approved: false,
        limitations: ['Static references include disabled code; not an activation-aware release gate.', 'Only explicit scalar select/filter columns are compared; write payloads and wildcard results have no shape guarantee.', 'RLS/grants presence does not prove row isolation or effective permissions.', 'Storage references are inventoried, not permission-tested.', 'Syntax-based extraction does not resolve client provenance, aliases, cross-file dataflow or arbitrary wrappers.', 'Metadata files are operator evidence, not cryptographically authenticated snapshots.'] };
}
export function runDataContractCli(args, { root = process.cwd(), out = s => process.stdout.write(s), now = new Date() } = {}) {
    if (args.length !== 4 || args[0] !== '--snapshot' || args[2] !== '--source-sha' || !/^[a-f0-9]{40}$/.test(args[3]))
        throw Error('USAGE: --snapshot <QA-json> --source-sha <40-hex>');
    const snapshot = JSON.parse(readFileSync(resolve(root, args[1]), 'utf8'));
    const contract = extractApplicationContract(readApplicationSources(root));
    const report = reconcileDataContract(contract, snapshot, { now });
    report.source_sha = args[3];
    report.declared_sql = inventoryFromSources(readLocalSources(root));
    out(JSON.stringify({ contract, report }, null, 2) + '\n');
    return report.structurally_compatible ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    try {
        process.exitCode = runDataContractCli(process.argv.slice(2));
    }
    catch (error) {
        console.error(error.message);
        process.exitCode = 2;
    }
}
