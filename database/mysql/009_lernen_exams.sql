-- Goethe-style exams for the Lernen courses, lesson results and the study log (also filled from naomix.eu Lernen).
CREATE TABLE exams(
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  course VARCHAR(20) NOT NULL,
  upto VARCHAR(20) NOT NULL DEFAULT '',
  parts TEXT NOT NULL,
  started_at DATETIME(3) NOT NULL,
  deadline DATETIME(3) NOT NULL,
  submitted_at DATETIME(3) NULL,
  score INT NULL,
  total INT NULL,
  percent INT NULL,
  passed TINYINT NULL,
  late TINYINT NULL,
  result TEXT NULL,
  KEY exams_user(user_id, started_at),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lesson_results(
  user_id CHAR(36) NOT NULL,
  course VARCHAR(20) NOT NULL,
  lesson VARCHAR(20) NOT NULL,
  best INT NOT NULL DEFAULT 0,
  passed TINYINT NOT NULL DEFAULT 0,
  tests INT NOT NULL DEFAULT 0,
  last_at DATETIME(3) NULL,
  PRIMARY KEY(user_id, course, lesson),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE study_log(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  source VARCHAR(12) NOT NULL,
  course VARCHAR(20) NOT NULL DEFAULT '',
  lesson VARCHAR(20) NOT NULL DEFAULT '',
  mode VARCHAR(20) NOT NULL DEFAULT '',
  score INT NOT NULL DEFAULT 0,
  total INT NOT NULL DEFAULT 0,
  secs INT NOT NULL DEFAULT 0,
  at DATETIME(3) NOT NULL,
  KEY study_log_user(user_id, at),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
