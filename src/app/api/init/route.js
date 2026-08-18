import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    // Ensure default channel exists
    let channel = await prisma.channel.findFirst({
      where: { name: 'General' },
    });

    if (!channel) {
      channel = await prisma.channel.create({
        data: {
          name: 'General',
          description: 'The main channel for everyone.',
        },
      });
    }

    return NextResponse.json({
      channelId: channel.id,
    });
  } catch (error) {
    console.error('Error initializing data:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
