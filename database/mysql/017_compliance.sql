CREATE TABLE compliance_status(
  workspace_id CHAR(36) NOT NULL,
  item_id VARCHAR(12) NOT NULL,
  state VARCHAR(10) NOT NULL DEFAULT 'open',
  note TEXT NULL,
  valid_until DATE NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,item_id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
