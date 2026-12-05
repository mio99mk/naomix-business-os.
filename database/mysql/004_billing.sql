-- Quotes (Angebote) and invoices (Rechnungen) with lines, payments and issuer settings.
CREATE TABLE billing_settings(
  workspace_id CHAR(36) NOT NULL PRIMARY KEY,
  company VARCHAR(200) NOT NULL DEFAULT 'NAOMIX s.r.o.',
  address VARCHAR(400) NULL,
  ico VARCHAR(40) NULL,
  dic VARCHAR(40) NULL,
  vat_id VARCHAR(40) NULL,
  iban VARCHAR(40) NULL,
  bic VARCHAR(20) NULL,
  email VARCHAR(200) NULL,
  phone VARCHAR(60) NULL,
  payment_days INT NOT NULL DEFAULT 14 CHECK(payment_days BETWEEN 0 AND 120),
  tax_reserve_pct INT NOT NULL DEFAULT 25 CHECK(tax_reserve_pct BETWEEN 0 AND 60),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE billing_docs(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  kind VARCHAR(8) NOT NULL CHECK(kind IN ('quote','invoice')),
  number VARCHAR(40) NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','accepted','rejected','paid','cancelled')),
  order_id CHAR(36) NULL,
  source_id CHAR(36) NULL,
  client VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(client) BETWEEN 1 AND 200),
  client_address VARCHAR(400) NULL,
  client_vat_id VARCHAR(40) NULL,
  project VARCHAR(300) NULL,
  issue_date DATE NOT NULL,
  service_date VARCHAR(60) NULL,
  due_date DATE NULL,
  vat_mode VARCHAR(10) NOT NULL DEFAULT 'rc13b' CHECK(vat_mode IN ('rc13b','de19','zero12','none')),
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,id),
  UNIQUE KEY billing_number(workspace_id,number),
  KEY billing_kind(workspace_id,kind,status),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE billing_lines(
  workspace_id CHAR(36) NOT NULL,
  doc_id CHAR(36) NOT NULL,
  position INT NOT NULL,
  description VARCHAR(500) NOT NULL CHECK(CHAR_LENGTH(description) BETWEEN 1 AND 500),
  quantity DECIMAL(12,3) NOT NULL CHECK(quantity > 0),
  unit VARCHAR(20) NOT NULL DEFAULT 'Stk',
  unit_price DECIMAL(12,2) NOT NULL CHECK(unit_price >= 0),
  PRIMARY KEY(workspace_id,doc_id,position),
  FOREIGN KEY(workspace_id,doc_id) REFERENCES billing_docs(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE billing_payments(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  doc_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK(amount > 0),
  ledger_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY billing_payment_doc(workspace_id,doc_id),
  FOREIGN KEY(workspace_id,doc_id) REFERENCES billing_docs(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
