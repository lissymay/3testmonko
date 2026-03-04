import { generatePdf } from 'html-pdf-node';

export async function htmlToPdfBuffer(html: string): Promise<Buffer> {
  const file = { content: html };
  const options = {
    format: 'A4' as const,
    margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' },
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  };
  return await generatePdf(file, options);
}

