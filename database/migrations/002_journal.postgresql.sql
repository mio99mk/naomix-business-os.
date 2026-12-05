BEGIN;
CREATE TABLE memory_entries (
  workspace_id uuid NOT NULL REFERENCES workspaces, id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 500),
  details text NOT NULL CHECK (length(details) <= 4000),
  source text NOT NULL CHECK (length(source) BETWEEN 1 AND 500),
  category text NOT NULL CHECK (length(category) BETWEEN 1 AND 100),
  kind text NOT NULL CHECK (kind IN ('fact','self_assessment','assumption','ai_recommendation')),
  status text NOT NULL CHECK (status IN ('active','archived')),
  date date NOT NULL, version integer NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id)
);
CREATE TABLE ledger_entries (
  workspace_id uuid NOT NULL REFERENCES workspaces, id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 500), date date NOT NULL,
  direction text NOT NULL CHECK (direction IN ('income','expense')),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount numeric(18,2) NOT NULL CHECK (amount > 0), version integer NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id)
);
CREATE INDEX memory_entries_date ON memory_entries(workspace_id,date DESC,id);
CREATE INDEX ledger_entries_date ON ledger_entries(workspace_id,date DESC,id);
ALTER TABLE audit_logs ADD COLUMN record_id uuid;
COMMIT;
