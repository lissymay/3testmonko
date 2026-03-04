export type Money = {
  amountCents: number;
  currency: string;
};

export type InvoiceStatus =
  | 'queued'
  | 'pdf_generated'
  | 'email_queued'
  | 'emailed'
  | 'failed';

