import { Worker } from 'bullmq';
import { getRedisConnectionOptions } from './queues/connection';
import { QUEUE_GENERATE_PDF, QUEUE_SEND_EMAIL, sendEmailQueue } from './queues/queues';
import { logger } from './logger';
import {
  getInvoiceFullData,
  markInvoiceEmailQueued,
  markInvoiceEmailed,
  markInvoiceFailed,
  markInvoicePdfGenerated,
} from './db/repo';
import { renderInvoiceHtml } from './invoice/render';
import { htmlToPdfBuffer } from './invoice/pdf';
import { sendEmailWithPdfAttachment } from './email/mailer';

const connection = getRedisConnectionOptions();

async function handleGeneratePdf(invoiceId: string) {
  const { invoice, client, sender, items } = await getInvoiceFullData(invoiceId);
  const html = renderInvoiceHtml({
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    currency: invoice.currency,
    totalCents: invoice.total_cents,
    sender: {
      name: sender.name,
      addressLine1: sender.address_line1,
      addressLine2: sender.address_line2,
      city: sender.city,
      country: sender.country,
      email: sender.email,
      phone: sender.phone,
    },
    client: {
      firstName: client.first_name,
      lastName: client.last_name,
      email: client.email,
    },
    company: {
      name: client.company_name,
      addressLine1: client.company_address_line1,
      addressLine2: client.company_address_line2,
      city: client.company_city,
      country: client.company_country,
      vatNumber: client.company_vat_number,
    },
    items: items.map((it) => ({ description: it.description, amountCents: it.amount_cents })),
  });

  const pdfBytes = await htmlToPdfBuffer(html);
  await markInvoicePdfGenerated({ invoiceId, pdfBytes });

  await markInvoiceEmailQueued(invoiceId);
  await sendEmailQueue.add(QUEUE_SEND_EMAIL, { invoiceId }, { attempts: 5, backoff: { type: 'exponential', delay: 1000 } });
}

async function handleSendEmail(invoiceId: string) {
  const { invoice, client } = await getInvoiceFullData(invoiceId);
  if (!invoice.pdf_bytes) throw new Error('PDF is missing for invoice');

  await sendEmailWithPdfAttachment({
    toEmail: client.email,
    subject: `Invoice ${invoice.invoice_number}`,
    text: `Please find attached invoice ${invoice.invoice_number}.`,
    filename: `${invoice.invoice_number}.pdf`,
    pdfBytes: invoice.pdf_bytes,
  });

  await markInvoiceEmailed(invoiceId);
}

const generateWorker = new Worker(
  QUEUE_GENERATE_PDF,
  async (job) => {
    const invoiceId = job.data.invoiceId;
    logger.info({ invoiceId, jobId: job.id }, 'Generating invoice PDF');
    try {
      await handleGeneratePdf(invoiceId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await markInvoiceFailed({ invoiceId, error: message });
      logger.error({ invoiceId, err }, 'Generate PDF job failed');
      throw err;
    }
  },
  { connection, concurrency: 5 },
);

const sendWorker = new Worker(
  QUEUE_SEND_EMAIL,
  async (job) => {
    const invoiceId = job.data.invoiceId;
    logger.info({ invoiceId, jobId: job.id }, 'Sending invoice email');
    try {
      await handleSendEmail(invoiceId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await markInvoiceFailed({ invoiceId, error: message });
      logger.error({ invoiceId, err }, 'Send email job failed');
      throw err;
    }
  },
  { connection, concurrency: 5 },
);

generateWorker.on('failed', (job, err) => {
  logger.warn({ jobId: job?.id, err }, 'Generate PDF worker reported job failure');
});

sendWorker.on('failed', (job, err) => {
  logger.warn({ jobId: job?.id, err }, 'Send email worker reported job failure');
});

logger.info('Worker started');

