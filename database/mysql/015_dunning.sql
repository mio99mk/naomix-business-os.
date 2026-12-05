-- Payment reminders per invoice (module 06): level 1 Zahlungserinnerung, 2 Mahnung, 3 letzte Mahnung, each with a new due date.
CREATE TABLE billing_reminders(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  doc_id CHAR(36) NOT NULL,
  level TINYINT NOT NULL CHECK(level BETWEEN 1 AND 3),
  date DATE NOT NULL,
  new_due DATE NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY billing_reminder_level(workspace_id, doc_id, level),
  FOREIGN KEY(workspace_id, doc_id) REFERENCES billing_docs(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
