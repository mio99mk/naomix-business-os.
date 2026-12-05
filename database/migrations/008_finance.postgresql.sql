BEGIN;
ALTER TABLE invoices ADD COLUMN due_date date, ADD COLUMN customer text;
ALTER TABLE payments ADD COLUMN ledger_id uuid,
  ADD FOREIGN KEY (workspace_id, ledger_id) REFERENCES ledger_entries(workspace_id,id),
  ADD UNIQUE (workspace_id, ledger_id);
CREATE TABLE reserve_targets (
  workspace_id uuid REFERENCES workspaces, currency char(3) NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount >= 0),
  PRIMARY KEY(workspace_id,currency)
);
CREATE INDEX allocations_payment_idx ON allocations(workspace_id,payment_id);
-- Once used for reconciliation, the ledger receipt is the source of the payment's value.
CREATE FUNCTION protect_receipt_value() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.amount,NEW.currency,NEW.direction) IS DISTINCT FROM (OLD.amount,OLD.currency,OLD.direction)
    AND EXISTS (SELECT 1 FROM payments WHERE workspace_id=OLD.workspace_id AND ledger_id=OLD.id)
  THEN RAISE EXCEPTION 'Payment is linked to this receipt' USING ERRCODE='23503'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER linked_receipt_guard BEFORE UPDATE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION protect_receipt_value();
COMMIT;
