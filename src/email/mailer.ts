import fs from 'fs/promises';
import path from 'path';
import formData from 'form-data';
import Mailgun from 'mailgun.js';
import { config } from '../config';
import { logger } from '../logger';

export async function sendEmailWithPdfAttachment(params: {
  toEmail: string;
  subject: string;
  text: string;
  filename: string;
  pdfBytes: Buffer;
}): Promise<void> {
  const { apiKey, domain, from } = config.mailgun;
  const mailgunConfigured = Boolean(apiKey && domain && from);

  if (mailgunConfigured) {
    const mg = new Mailgun(formData).client({ username: 'api', key: apiKey! });
    await mg.messages.create(domain!, {
      from: from!,
      to: [params.toEmail],
      subject: params.subject,
      text: params.text,
      attachment: [{ data: params.pdfBytes, filename: params.filename }],
    });
    return;
  }

  if (!config.emailDevFallback) {
    throw new Error('Mailgun is not configured and EMAIL_DEV_FALLBACK=false');
  }

  const outboxDir = path.join(process.cwd(), 'outbox');
  await fs.mkdir(outboxDir, { recursive: true });
  const safeTo = params.toEmail.replace(/[^a-zA-Z0-9._-]/g, '_');
  const outPath = path.join(outboxDir, `${Date.now()}_${safeTo}_${params.filename}`);
  await fs.writeFile(outPath, params.pdfBytes);
  logger.info({ outPath, to: params.toEmail }, 'Email dev fallback: wrote attachment to outbox');
}

