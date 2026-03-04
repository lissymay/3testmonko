import { Router } from 'express';
import { z } from 'zod';
import {
  createInvoice,
  findClientByEmail,
  getInvoiceById,
  getInvoiceItems,
  insertInvoiceItems,
  insertInvoiceRequest,
  nextInvoiceNumber,
  updateInvoiceRequest,
} from '../db/repo';
import { QUEUE_GENERATE_PDF, generatePdfQueue } from '../queues/queues';

const router = Router();

const itemSchema = z
  .object({
    description: z.string().min(1),
    amountCents: z.number().int().nonnegative().optional(),
    amount: z.number().nonnegative().optional(),
  })
  .refine((v) => v.amountCents !== undefined || v.amount !== undefined, {
    message: 'Either amountCents or amount is required',
  });

const createInvoiceSchema = z.object({
  email: z.string().email(),
  currency: z.string().min(3).max(8).default('USD'),
  items: z.array(itemSchema).min(1),
});

function toCents(item: z.infer<typeof itemSchema>): number {
  if (typeof item.amountCents === 'number') return item.amountCents;
  const amount = item.amount ?? 0;
  return Math.round(amount * 100);
}

/**
 * @openapi
 * /api/invoices:
 *   post:
 *     summary: Create invoice request (async PDF+email)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, items]
 *             properties:
 *               email:
 *                 type: string
 *                 example: client@example.com
 *               currency:
 *                 type: string
 *                 example: USD
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [description]
 *                   properties:
 *                     description:
 *                       type: string
 *                       example: Development work
 *                     amountCents:
 *                       type: integer
 *                       example: 12500
 *                     amount:
 *                       type: number
 *                       example: 125
 *     responses:
 *       202:
 *         description: Accepted (jobs queued)
 */
router.post('/invoices', async (req, res) => {
  const parsed = createInvoiceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'validation_error', details: parsed.error.flatten() });
  }

  const body = parsed.data;

  const requestRow = await insertInvoiceRequest({
    email: body.email,
    payload: body,
    status: 'received',
  });

  const client = await findClientByEmail(body.email);
  if (!client) {
    await updateInvoiceRequest({ id: requestRow.id, status: 'failed', error: 'client_not_found' });
    return res.status(404).json({ error: 'client_not_found', requestId: requestRow.id });
  }

  const items = body.items.map((it) => ({ description: it.description, amountCents: toCents(it) }));
  const totalCents = items.reduce((sum, it) => sum + it.amountCents, 0);

  const invoiceNumber = await nextInvoiceNumber();
  const issueDate = new Date().toISOString().slice(0, 10);

  const invoice = await createInvoice({
    requestId: requestRow.id,
    clientId: client.client_id,
    companyId: client.company_id,
    invoiceNumber,
    issueDate,
    currency: body.currency,
    totalCents,
  });
  await insertInvoiceItems({ invoiceId: invoice.id, items });

  await generatePdfQueue.add(
    QUEUE_GENERATE_PDF,
    { invoiceId: invoice.id },
    { attempts: 5, backoff: { type: 'exponential', delay: 1000 } },
  );

  await updateInvoiceRequest({ id: requestRow.id, status: 'queued' });

  return res.status(202).json({
    requestId: requestRow.id,
    invoiceId: invoice.id,
    invoiceNumber,
    status: 'queued',
  });
});

/**
 * @openapi
 * /api/invoices/{id}:
 *   get:
 *     summary: Get invoice status and metadata
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Invoice
 *       404:
 *         description: Not found
 */
router.get('/invoices/:id', async (req, res) => {
  const invoice = await getInvoiceById(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'not_found' });

  const items = await getInvoiceItems(invoice.id);
  return res.json({
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    currency: invoice.currency,
    totalCents: invoice.total_cents,
    status: invoice.status,
    pdfGeneratedAt: invoice.pdf_generated_at,
    emailedAt: invoice.emailed_at,
    lastError: invoice.last_error,
    items: items.map((it) => ({ description: it.description, amountCents: it.amount_cents })),
  });
});

/**
 * @openapi
 * /api/invoices/{id}/pdf:
 *   get:
 *     summary: Download generated invoice PDF
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: PDF file
 *       404:
 *         description: Not found / not generated yet
 */
router.get('/invoices/:id/pdf', async (req, res) => {
  const invoice = await getInvoiceById(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'not_found' });
  if (!invoice.pdf_bytes) return res.status(404).json({ error: 'pdf_not_ready', status: invoice.status });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}.pdf"`);
  return res.send(invoice.pdf_bytes);
});

export default router;

