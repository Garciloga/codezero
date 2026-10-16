-- Garciloga Frente 7: ISOLATED DATABASE DDL, NOT APPLIED AUTOMATICALLY.
-- Apply only in approved QA to a non-exposed schema using a privileged DB connection.
-- Existing auth/HR/CRM/billing tables are not referenced or modified.
CREATE SCHEMA IF NOT EXISTS garciloga_integrations;
REVOKE ALL ON SCHEMA garciloga_integrations FROM PUBLIC;

CREATE TABLE IF NOT EXISTS garciloga_integrations.workflows (
  tenant_id text NOT NULL CHECK (length(tenant_id) BETWEEN 1 AND 128),
  id text NOT NULL CHECK (length(id) BETWEEN 1 AND 128),
  event_type text NOT NULL,
  enabled boolean NOT NULL,
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS gi_workflow_event ON garciloga_integrations.workflows (tenant_id, event_type) WHERE enabled;

CREATE TABLE IF NOT EXISTS garciloga_integrations.events (
  tenant_id text NOT NULL,
  id text NOT NULL,
  type text NOT NULL,
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  received_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS gi_events_recent ON garciloga_integrations.events (tenant_id, received_at);

CREATE TABLE IF NOT EXISTS garciloga_integrations.runs (
  tenant_id text NOT NULL,
  id text NOT NULL,
  workflow_id text NOT NULL,
  event_id text NOT NULL,
  event jsonb NOT NULL,
  action jsonb NOT NULL,
  max_attempts int NOT NULL CHECK (max_attempts BETWEEN 1 AND 10),
  attempts int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'dead')),
  next_at timestamptz NOT NULL,
  lease_until timestamptz,
  lease_id uuid,
  last_error text,
  history jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(history) = 'array'),
  created_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, workflow_id)
    REFERENCES garciloga_integrations.workflows(tenant_id, id),
  FOREIGN KEY (tenant_id, event_id)
    REFERENCES garciloga_integrations.events(tenant_id, id)
);
CREATE INDEX IF NOT EXISTS gi_runs_due ON garciloga_integrations.runs (tenant_id, next_at, id)
  WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS gi_runs_expired ON garciloga_integrations.runs (tenant_id, lease_until, id)
  WHERE status = 'running';
CREATE INDEX IF NOT EXISTS gi_runs_recent ON garciloga_integrations.runs (tenant_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS garciloga_integrations.connector_installations (
  tenant_id text NOT NULL CHECK (length(tenant_id) BETWEEN 1 AND 128),
  connector_id text NOT NULL CHECK (length(connector_id) BETWEEN 1 AND 81),
  secret_ref text,
  enabled boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'unverified'
    CHECK (status IN ('simulated','unverified','verified','verification_failed','disabled')),
  last_checked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, connector_id),
  CONSTRAINT gi_connector_secret_ref_format CHECK (
    secret_ref IS NULL OR
    (length(secret_ref) BETWEEN 1 AND 128 AND secret_ref ~ '^[a-zA-Z0-9_.-]+
ALTER TABLE garciloga_integrations.workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE garciloga_integrations.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE garciloga_integrations.runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE garciloga_integrations.connector_installations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA garciloga_integrations FROM PUBLIC;

-- Privileged server connection ONLY: provision grant/role outside this domain,
-- after security review. Never expose the schema in Supabase Data API.
-- Any tenant authorization MUST be verified in backend prior to DB calls.
)
  )
);
CREATE INDEX IF NOT EXISTS gi_connector_installations_status
  ON garciloga_integrations.connector_installations(tenant_id,enabled,status);

-- Defense-in-depth: deny all unprivileged API clients; no public policies exist.
ALTER TABLE garciloga_integrations.workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE garciloga_integrations.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE garciloga_integrations.runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA garciloga_integrations FROM PUBLIC;

-- Privileged server connection ONLY: provision grant/role outside this domain,
-- after security review. Never expose the schema in Supabase Data API.
-- Any tenant authorization MUST be verified in backend prior to DB calls.
