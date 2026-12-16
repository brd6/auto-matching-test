import { db } from "./db";

export type CandidateRow = {
  transaction_id: string;
  invoice_id: string;
  label: string | null;
  reference: string | null;
  supplier_name: string | null;
  invoice_number: string | null;
};

const candidateConditions = `
  c.siren = $1
  AND t.amount < 0
  AND t.matched_invoice_id IS NULL
  AND t.status = 'Booked'
  AND t.deleted_at IS NULL
  AND i.invoice_status = 'ToPay'
  AND i.deleted_at IS NULL
  AND i.tax_free_total + i.vat_amount = -t.amount
  AND i.due_date BETWEEN t.date - 3 AND t.date + 30
  AND NOT EXISTS (
    SELECT 1
    FROM transaction linked
    WHERE linked.matched_invoice_id = i.id
  )`;

async function getMatchingCandidates(
  companySiren: string,
): Promise<CandidateRow[]> {
  const { rows } = await db.query<CandidateRow>(
    `SELECT
       t.id AS transaction_id,
       i.id AS invoice_id,
       t.label,
       t.reference,
       i.supplier_name,
       i.invoice_number
     FROM company c
     INNER JOIN account a ON a.company_id = c.id
     INNER JOIN transaction t ON t.account_id = a.id
     INNER JOIN buying_invoice i ON i.company_id = c.id
     WHERE ${candidateConditions}`,
    [companySiren],
  );
  return rows;
}

export function normalizeLabel(value: string): string {
  return value.trim().toLowerCase();
}

function identifiesInvoice(candidate: CandidateRow): boolean {
  const invoiceNumber = candidate.invoice_number?.trim();
  const supplier = normalizeLabel(candidate.supplier_name ?? "");
  if (!invoiceNumber || !supplier || !candidate.label) {
    return false;
  }

  const words = candidate.label.split(/\s+/);
  const numberInReference = candidate.reference?.trim() === invoiceNumber;
  if (!numberInReference && !words.includes(invoiceNumber)) {
    return false;
  }

  const supplierWords = supplier.split(/\s+/);
  return words.some((_, start) =>
    supplierWords.every((word, offset) => {
      const labelWord = words[start + offset];
      return labelWord !== invoiceNumber && labelWord?.toLowerCase() === word;
    }),
  );
}

function addLink(
  links: Map<string, Set<string>>,
  id: string,
  linkedId: string,
): void {
  const ids = links.get(id) ?? new Set<string>();
  ids.add(linkedId);
  links.set(id, ids);
}

export function findMatches(candidates: CandidateRow[]): CandidateRow[] {
  const invoicesByTransaction = new Map<string, Set<string>>();
  const transactionsByInvoice = new Map<string, Set<string>>();
  const identified: CandidateRow[] = [];

  for (const candidate of candidates) {
    if (!identifiesInvoice(candidate)) {
      continue;
    }

    const { transaction_id, invoice_id } = candidate;
    if (invoicesByTransaction.get(transaction_id)?.has(invoice_id)) {
      continue;
    }

    addLink(invoicesByTransaction, transaction_id, invoice_id);
    addLink(transactionsByInvoice, invoice_id, transaction_id);
    identified.push(candidate);
  }

  return identified.filter(
    ({ transaction_id, invoice_id }) =>
      invoicesByTransaction.get(transaction_id)?.size === 1 &&
      transactionsByInvoice.get(invoice_id)?.size === 1,
  );
}

export function dayDiff(a: Date | string, b: Date | string): number {
  return Math.floor((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
}

async function saveMatches(
  companySiren: string,
  matches: CandidateRow[],
): Promise<number> {
  let matched = 0;

  for (const match of matches) {
    const { rowCount } = await db.query(
      `UPDATE transaction AS t
       SET matched_invoice_id = i.id
       FROM buying_invoice i
       INNER JOIN company c ON c.id = i.company_id
       INNER JOIN account a ON a.company_id = c.id
       WHERE t.id = $2
         AND i.id = $3
         AND t.account_id = a.id
         AND t.label = $4
         AND t.reference IS NOT DISTINCT FROM $5
         AND i.supplier_name = $6
         AND i.invoice_number = $7
         AND ${candidateConditions}`,
      [
        companySiren,
        match.transaction_id,
        match.invoice_id,
        match.label,
        match.reference,
        match.supplier_name,
        match.invoice_number,
      ],
    );

    matched += rowCount ?? 0;
  }

  return matched;
}

export async function runAutoMatching(companySiren: string): Promise<void> {
  const candidates = await getMatchingCandidates(companySiren);
  const matches = findMatches(candidates);
  const matched = await saveMatches(companySiren, matches);
  console.log(`Matched ${matched} transactions`);
}
