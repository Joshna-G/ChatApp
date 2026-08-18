import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

export async function GET() {
  try {
    const users = await prisma.user.findMany({
      orderBy: { username: 'asc' },
    });
    return NextResponse.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { username, password } = await request.json();

    if (!username || username.trim() === '' || !password || password.trim() === '') {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    const trimmedUsername = username.trim();

    // Check if user exists
    let user = await prisma.user.findUnique({
      where: { username: trimmedUsername },
    });

    if (user) {
      // User exists, verify password
      if (!user.password) {
        return NextResponse.json({ error: 'Legacy account detected. Please create a new account.' }, { status: 401 });
      }
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
      }

      // Check if user is currently online on another device
      // If lastSeen was within the last 15 seconds and they are marked online, block login
      const now = new Date();
      const fifteenSecondsAgo = new Date(now.getTime() - 15 * 1000);
      
      if (user.isOnline && user.lastSeen > fifteenSecondsAgo) {
        return NextResponse.json({ error: 'User is currently logged in on another device.' }, { status: 409 });
      }

      // Update to online
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isOnline: true, lastSeen: new Date() }
      });

    } else {
      // Create user if not exists
      const initial = trimmedUsername.charAt(0).toUpperCase();
      const hashedPassword = await bcrypt.hash(password, 10);
      user = await prisma.user.create({
        data: {
          username: trimmedUsername,
          password: hashedPassword,

          name: trimmedUsername,
          avatarUrl: initial,
          isOnline: true,
          lastSeen: new Date(),
        },
      });
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error('Error in /api/users:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
