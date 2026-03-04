import express from 'express';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { config } from './config';
import { logger } from './logger';
import invoicesRouter from './routes/invoices';
import { buildOpenApiSpec } from './swagger';

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(pinoHttp({ logger }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/api', invoicesRouter);

const openApiSpec = buildOpenApiSpec();
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'internal_error' });
});

app.listen(config.port, () => {
  logger.info({ port: config.port }, 'API listening');
});

