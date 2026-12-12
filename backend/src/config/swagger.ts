import swaggerUi from 'swagger-ui-express';
import openApiSpec from '../docs/openapi.json';

export const swaggerServe = swaggerUi.serve;
export const swaggerSetup = swaggerUi.setup(openApiSpec, {
  explorer: true,
  swaggerOptions: {
    persistAuthorization: true,
  },
});

export { openApiSpec };
