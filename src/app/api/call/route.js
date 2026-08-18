import { NextResponse } from 'next/server';
import { pusherServer } from '@/lib/pusher';

export async function POST(request) {
  try {
    const { targetUserId, type, data, callerId, callerName } = await request.json();

    if (!targetUserId || !type) {
      return NextResponse.json({ error: 'Missing targetUserId or type' }, { status: 400 });
    }

    // Trigger an event to the specific target user's channel
    // e.g., 'incoming-call', 'call-answered', 'ice-candidate'
    await pusherServer.trigger(`user-${targetUserId}`, 'webrtc-signal', {
      type,
      data,
      callerId,
      callerName
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error signaling WebRTC:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
