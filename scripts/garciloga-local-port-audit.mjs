#!/usr/bin/env node
/**
 * Docker metadata inspection for a local-only Supabase QA stack.
 * No network, secrets, cloud API calls, database access or Docker modifications.
 * This is a REQUIRED safety gate before launching the local web application.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = 'codezero-workspace-sandbox';
const SAFE_HOSTS = new Set(['127.0.0.1', '::1']);
const SERVICE = /^supabase_[a-z0-9_-]+_codezero-workspace-sandbox$/;

export function auditBindings(containers) {
  const errors = new Set();
  let published = 0;
  if (!Array.isArray(containers) || containers.length === 0) errors.add('NO_LOCAL_STACK_CONTAINERS');
  for (const container of containers ?? []) {
    if (!container || !SERVICE.test(container.name ?? '') ||
        !container.ports || typeof container.ports !== 'object' ||
        Array.isArray(container.ports)) {
      errors.add('DOCKER_METADATA_INVALID'); continue;
    }
    for (const bindings of Object.values(container.ports)) {
      if (bindings === null) continue; // Docker reports internal-only ports as null.
      if (!Array.isArray(bindings) || bindings.length === 0) {
        errors.add('DOCKER_METADATA_INVALID'); continue;
      }
      for (const binding of bindings) {
        published++;
        if (!binding || !SAFE_HOSTS.has(binding.HostIp) ||
            typeof binding.HostPort !== 'string' ||
            !/^[0-9]{1,5}$/.test(binding.HostPort) ||
            +binding.HostPort < 1 || +binding.HostPort > 65535) {
          errors.add('DOCKER_PORT_NOT_LOOPBACK');
        }
      }
    }
  }
  // A project without published ports cannot be functionally tested.
  if (!published) errors.add('NO_LOCAL_PORTS_PUBLISHED');
  return {
    safe_local_bindings: errors.size === 0,
    inspected_containers: containers?.length ?? 0,
    published_bindings: published,
    error_codes: [...errors].sort(),
    e2e_certified: false,
    production_approved: false
  };
}

function docker(args) {
  return execFileSync('docker', args, {
    encoding: 'utf8', timeout: 12000, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1_000_000
  }).trim();
}

export function inspectDockerPorts() {
  const names = docker(['ps', '--format', '{{.Names}}'])
    .split(/\r?\n/).map(s => s.trim()).filter(name => name && SERVICE.test(name));
  if (!names.length) return auditBindings([]);
  const containers = names.map(name => {
    const raw = docker(['inspect', '--format', '{{json .NetworkSettings.Ports}}', name]);
    // Missing or malformed Docker metadata always fails closed.
    let ports = null;
    try { ports = JSON.parse(raw); } catch { /* audited as invalid */ }
    return { name, ports };
  });
  return auditBindings(containers);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || process.argv[2] !== '--run') {
    process.stdout.write(JSON.stringify({
      safe_local_bindings: false, error_codes: ['EXPLICIT_LOCAL_AUDIT_REQUIRED'],
      e2e_certified: false, production_approved: false
    }) + '\n');
    process.exitCode = 2;
  } else {
    try {
      const report = inspectDockerPorts();
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
      if (!report.safe_local_bindings) process.exitCode = 2;
    } catch {
      process.stdout.write(JSON.stringify({
        safe_local_bindings: false, error_codes: ['DOCKER_INSPECTION_FAILED'],
        e2e_certified: false, production_approved: false
      }) + '\n');
      process.exitCode = 2;
    }
  }
}
