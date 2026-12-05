BEGIN;
ALTER TABLE private_documents
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  ADD COLUMN expires_on date,
  ADD COLUMN record_id uuid,
  ADD FOREIGN KEY (workspace_id,record_id) REFERENCES records(workspace_id,id);
CREATE TABLE private_document_history (
  workspace_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version integer NOT NULL CHECK(version > 0),
  filename text NOT NULL,
  contents bytea NOT NULL CHECK(octet_length(contents) BETWEEN 1 AND 2097152),
  created_at timestamptz NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES users,
  PRIMARY KEY(workspace_id,document_id,version),
  FOREIGN KEY(workspace_id,document_id) REFERENCES private_documents(workspace_id,id) ON DELETE CASCADE
);
COMMIT;
