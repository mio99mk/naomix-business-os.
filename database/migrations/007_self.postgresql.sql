BEGIN;
CREATE TABLE habit_daily (
  workspace_id uuid NOT NULL, habit_id uuid NOT NULL, day date NOT NULL,
  outcome text NOT NULL CHECK(outcome IN ('done','missed')),
  PRIMARY KEY(workspace_id,habit_id,day),
  FOREIGN KEY(workspace_id,habit_id) REFERENCES records(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE skill_ratings (
  workspace_id uuid NOT NULL REFERENCES workspaces, skill text NOT NULL,
  rating smallint NOT NULL CHECK(rating BETWEEN 1 AND 5),
  rated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,skill)
);
COMMIT;
