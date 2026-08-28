import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

// Private document storage abstraction. Files are NEVER served directly by
// static middleware — every read goes through a short-lived signed URL per
// API spec §23 ("private document storage", "signed document URLs").
//
// This local-disk implementation is for dev/small-deployment use. Swap
// `saveFile`/`readFile`/`deleteFile` for an S3/GCS-backed implementation in
// production without touching any route/service code, since callers only
// see storageKey strings.

const STORAGE_ROOT = process.env.DOCUMENT_STORAGE_ROOT ?? path.join(process.cwd(), 'storage', 'documents');
const SIGNED_URL_SECRET = process.env.SIGNED_URL_SECRET ?? env.jwtAccessSecret;
const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes — short-lived by design

fs.mkdirSync(STORAGE_ROOT, { recursive: true });

export function buildStorageKey(employeeId: string, originalName: string): string {
  const ext = path.extname(originalName);
  const safeId = crypto.randomUUID();
  return `employees/${employeeId}/${safeId}${ext}`;
}

export function saveFile(storageKey: string, buffer: Buffer): { fileHash: string } {
  const fullPath = path.join(STORAGE_ROOT, storageKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  return { fileHash };
}

export function readFile(storageKey: string): Buffer {
  return fs.readFileSync(path.join(STORAGE_ROOT, storageKey));
}

export function deleteFile(storageKey: string): void {
  const fullPath = path.join(STORAGE_ROOT, storageKey);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
}

export function signDownloadToken(storageKey: string, documentId: string): string {
  return jwt.sign({ storageKey, documentId }, SIGNED_URL_SECRET, { expiresIn: SIGNED_URL_TTL_SECONDS });
}

export function verifyDownloadToken(token: string): { storageKey: string; documentId: string } {
  return jwt.verify(token, SIGNED_URL_SECRET) as { storageKey: string; documentId: string };
}
