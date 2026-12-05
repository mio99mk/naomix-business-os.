-- Personal training: German drill, memorised texts, habits and books. Scoped to the signed-in person.
CREATE TABLE train_settings(
  user_id CHAR(36) NOT NULL PRIMARY KEY,
  drill_target INT NOT NULL DEFAULT 10 CHECK(drill_target BETWEEN 1 AND 50),
  seeded TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vocab_custom(
  user_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  de VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(de) BETWEEN 1 AND 200),
  mk VARCHAR(300) NOT NULL CHECK(CHAR_LENGTH(mk) BETWEEN 1 AND 300),
  type VARCHAR(10) NOT NULL DEFAULT 'phrase',
  explanation_de VARCHAR(1000) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vocab_progress(
  user_id CHAR(36) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  reps INT NOT NULL DEFAULT 0 CHECK(reps >= 0),
  mistakes INT NOT NULL DEFAULT 0 CHECK(mistakes >= 0),
  stage INT NOT NULL DEFAULT 0 CHECK(stage >= 0),
  mastered_at DATETIME(3) NULL,
  due_at DATETIME(3) NULL,
  last_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,item_id),
  KEY vocab_due(user_id,due_at),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE memory_texts(
  user_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  position INT NOT NULL,
  title VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 200),
  body TEXT NOT NULL CHECK(CHAR_LENGTH(body) BETWEEN 1 AND 5000),
  author VARCHAR(200) NULL,
  stage INT NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 3),
  perfect_days INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,id),
  KEY memory_order(user_id,position),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE recall_attempts(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  text_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  accuracy DECIMAL(5,1) NOT NULL CHECK(accuracy BETWEEN 0 AND 100),
  perfect TINYINT(1) NOT NULL,
  missed TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY recall_day(user_id,date),
  KEY recall_text(user_id,text_id,id),
  FOREIGN KEY(user_id,text_id) REFERENCES memory_texts(user_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE habits(
  user_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL CHECK(CHAR_LENGTH(name) BETWEEN 1 AND 120),
  identity VARCHAR(200) NULL,
  kind VARCHAR(10) NOT NULL DEFAULT 'build' CHECK(kind IN ('build','quit')),
  slot VARCHAR(10) NOT NULL DEFAULT 'day' CHECK(slot IN ('morning','day','evening')),
  icon VARCHAR(8) NULL,
  position INT NOT NULL DEFAULT 0,
  archived TINYINT(1) NOT NULL DEFAULT 0,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE habit_logs(
  user_id CHAR(36) NOT NULL,
  habit_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  status VARCHAR(5) NOT NULL CHECK(status IN ('done','skip')),
  PRIMARY KEY(user_id,habit_id,date),
  FOREIGN KEY(user_id,habit_id) REFERENCES habits(user_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE books(
  user_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  title VARCHAR(300) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 300),
  author VARCHAR(200) NULL,
  pages INT NOT NULL CHECK(pages BETWEEN 1 AND 20000),
  current_page INT NOT NULL DEFAULT 0 CHECK(current_page >= 0),
  start_date DATE NULL,
  target_date DATE NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'reading' CHECK(status IN ('reading','paused','done')),
  file_name VARCHAR(200) NULL,
  file_size BIGINT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reading_sessions(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  book_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  start_page INT NOT NULL,
  end_page INT NOT NULL,
  minutes INT NOT NULL DEFAULT 0 CHECK(minutes BETWEEN 0 AND 1440),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY sessions_book(user_id,book_id,date),
  CHECK(end_page >= start_page),
  FOREIGN KEY(user_id,book_id) REFERENCES books(user_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE highlights(
  user_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  book_id CHAR(36) NOT NULL,
  page INT NULL,
  text TEXT NOT NULL CHECK(CHAR_LENGTH(text) BETWEEN 1 AND 3000),
  note VARCHAR(1000) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,id),
  FOREIGN KEY(user_id,book_id) REFERENCES books(user_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
