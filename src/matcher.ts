import { db } from "./db";

type TransactionRow = {
  id: string;
  amount: number;
  label: string;
  date: Date;
};

type InvoiceRow = {
  id: string;
  supplier_name: string;
  invoice_number: string;
  tax_free_total: number;
  vat_amount: number;
  due_date: string;
};

type Match = {
  transaction_id: string;
  invoice_id: string;
};

export type CandidateRow = Match & {
  label: string | null;
  reference: string | null;
  supplier_name: string | null;
  invoice_number: string | null;
};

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

export function findMatches(candidates: CandidateRow[]): Match[] {
  const invoicesByTransaction = new Map<string, Set<string>>();
  const transactionsByInvoice = new Map<string, Set<string>>();

  for (const candidate of candidates) {
    if (!identifiesInvoice(candidate)) {
      continue;
    }

    const { transaction_id, invoice_id } = candidate;
    addLink(invoicesByTransaction, transaction_id, invoice_id);
    addLink(transactionsByInvoice, invoice_id, transaction_id);
  }

  const matches: Match[] = [];
  for (const [transactionId, invoiceIds] of invoicesByTransaction) {
    if (invoiceIds.size !== 1) {
      continue;
    }

    const [invoiceId] = invoiceIds;
    if (transactionsByInvoice.get(invoiceId)?.size === 1) {
      matches.push({ transaction_id: transactionId, invoice_id: invoiceId });
    }
  }

  return matches;
}

export function dayDiff(a: Date | string, b: Date | string): number {
  return Math.floor((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
}

function scoreCandidate(
  transaction: TransactionRow,
  invoice: InvoiceRow,
): number {
  const label = normalizeLabel(transaction.label);
  let score = Math.abs(dayDiff(transaction.date, invoice.due_date));

  if (
    label.includes(normalizeLabel(invoice.supplier_name)) ||
    label.includes(normalizeLabel(invoice.invoice_number))
  ) {
    score -= 100;
  }

  return score;
}

function findMatch(
  transaction: TransactionRow,
  invoices: InvoiceRow[],
): InvoiceRow | null {
  const candidates = invoices
    .filter(
      (invoice) =>
        invoice.tax_free_total + invoice.vat_amount ===
        Math.abs(transaction.amount),
    )
    .filter((invoice) => {
      const diff = dayDiff(transaction.date, invoice.due_date);
      return diff >= -30 && diff <= 3;
    });

  if (candidates.length === 0) {
    return null;
  }

  const scored = candidates.map((invoice) => ({
    invoice,
    score: scoreCandidate(transaction, invoice),
  }));
  scored.sort((a, b) => a.score - b.score);
  return scored[0].invoice;
}

async function getCandidates(companyId: string): Promise<InvoiceRow[]> {
  const { rows } = await db.query(
    `select * from buying_invoice where company_id = '${companyId}'`,
  );
  return rows;
}

export async function runAutoMatching(companySiren: string): Promise<void> {
  const {
    rows: [company],
  } = await db.query(`select * from company where siren = '${companySiren}'`);

  const { rows: transactions } = await db.query<TransactionRow>(
    `select transaction.*
     from transaction
     join account on account.id = transaction.account_id
     where account.company_id = '${company.id}'`,
  );

  let matched = 0;

  for (const transaction of transactions) {
    try {
      const invoice = findMatch(transaction, await getCandidates(company.id));
      if (!invoice) {
        continue;
      }

      await db.query(
        `update transaction set matched_invoice_id = '${invoice.id}' where id = '${transaction.id}'`,
      );
      matched++;
    } catch (e) {
      console.log("skip", e);
    }
  }

  console.log(`Matched ${matched} of ${transactions.length} transactions`);
}
