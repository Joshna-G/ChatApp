import PusherServer from 'pusher';

export const pusherServer = new PusherServer({
  appId: process.env.PUSHER_APP_ID || 'app-id',
  key: process.env.NEXT_PUBLIC_PUSHER_APP_KEY || 'key',
  secret: process.env.PUSHER_SECRET || 'secret',
  cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER || 'mt1',
  useTLS: true,
});
