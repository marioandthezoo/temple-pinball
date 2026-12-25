import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.marioandthezoo.templepinball',
  appName: 'Idol Pinball',
  webDir: 'dist',
  backgroundColor: '#0b0705',
  android: {
    backgroundColor: '#0b0705',
  },
  // The game makes no network calls and sets no cookies, so leave these
  // built-in native plugins out of the running app.
  plugins: {
    CapacitorHttp: { disabled: true },
    CapacitorCookies: { disabled: true },
  },
};

export default config;
