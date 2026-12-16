alter table company
  add unique (siren);

alter table buying_invoice
  alter column tax_free_total type numeric(15, 2) using tax_free_total::double precision,
  alter column vat_amount type numeric(15, 2) using vat_amount::double precision,
  alter column due_date type date using due_date::date;

alter table transaction
  alter column amount type numeric(15, 2) using amount::double precision,
  add foreign key (matched_invoice_id) references buying_invoice (id);

create unique index transaction_matched_invoice_id_unique
  on transaction (matched_invoice_id)
  where matched_invoice_id is not null;
