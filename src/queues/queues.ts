import { Queue } from 'bullmq';
import { getRedisConnectionOptions } from './connection';

export const QUEUE_GENERATE_PDF = 'generate-pdf';
export const QUEUE_SEND_EMAIL = 'send-email';

export type GeneratePdfJob = { invoiceId: string };
export type SendEmailJob = { invoiceId: string };

const connection = getRedisConnectionOptions();

export const generatePdfQueue = new Queue<GeneratePdfJob, void, typeof QUEUE_GENERATE_PDF>(
  QUEUE_GENERATE_PDF,
  { connection },
);
export const sendEmailQueue = new Queue<SendEmailJob, void, typeof QUEUE_SEND_EMAIL>(QUEUE_SEND_EMAIL, {
  connection,
});

