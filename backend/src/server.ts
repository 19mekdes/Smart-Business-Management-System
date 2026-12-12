import app from './app';
import { disconnectDatabase, verifyDatabaseConnection } from './config/database';
import { env } from './config/env';

async function startServer(): Promise<void> {
  // Ensure required JWT secret is present at startup without logging its value
  void env.jwtSecret;

  await verifyDatabaseConnection();
  console.log('PostgreSQL database connection verified.');

  const server = app.listen(env.port, () => {
    console.log(`Server running on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}; shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('Failed to start server:', error instanceof Error ? error.message : error);
  process.exit(1);
});
