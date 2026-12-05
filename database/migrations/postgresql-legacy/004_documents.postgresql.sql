BEGIN;
CREATE TABLE private_documents (
  workspace_id uuid NOT NULL REFERENCES workspaces,
  id uuid NOT NULL,
  filename text NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 160),
  contents bytea NOT NULL CHECK (octet_length(contents) BETWEEN 1 AND 2097152),
  byte_count integer GENERATED ALWAYS AS (octet_length(contents)) STORED,
  uploaded_by uuid NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);
CREATE INDEX private_documents_created ON private_documents(workspace_id, created_at DESC);
COMMIT;
