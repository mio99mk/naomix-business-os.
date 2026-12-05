-- Strategy tools (module 01): SWOT, decision matrix, opportunities, risk register, 30/60/90/365 plans.
CREATE TABLE strategy_items(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  kind VARCHAR(12) NOT NULL CHECK(kind IN ('swot','decision','opportunity','risk','plan')),
  title VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 200),
  data TEXT NOT NULL,
  review_date DATE NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id, id),
  KEY strategy_kind(workspace_id, kind),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
