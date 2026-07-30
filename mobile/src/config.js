// APIサーバーのURL。
// 実機で動かすときは、サーバーを起動しているPCのLAN上のIPを指定すること。
// 例: EXPO_PUBLIC_API_URL=http://192.168.1.10:3000 npx expo start
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
