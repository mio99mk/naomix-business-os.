-- Finance tools (module 06): budgets, debts, reserves, contracts, break-even, scenarios; ECB reference rates.
CREATE TABLE finance_items(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  kind VARCHAR(12) NOT NULL CHECK(kind IN ('budget','debt','reserve','contract','breakeven','scenario')),
  title VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 200),
  data TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id, id),
  KEY finance_kind(workspace_id, kind),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE fx_rates(
  date DATE NOT NULL,
  currency CHAR(3) NOT NULL,
  rate DECIMAL(18,6) NOT NULL,
  fetched_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(date, currency)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
