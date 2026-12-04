import * as fs from 'node:fs';
import * as path from 'node:path';
import { format } from 'node:util';

/**
 * Persistent main-process log. A packaged app has no visible console, so every
 * console.error / console.warn / console.info is mirrored to a rotating file
 * (logs/main.log, ~2 MB x 3 files). Logging must never throw.
 */

const MAX_BYTES = 2 * 1024 * 1024;
const KEEP_FILES = 3;

let logFile: string | null = null;
let installed = false;

export function getLogDirectory(): string | null {
  return logFile ? path.dirname(logFile) : null;
}

function rotateIfNeeded(file: string): void {
  try {
    const size = fs.statSync(file).size;
    if (size < MAX_BYTES) return;
  } catch {
    return; // no file yet
  }
  for (let i = KEEP_FILES - 1; i >= 1; i -= 1) {
    const from = i === 1 ? file : `${file}.${i - 1}`;
    const to = `${file}.${i}`;
    try {
      if (fs.existsSync(from)) fs.renameSync(from, to);
    } catch { /* best effort */ }
  }
}

export function writeLog(level: 'ERROR' | 'WARN' | 'INFO', args: unknown[]): void {
  if (!logFile) return;
  try {
    const text = args
      .map((arg) => (arg instanceof Error ? `${arg.message}\n${arg.stack ?? ''}` : typeof arg === 'string' ? arg : format('%o', arg)))
      .join(' ');
    rotateIfNeeded(logFile);
    fs.appendFileSync(logFile, `${new Date().toISOString()} [${level}] ${text}\n`);
  } catch { /* logging must never crash the app */ }
}

export function installFileLogger(directory: string): void {
  if (installed) return;
  installed = true;
  try {
    fs.mkdirSync(directory, { recursive: true });
    logFile = path.join(directory, 'main.log');
  } catch {
    logFile = null;
    return;
  }
  const wrap = (level: 'ERROR' | 'WARN' | 'INFO', original: (...args: unknown[]) => void) =>
    (...args: unknown[]) => {
      try { original(...args); } catch { /* stdout may be closed (EPIPE) */ }
      writeLog(level, args);
    };
  console.error = wrap('ERROR', console.error.bind(console));
  console.warn = wrap('WARN', console.warn.bind(console));
  console.info = wrap('INFO', console.info.bind(console));
}
