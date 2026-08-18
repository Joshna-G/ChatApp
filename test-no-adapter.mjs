import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();

  console.log("Connecting...");
  try {
    const channel = await prisma.channel.findFirst();
    console.log("Channel found:", channel);
  } catch (err) {
    console.error("Prisma failed:", err);
  } finally {
    await prisma.$disconnect();
  }
}

main();
