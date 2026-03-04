import { pool } from './pool';

export type ClientRow = {
  client_id: number;
  email: string;
  first_name: string;
  last_name: string;
  company_id: number;
  company_name: string;
  company_address_line1: string;
  company_address_line2: string | null;
  company_city: string | null;
  company_country: string | null;
  company_vat_number: string | null;
};

export type SenderRow = {
  id: number;
  name: string;
  address_line1: string;
  address_line2: string | null;
  city: string | null;
  country: string | null;
  email: string | null;
  phone: string | null;
};

export type InvoiceRow = {
  id: string;
  request_id: string;
  client_id: number;
  company_id: number;
  invoice_number: string;
  issue_date: string; // yyyy-mm-dd
  currency: string;
  total_cents: number;
  status: string;
  pdf_bytes: Buffer | null;
  pdf_generated_at: string | null;
  emailed_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceItemRow = {
  description: string;
  amount_cents: number;
};

export async function insertInvoiceRequest(params: {
  email: string;
  payload: unknown;
  status: string;
  error?: string | null;
}): Promise<{ id: string }> {
  const res = await pool.query<{ id: string }>(
    `INSERT INTO invoice_requests(email, payload, status, error)
     VALUES ($1, $2::jsonb, $3, $4)
     RETURNING id`,
    [params.email, JSON.stringify(params.payload), params.status, params.error ?? null],
  );
  return res.rows[0];
}

export async function updateInvoiceRequest(params: {
  id: string;
  status: string;
  error?: string | null;
}): Promise<void> {
  await pool.query(
    `UPDATE invoice_requests SET status = $2, error = $3 WHERE id = $1`,
    [params.id, params.status, params.error ?? null],
  );
}

export async function findClientByEmail(email: string): Promise<ClientRow | null> {
  const res = await pool.query<ClientRow>(
    `SELECT
       c.id as client_id,
       c.email,
       c.first_name,
       c.last_name,
       co.id as company_id,
       co.name as company_name,
       co.address_line1 as company_address_line1,
       co.address_line2 as company_address_line2,
       co.city as company_city,
       co.country as company_country,
       co.vat_number as company_vat_number
     FROM clients c
     JOIN companies co ON co.id = c.company_id
     WHERE c.email = $1
     LIMIT 1`,
    [email],
  );
  return res.rows[0] ?? null;
}

export async function getSenderProfile(): Promise<SenderRow> {
  const res = await pool.query<SenderRow>(`SELECT * FROM sender_profile WHERE id = 1`);
  if (!res.rows[0]) throw new Error('sender_profile row with id=1 is missing');
  return res.rows[0];
}

export async function nextInvoiceNumber(): Promise<string> {
  const res = await pool.query<{ seq: string }>(`SELECT nextval('invoice_number_seq')::text as seq`);
  const seq = Number(res.rows[0].seq);
  return `INV-${String(seq).padStart(6, '0')}`;
}

export async function createInvoice(params: {
  requestId: string;
  clientId: number;
  companyId: number;
  invoiceNumber: string;
  issueDate: string; // yyyy-mm-dd
  currency: string;
  totalCents: number;
}): Promise<{ id: string }> {
  const res = await pool.query<{ id: string }>(
    `INSERT INTO invoices(
        request_id, client_id, company_id,
        invoice_number, issue_date, currency, total_cents,
        status, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,'queued', now())
      RETURNING id`,
    [
      params.requestId,
      params.clientId,
      params.companyId,
      params.invoiceNumber,
      params.issueDate,
      params.currency,
      params.totalCents,
    ],
  );
  return res.rows[0];
}

export async function insertInvoiceItems(params: {
  invoiceId: string;
  items: Array<{ description: string; amountCents: number }>;
}): Promise<void> {
  const values: Array<string> = [];
  const args: Array<unknown> = [];
  let i = 1;
  for (const item of params.items) {
    values.push(`($${i++}, $${i++}, $${i++})`);
    args.push(params.invoiceId, item.description, item.amountCents);
  }
  await pool.query(
    `INSERT INTO invoice_items(invoice_id, description, amount_cents)
     VALUES ${values.join(',')}`,
    args,
  );
}

export async function getInvoiceById(id: string): Promise<InvoiceRow | null> {
  const res = await pool.query<InvoiceRow>(`SELECT * FROM invoices WHERE id = $1`, [id]);
  return res.rows[0] ?? null;
}

export async function getInvoiceItems(invoiceId: string): Promise<InvoiceItemRow[]> {
  const res = await pool.query<InvoiceItemRow>(
    `SELECT description, amount_cents FROM invoice_items WHERE invoice_id = $1 ORDER BY id`,
    [invoiceId],
  );
  return res.rows;
}

export async function getInvoiceFullData(invoiceId: string): Promise<{
  invoice: InvoiceRow;
  client: ClientRow;
  sender: SenderRow;
  items: InvoiceItemRow[];
}> {
  const inv = await pool.query<InvoiceRow>(`SELECT * FROM invoices WHERE id = $1`, [invoiceId]);
  const invoice = inv.rows[0];
  if (!invoice) throw new Error(`Invoice not found: ${invoiceId}`);

  const clientRes = await pool.query<ClientRow>(
    `SELECT
       c.id as client_id,
       c.email,
       c.first_name,
       c.last_name,
       co.id as company_id,
       co.name as company_name,
       co.address_line1 as company_address_line1,
       co.address_line2 as company_address_line2,
       co.city as company_city,
       co.country as company_country,
       co.vat_number as company_vat_number
     FROM clients c
     JOIN companies co ON co.id = c.company_id
     WHERE c.id = $1
     LIMIT 1`,
    [invoice.client_id],
  );
  const client = clientRes.rows[0];
  if (!client) throw new Error(`Client not found for invoice: ${invoiceId}`);

  const sender = await getSenderProfile();
  const items = await getInvoiceItems(invoiceId);

  return { invoice, client, sender, items };
}

export async function markInvoicePdfGenerated(params: {
  invoiceId: string;
  pdfBytes: Buffer;
}): Promise<void> {
  await pool.query(
    `UPDATE invoices
     SET pdf_bytes = $2, pdf_generated_at = now(), status = 'pdf_generated', updated_at = now()
     WHERE id = $1`,
    [params.invoiceId, params.pdfBytes],
  );
}

export async function markInvoiceEmailQueued(invoiceId: string): Promise<void> {
  await pool.query(
    `UPDATE invoices SET status = 'email_queued', updated_at = now() WHERE id = $1`,
    [invoiceId],
  );
}

export async function markInvoiceEmailed(invoiceId: string): Promise<void> {
  await pool.query(
    `UPDATE invoices SET status = 'emailed', emailed_at = now(), updated_at = now() WHERE id = $1`,
    [invoiceId],
  );
}

export async function markInvoiceFailed(params: { invoiceId: string; error: string }): Promise<void> {
  await pool.query(
    `UPDATE invoices
     SET status = 'failed', last_error = $2, updated_at = now()
     WHERE id = $1`,
    [params.invoiceId, params.error],
  );
}

