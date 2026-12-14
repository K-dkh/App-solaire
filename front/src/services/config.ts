// Base URL of the team's Spring API. Set it in a .env file at the project root:
//   EXPO_PUBLIC_API_URL=http://192.168.1.20:8080
// On a phone, use the computer's local IP address, not "localhost".
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';
