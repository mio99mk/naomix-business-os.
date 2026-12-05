BEGIN;
CREATE TABLE sales_deals (
  workspace_id uuid NOT NULL REFERENCES workspaces, id uuid NOT NULL,
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 240),
  customer_id uuid NOT NULL, campaign_id uuid,
  stage text NOT NULL DEFAULT 'qualified' CHECK(stage IN ('qualified','proposal','won','lost')),
  version integer NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id,customer_id) REFERENCES records(workspace_id,id),
  FOREIGN KEY(workspace_id,campaign_id) REFERENCES records(workspace_id,id)
);
CREATE TABLE sales_quotes (
  workspace_id uuid NOT NULL, id uuid NOT NULL, deal_id uuid NOT NULL,
  reference text NOT NULL CHECK(length(reference) BETWEEN 1 AND 80),
  amount numeric(16,2) NOT NULL CHECK(amount>0), currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
  scope text NOT NULL CHECK(length(scope) BETWEEN 1 AND 2000), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,reference),
  FOREIGN KEY(workspace_id,deal_id) REFERENCES sales_deals(workspace_id,id)
);
CREATE TABLE sales_activities (
  workspace_id uuid NOT NULL, id uuid NOT NULL, deal_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('call','email','meeting','followup')),
  day date NOT NULL, note text NOT NULL CHECK(length(note) BETWEEN 1 AND 2000),
  completed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,id), FOREIGN KEY(workspace_id,deal_id) REFERENCES sales_deals(workspace_id,id)
);
CREATE INDEX sales_activity_due ON sales_activities(workspace_id,day) WHERE kind='followup' AND completed_at IS NULL;
COMMIT;
