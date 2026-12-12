import fs from 'node:fs';
import { NET_DIR } from './recorder';

export default async function globalSetup() {
  fs.rmSync(NET_DIR, { recursive: true, force: true });
  fs.mkdirSync(NET_DIR, { recursive: true });
  fs.mkdirSync('.auth', { recursive: true });
  fs.mkdirSync('reports', { recursive: true });
}
