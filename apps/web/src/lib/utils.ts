import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Разбор числа: принимает и запятую, и точку. */
export function parseNum(s: string, fallback = 0): number {
  const v = Number(String(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : fallback;
}

/** Склонение: plural(3, ['линия', 'линии', 'линий']) → «линии». */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}
export const lines = (n: number) => `${n} ${plural(n, ['линия', 'линии', 'линий'])}`;
