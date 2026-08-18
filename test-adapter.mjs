import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import * as mariadb from 'mariadb';

async function main() {
  const pool = mariadb.createPool({
    host: 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
    user: '3VwaqpvcesVUphT.root',
    password: 'ooQzxIx3uJ8dmLJT',
    port: 4000,
    database: 'test',
    connectTimeout: 60000,
    acquireTimeout: 60000,
    connectionTimeout: 60000,
    initializationTimeout: 60000,
    ssl: {
      rejectUnauthorized: true
    }
  });

  const adapter = new PrismaMariaDb(pool);
  const prisma = new PrismaClient({ adapter });

  console.log("Connecting...");
  try {
    const channel = await prisma.channel.findFirst();
    console.log("Channel found:", channel);
  } catch (err) {
    console.error("Prisma failed:", err);
  } finally {
    pool.end();
  }
}

main();
