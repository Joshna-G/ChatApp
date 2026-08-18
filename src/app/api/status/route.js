import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { pusherServer } from '@/lib/pusher';

export async function GET(request) {
  try {
    // Only fetch statuses from the last 24 hours
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const statuses = await prisma.status.findMany({
      where: {
        createdAt: {
          gte: oneDayAgo
        }
      },
      include: {
        user: true
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(statuses);
  } catch (error) {
    console.error('Error fetching statuses:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { content, songName, userId } = await request.json();

    if (!content || !userId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const newStatus = await prisma.status.create({
      data: {
        content,
        songName,
        userId
      },
      include: {
        user: true
      }
    });

    // Broadcast the new status to everyone
    await pusherServer.trigger('status-updates', 'new-status', newStatus);

    return NextResponse.json(newStatus);
  } catch (error) {
    console.error('Error creating status:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
