-- Partner network: independent companies/teams, evidence with validity, and assignment to PV orders.
CREATE TABLE partners(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(name) BETWEEN 1 AND 200),
  legal_form VARCHAR(10) NOT NULL DEFAULT 'szco' CHECK(legal_form IN ('szco','sro','gmbh','ug','einzel','other')),
  country CHAR(2) NOT NULL DEFAULT 'SK',
  contact VARCHAR(200) NULL,
  phone VARCHAR(60) NULL,
  email VARCHAR(200) NULL,
  languages VARCHAR(60) NOT NULL DEFAULT '',
  regions VARCHAR(300) NULL,
  team_size INT NOT NULL DEFAULT 1 CHECK(team_size BETWEEN 1 AND 100),
  has_vehicle TINYINT(1) NOT NULL DEFAULT 0,
  has_tools TINYINT(1) NOT NULL DEFAULT 0,
  has_scaffold TINYINT(1) NOT NULL DEFAULT 0,
  kwp_rate DECIMAL(10,2) NULL CHECK(kwp_rate IS NULL OR kwp_rate >= 0),
  day_rate DECIMAL(10,2) NULL CHECK(day_rate IS NULL OR day_rate >= 0),
  rating INT NULL CHECK(rating IS NULL OR rating BETWEEN 1 AND 5),
  status VARCHAR(10) NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE partner_evidence(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  partner_id CHAR(36) NOT NULL,
  type VARCHAR(20) NOT NULL,
  valid_until DATE NULL,
  verified TINYINT(1) NOT NULL DEFAULT 0,
  document_id CHAR(36) NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,id),
  KEY evidence_partner(workspace_id,partner_id,type),
  FOREIGN KEY(workspace_id,partner_id) REFERENCES partners(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE pv_orders ADD COLUMN partner_id CHAR(36) NULL, ADD COLUMN needs_ac TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN needs_language VARCHAR(2) NULL;
