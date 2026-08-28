import { buildApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';

const app = buildApp();

const server = app.listen(env.port, () => {
  console.log(`HRMS API listening on port ${env.port} [${env.nodeEnv}]`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down...`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
