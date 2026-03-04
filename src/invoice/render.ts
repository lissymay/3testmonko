import Handlebars from 'handlebars';
import fs from 'fs';
import path from 'path';

function formatMoney(cents: number, currency: string): string {
  const v = (cents / 100).toFixed(2);
  return `${v} ${currency}`;
}

export type RenderInvoiceInput = {
  invoiceNumber: string;
  issueDate: string;
  currency: string;
  totalCents: number;
  sender: {
    name: string;
    addressLine1: string;
    addressLine2?: string | null;
    city?: string | null;
    country?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  client: {
    firstName: string;
    lastName: string;
    email: string;
  };
  company: {
    name: string;
    addressLine1: string;
    addressLine2?: string | null;
    city?: string | null;
    country?: string | null;
    vatNumber?: string | null;
  };
  items: Array<{ description: string; amountCents: number }>;
};

export function renderInvoiceHtml(input: RenderInvoiceInput): string {
  const candidatePaths = [
    // Works for local dev (ts-node) and for `node dist/...` if source is present.
    path.join(process.cwd(), 'src', 'invoice', 'template.hbs'),
    // Fallback if you copy assets into dist.
    path.join(__dirname, 'template.hbs'),
  ];
  const templatePath = candidatePaths.find((p) => fs.existsSync(p));
  if (!templatePath) throw new Error('Invoice template not found (template.hbs)');
  const templateSrc = fs.readFileSync(templatePath, 'utf8');
  const template = Handlebars.compile(templateSrc);

  return template({
    invoiceNumber: input.invoiceNumber,
    issueDate: input.issueDate,
    sender: input.sender,
    client: input.client,
    company: input.company,
    items: input.items.map((it) => ({
      description: it.description,
      amountFormatted: formatMoney(it.amountCents, input.currency),
    })),
    totalFormatted: formatMoney(input.totalCents, input.currency),
  });
}

