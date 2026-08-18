import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { pusherServer } from '@/lib/pusher';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    const groups = await prisma.group.findMany({
      where: {
        users: {
          some: { id: userId }
        }
      },
      include: {
        users: true
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(groups);
  } catch (error) {
    console.error('Error fetching groups:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { name, userIds, creatorId } = await request.json();

    if (!name || !userIds || !userIds.length || !creatorId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Include creator in the group
    const allUserIds = [...new Set([...userIds, creatorId])];

    const group = await prisma.group.create({
      data: {
        name,
        users: {
          connect: allUserIds.map(id => ({ id }))
        }
      },
      include: {
        users: true
      }
    });

    // Notify all members that a group was created
    for (const uid of allUserIds) {
      await pusherServer.trigger(`user-${uid}`, 'new-group', group);
    }

    return NextResponse.json(group);
  } catch (error) {
    console.error('Error creating group:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
