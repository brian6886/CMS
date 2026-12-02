import fs from 'node:fs';
import path from 'node:path';
import { createInitialDatabase, type DatabaseState } from './seedData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let memoryDb: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (memoryDb) return memoryDb;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      memoryDb = JSON.parse(raw) as DatabaseState;
      return memoryDb;
    }
  } catch {
    // Re-seed if corrupted
  }
  memoryDb = createInitialDatabase();
  saveDb();
  return memoryDb;
}

export function saveDb(): void {
  if (!memoryDb) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(memoryDb, null, 2), 'utf8');
  } catch {
    // Keep running in memory if filesystem is read-only
  }
}

export function resetDemoDatabase(): DatabaseState {
  memoryDb = createInitialDatabase();
  saveDb();
  return memoryDb;
}
