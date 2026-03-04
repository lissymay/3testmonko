declare module 'html-pdf-node' {
  export function generatePdf(
    file: { content?: string; url?: string } | Array<{ content?: string; url?: string }>,
    options?: Record<string, unknown>,
  ): Promise<Buffer>;
}

