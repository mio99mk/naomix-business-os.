-- NAOMIX Journey on naomix.pro: the same data model as fokus.sqlite on naomix.eu
-- (generic items with a type and JSON data, habit log, mood, daily stats, settings).
CREATE TABLE j_items(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  type VARCHAR(16) NOT NULL,
  data LONGTEXT NOT NULL,
  created BIGINT NOT NULL,
  updated BIGINT NOT NULL,
  KEY j_items_user(user_id,type),
  KEY j_items_upd(user_id,updated),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE j_item_log(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  item_id BIGINT NOT NULL,
  type VARCHAR(16) NOT NULL,
  op VARCHAR(8) NOT NULL,
  data LONGTEXT NOT NULL,
  at BIGINT NOT NULL,
  KEY j_log_user(user_id,at),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE j_stats(
  user_id CHAR(36) NOT NULL,
  date CHAR(10) NOT NULL,
  data TEXT NOT NULL,
  updated BIGINT NOT NULL,
  PRIMARY KEY(user_id,date),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE j_hlog(
  user_id CHAR(36) NOT NULL,
  hid VARCHAR(24) NOT NULL,
  d CHAR(10) NOT NULL,
  s VARCHAR(1) NOT NULL,
  note VARCHAR(300) NOT NULL DEFAULT '',
  at VARCHAR(5) NOT NULL DEFAULT '',
  cnt INT NOT NULL DEFAULT 0,
  upd BIGINT NOT NULL,
  PRIMARY KEY(user_id,hid,d),
  KEY j_hlog_upd(user_id,upd),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE j_mood(
  user_id CHAR(36) NOT NULL,
  d CHAR(10) NOT NULL,
  am INT NULL, pm INT NULL, st INT NULL, en INT NULL,
  upd BIGINT NOT NULL,
  PRIMARY KEY(user_id,d),
  KEY j_mood_upd(user_id,upd),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Server-side settings (API keys for AI/ClickUp, calendar address). Never sent to the browser.
CREATE TABLE j_kv(
  user_id CHAR(36) NOT NULL,
  k VARCHAR(40) NOT NULL,
  v MEDIUMTEXT NULL,
  PRIMARY KEY(user_id,k),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
