import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { pusherServer } from '@/lib/pusher';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get('conversationId');
    const groupId = searchParams.get('groupId');

    if (!conversationId && !groupId) {
      return NextResponse.json({ error: 'conversationId or groupId is required' }, { status: 400 });
    }

    const messages = await prisma.message.findMany({
      where: groupId ? { groupId } : { conversationId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json(messages);
  } catch (error) {
    console.error('Error fetching messages:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { id, content, userId, conversationId, groupId } = body;

    if (!content || !userId || (!conversationId && !groupId)) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const newMessage = await prisma.message.create({
      data: {
        ...(id && { id }),
        content,
        userId,
        ...(conversationId && { conversationId }),
        ...(groupId && { groupId }),
      },
      include: { user: true },
    });

    // Trigger a Pusher event
    if (groupId) {
      await pusherServer.trigger(`group-${groupId}`, 'new-message', newMessage);
      
      const group = await prisma.group.findUnique({
        where: { id: groupId },
        include: { users: true }
      });
      if (group) {
        for (const u of group.users) {
          if (u.id !== userId) {
            await pusherServer.trigger(`user-${u.id}`, 'new-message-notification', newMessage);
          }
        }
      }
    } else {
      await pusherServer.trigger(`conversation-${conversationId}`, 'new-message', newMessage);
      
      const recipientId = conversationId.replace(userId, '').replace(/^-|-$/g, '');
      if (recipientId) {
        await pusherServer.trigger(`user-${recipientId}`, 'new-message-notification', newMessage);
      }
    }

    return NextResponse.json(newMessage);
  } catch (error) {
    console.error('Error creating message:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
