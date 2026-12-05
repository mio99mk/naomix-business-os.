-- NAOMIX PRO schema for MySQL 8 / MariaDB 10.6+ (Hostinger web hosting).
-- Consolidates the six legacy PostgreSQL migrations. All timestamps are UTC.
CREATE TABLE users(
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(320) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE workspaces(
  id CHAR(36) NOT NULL PRIMARY KEY,
  kind VARCHAR(16) NOT NULL CHECK(kind IN ('personal','company')),
  name VARCHAR(200) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE memberships(
  user_id CHAR(36) NOT NULL,
  workspace_id CHAR(36) NOT NULL,
  role VARCHAR(16) NOT NULL CHECK(role IN ('owner','member')),
  PRIMARY KEY(user_id,workspace_id),
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sessions(
  id_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  KEY sessions_expiry(expires_at),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE records(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  kind VARCHAR(20) NOT NULL CHECK(kind IN ('task','company','contact','lead','partner','project','goal','habit','campaign','lesson','document','compliance')),
  title VARCHAR(500) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 500),
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  version INT NOT NULL DEFAULT 1,
  start_date DATE NULL,
  end_date DATE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,id),
  KEY records_kind_idx(workspace_id,kind,status),
  CONSTRAINT records_planned_date_range CHECK((start_date IS NULL AND end_date IS NULL) OR (start_date IS NOT NULL AND end_date IS NOT NULL AND start_date <= end_date)),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE invoices(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  number VARCHAR(100) NOT NULL,
  currency CHAR(3) NOT NULL,
  amount DECIMAL(19,4) NOT NULL CHECK(amount>=0),
  PRIMARY KEY(workspace_id,id),
  UNIQUE KEY invoices_number(workspace_id,number),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  currency CHAR(3) NOT NULL,
  amount DECIMAL(19,4) NOT NULL CHECK(amount>0),
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE allocations(
  workspace_id CHAR(36) NOT NULL,
  invoice_id CHAR(36) NOT NULL,
  payment_id CHAR(36) NOT NULL,
  amount DECIMAL(19,4) NOT NULL CHECK(amount>0),
  PRIMARY KEY(workspace_id,invoice_id,payment_id),
  FOREIGN KEY(workspace_id,invoice_id) REFERENCES invoices(workspace_id,id),
  FOREIGN KEY(workspace_id,payment_id) REFERENCES payments(workspace_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id CHAR(36) NULL,
  user_id CHAR(36) NULL,
  record_id CHAR(36) NULL,
  action VARCHAR(100) NOT NULL,
  occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY audit_workspace(workspace_id,occurred_at),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id),
  FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE memory_entries(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  title VARCHAR(500) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 500),
  details TEXT NOT NULL CHECK(CHAR_LENGTH(details) <= 4000),
  source VARCHAR(500) NOT NULL CHECK(CHAR_LENGTH(source) BETWEEN 1 AND 500),
  category VARCHAR(100) NOT NULL CHECK(CHAR_LENGTH(category) BETWEEN 1 AND 100),
  kind VARCHAR(20) NOT NULL CHECK(kind IN ('fact','self_assessment','assumption','ai_recommendation')),
  status VARCHAR(10) NOT NULL CHECK(status IN ('active','archived')),
  date DATE NOT NULL,
  version INT NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  KEY memory_entries_date(workspace_id,date,id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ledger_entries(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  title VARCHAR(500) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 500),
  date DATE NOT NULL,
  direction VARCHAR(10) NOT NULL CHECK(direction IN ('income','expense')),
  currency CHAR(3) NOT NULL CHECK(currency REGEXP '^[A-Z]{3}$'),
  amount DECIMAL(18,2) NOT NULL CHECK(amount > 0),
  version INT NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  KEY ledger_entries_date(workspace_id,date,id),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE academy_preferences(
  user_id CHAR(36) NOT NULL PRIMARY KEY,
  threshold INT NOT NULL CHECK(threshold BETWEEN 1 AND 100),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE academy_attempts(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  lesson_id VARCHAR(100) NOT NULL,
  revision INT NOT NULL,
  answers VARCHAR(64) NOT NULL CHECK(answers REGEXP '^\\[[0-2],[0-2],[0-2]\\]$'),
  score INT NOT NULL CHECK(score BETWEEN 0 AND 100),
  threshold INT NOT NULL CHECK(threshold BETWEEN 1 AND 100),
  streak INT NOT NULL CHECK(streak >= 0),
  due_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY academy_attempt_history(user_id,lesson_id,revision,id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE academy_practice(
  user_id CHAR(36) NOT NULL,
  lesson_id VARCHAR(100) NOT NULL,
  revision INT NOT NULL,
  note TEXT NOT NULL CHECK(CHAR_LENGTH(note) BETWEEN 1 AND 4000),
  confidence INT NULL CHECK(confidence BETWEEN 1 AND 5),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,lesson_id,revision),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE private_documents(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  filename VARCHAR(160) NOT NULL CHECK(CHAR_LENGTH(filename) BETWEEN 1 AND 160),
  contents MEDIUMBLOB NOT NULL CHECK(LENGTH(contents) BETWEEN 1 AND 2097152),
  byte_count INT NOT NULL CHECK(byte_count BETWEEN 1 AND 2097152),
  uploaded_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  version INT NOT NULL DEFAULT 1 CHECK(version > 0),
  expires_on DATE NULL,
  record_id CHAR(36) NULL,
  PRIMARY KEY(workspace_id,id),
  KEY private_documents_created(workspace_id,created_at),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id),
  FOREIGN KEY(uploaded_by) REFERENCES users(id),
  FOREIGN KEY(workspace_id,record_id) REFERENCES records(workspace_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE private_document_history(
  workspace_id CHAR(36) NOT NULL,
  document_id CHAR(36) NOT NULL,
  version INT NOT NULL CHECK(version > 0),
  filename VARCHAR(160) NOT NULL,
  contents MEDIUMBLOB NOT NULL CHECK(LENGTH(contents) BETWEEN 1 AND 2097152),
  created_at DATETIME(3) NOT NULL,
  uploaded_by CHAR(36) NOT NULL,
  PRIMARY KEY(workspace_id,document_id,version),
  FOREIGN KEY(uploaded_by) REFERENCES users(id),
  FOREIGN KEY(workspace_id,document_id) REFERENCES private_documents(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
