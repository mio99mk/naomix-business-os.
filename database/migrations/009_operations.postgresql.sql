BEGIN;
CREATE TABLE operational_reviews (
  workspace_id uuid NOT NULL REFERENCES workspaces, id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('decision','risk')),
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160), rationale text NOT NULL CHECK(length(rationale) BETWEEN 1 AND 2000),
  review_on date NOT NULL, closed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace_id,id)
);
CREATE TABLE partner_evidence (
  workspace_id uuid NOT NULL, partner_id uuid NOT NULL, criterion text NOT NULL CHECK(criterion IN ('qualification','insurance','capacity')),
  source text NOT NULL CHECK(length(source) BETWEEN 1 AND 500), valid_until date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL CHECK(version>0), PRIMARY KEY(workspace_id,partner_id,criterion),
  FOREIGN KEY(workspace_id,partner_id) REFERENCES records(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE project_sites (
  workspace_id uuid NOT NULL, project_id uuid NOT NULL, label text NOT NULL CHECK(length(label) BETWEEN 1 AND 160),
  latitude numeric(9,6) NOT NULL CHECK(latitude BETWEEN -90 AND 90), longitude numeric(9,6) NOT NULL CHECK(longitude BETWEEN -180 AND 180),
  version integer NOT NULL CHECK(version>0), PRIMARY KEY(workspace_id,project_id),
  FOREIGN KEY(workspace_id,project_id) REFERENCES records(workspace_id,id) ON DELETE CASCADE
);
COMMIT;
