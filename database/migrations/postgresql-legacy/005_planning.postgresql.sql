BEGIN;

ALTER TABLE records
  ADD COLUMN start_date date,
  ADD COLUMN end_date date,
  ADD CONSTRAINT records_planned_date_range CHECK (
    (start_date IS NULL AND end_date IS NULL)
    OR (start_date IS NOT NULL AND end_date IS NOT NULL AND start_date <= end_date)
  );

COMMIT;
