-- CRM (module 03): communication history and follow-ups per lead, company, contact or any party.
CREATE TABLE crm_activities(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  record_id CHAR(36) NULL,
  party VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(party) BETWEEN 1 AND 200),
  channel VARCHAR(10) NOT NULL CHECK(channel IN ('call','email','meeting','message','visit','note')),
  date DATE NOT NULL,
  summary TEXT NOT NULL,
  follow_up DATE NULL,
  done TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id, id),
  KEY crm_party(workspace_id, party),
  KEY crm_follow(workspace_id, done, follow_up),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
