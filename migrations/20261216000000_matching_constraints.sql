ALTER TABLE company
  ADD UNIQUE (siren);

ALTER TABLE buying_invoice
  ALTER COLUMN tax_free_total TYPE NUMERIC(15, 2) USING tax_free_total::DOUBLE PRECISION,
  ALTER COLUMN vat_amount TYPE NUMERIC(15, 2) USING vat_amount::DOUBLE PRECISION,
  ALTER COLUMN due_date TYPE DATE USING due_date::DATE;

ALTER TABLE transaction
  ALTER COLUMN amount TYPE NUMERIC(15, 2) USING amount::DOUBLE PRECISION,
  ADD FOREIGN KEY (matched_invoice_id) REFERENCES buying_invoice (id);

CREATE UNIQUE INDEX transaction_matched_invoice_id_unique
  ON transaction (matched_invoice_id)
  WHERE matched_invoice_id IS NOT NULL;
