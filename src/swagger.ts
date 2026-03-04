import swaggerJSDoc from 'swagger-jsdoc';
import path from 'path';

export function buildOpenApiSpec() {
  return swaggerJSDoc({
    definition: {
      openapi: '3.0.3',
      info: {
        title: 'Invoice Service API',
        version: '1.0.0',
      },
    },
    apis: [
      path.join(process.cwd(), 'src', 'routes', '*.ts'),
      path.join(__dirname, 'routes', '*.js'),
    ],
  });
}

