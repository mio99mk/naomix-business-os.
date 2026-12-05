-- Progress per exercise of the Lernen courses (an item counts as learned after two correct answers in a row).
CREATE TABLE lesson_progress(
  user_id CHAR(36) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  course VARCHAR(20) NOT NULL,
  lesson VARCHAR(20) NOT NULL,
  right_count INT NOT NULL DEFAULT 0,
  wrong_count INT NOT NULL DEFAULT 0,
  streak INT NOT NULL DEFAULT 0,
  learned_at DATETIME(3) NULL,
  last_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(user_id,item_id),
  KEY lesson_progress_lesson(user_id,course,lesson),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
