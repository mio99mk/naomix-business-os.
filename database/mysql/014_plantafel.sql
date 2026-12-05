-- Plantafel (module 05): crews and who works on which PV order on which day.
-- order_id is checked by the server (PV orders are cancelled, never deleted).
CREATE TABLE crews(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL CHECK(CHAR_LENGTH(name) BETWEEN 1 AND 120),
  color CHAR(7) NOT NULL DEFAULT '#c6ff3a',
  partner_id CHAR(36) NULL,
  active TINYINT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id, id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE crew_days(
  workspace_id CHAR(36) NOT NULL,
  crew_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  order_id CHAR(36) NULL,
  note VARCHAR(200) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id, crew_id, date),
  KEY crew_days_order(workspace_id, order_id),
  FOREIGN KEY(workspace_id, crew_id) REFERENCES crews(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
