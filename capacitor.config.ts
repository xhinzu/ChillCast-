import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.myujiku.app',
  appName: 'MyuJiku',
  webDir: 'android-web',
  server: {
    url: 'https://myujiku.vercel.app',
    cleartext: true,
    allowNavigation: [
      'myujiku.vercel.app',
      '*.youtube.com',
      'youtube.com',
      '*.googlevideo.com',
      '*.ytimg.com',
      '*.supabase.co',
      'accounts.google.com',
      'discord.com',
    ],
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#121214',
  },
};

export default config;

