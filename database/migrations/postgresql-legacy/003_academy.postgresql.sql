BEGIN;
CREATE TABLE academy_preferences (
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 threshold integer NOT NULL CHECK (threshold BETWEEN 1 AND 100)
);
CREATE TABLE academy_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 lesson_id text NOT NULL, revision integer NOT NULL, answers smallint[] NOT NULL CHECK (cardinality(answers)=3 AND answers <@ ARRAY[0,1,2]::smallint[]),
 score integer NOT NULL CHECK (score BETWEEN 0 AND 100), threshold integer NOT NULL CHECK (threshold BETWEEN 1 AND 100),
 streak integer NOT NULL CHECK (streak >= 0), due_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_attempt_history ON academy_attempts(user_id, lesson_id, revision, id DESC);
CREATE TABLE academy_practice (
 user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 lesson_id text NOT NULL, revision integer NOT NULL, note text NOT NULL CHECK (length(note) BETWEEN 1 AND 4000),
 confidence integer CHECK (confidence BETWEEN 1 AND 5), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,lesson_id,revision)
);
COMMIT;
