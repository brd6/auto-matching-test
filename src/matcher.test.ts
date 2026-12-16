import { describe, expect, it } from "vitest";
import {
  dayDiff,
  findMatches,
  normalizeLabel,
  type CandidateRow,
} from "./matcher";

describe("matcher", () => {
  it("normalizes labels", () => {
    expect(normalizeLabel(" SFR ")).toBe("sfr");
  });

  it("computes the difference in days", () => {
    expect(dayDiff("2026-01-31", "2026-01-01")).toBe(30);
  });
});

function candidate(overrides: Partial<CandidateRow> = {}): CandidateRow {
  return {
    transaction_id: "tx-1",
    invoice_id: "inv-1",
    label: "PRLV SEPA SFR",
    reference: "SFR-7781203",
    supplier_name: "SFR",
    invoice_number: "SFR-7781203",
    ...overrides,
  };
}

describe("findMatches", () => {
  it("matches when the supplier and the invoice number are both in the label", () => {
    const candidates = [
      candidate({
        label: "PRLV SEPA ORANGE SA F-2026-00016",
        reference: "",
        supplier_name: "Orange",
        invoice_number: "F-2026-00016",
      }),
    ];

    expect(findMatches(candidates)).toEqual([
      { transaction_id: "tx-1", invoice_id: "inv-1" },
    ]);
  });

  it("matches when the invoice number is only in the bank reference", () => {
    const candidates = [
      candidate({ label: "PRLV SEPA SFR", reference: "SFR-7781203" }),
    ];

    expect(findMatches(candidates)).toEqual([
      { transaction_id: "tx-1", invoice_id: "inv-1" },
    ]);
  });

  it("does not match when the supplier name is only part of a longer word", () => {
    const candidates = [candidate({ label: "VIR TRANSFERT SFRI SARL" })];

    expect(findMatches(candidates)).toEqual([]);
  });

  it("does not match when the supplier name is only part of the invoice number", () => {
    const candidates = [candidate({ label: "PRLV SEPA SFR-7781203" })];

    expect(findMatches(candidates)).toEqual([]);
  });

  it("does not match when both the invoice number and bank reference are empty", () => {
    const candidates = [candidate({ invoice_number: "", reference: "" })];

    expect(findMatches(candidates)).toEqual([]);
  });

  it("does not match a transaction that several invoices could explain", () => {
    const candidates = [
      candidate({ transaction_id: "tx-1", invoice_id: "inv-1" }),
      candidate({ transaction_id: "tx-1", invoice_id: "inv-2" }),
    ];

    expect(findMatches(candidates)).toEqual([]);
  });

  it("does not match an invoice that several transactions could pay", () => {
    const candidates = [
      candidate({ transaction_id: "tx-1", invoice_id: "inv-1" }),
      candidate({ transaction_id: "tx-2", invoice_id: "inv-1" }),
    ];

    expect(findMatches(candidates)).toEqual([]);
  });

  it("keeps only the independent match when ambiguities overlap", () => {
    const candidates = [
      candidate({ transaction_id: "tx-1", invoice_id: "inv-1" }),
      candidate({ transaction_id: "tx-1", invoice_id: "inv-2" }),
      candidate({ transaction_id: "tx-2", invoice_id: "inv-2" }),
      candidate({
        transaction_id: "tx-3",
        invoice_id: "inv-3",
        reference: "SFR-7781204",
        invoice_number: "SFR-7781204",
      }),
    ];

    expect(findMatches(candidates)).toEqual([
      { transaction_id: "tx-3", invoice_id: "inv-3" },
    ]);
  });
});
