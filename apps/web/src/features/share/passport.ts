/**
 * Паспорт щита для заказчика: данные сжимаются lz-string в location.hash
 * (/p#<данные>), страница работает без входа и без сети.
 */
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { BoardResult } from '@montazh/calc-core/board';
import type { Contractor } from '@/stores/contractor';

export interface PassportLine {
  /** № */ n: number;
  /** назначение */ t: string;
  /** фаза */ ph: string;
  /** автомат, напр. «C16» */ b: string;
  /** УЗО/АВДТ, напр. «УЗО 30 мА A» */ r: string;
  /** кабель */ c: string;
  /** длина, м */ l: number;
}

export interface PassportData {
  v: 1;
  title: string;
  address: string;
  customer: string;
  date: string;
  note: string;
  /** Исполнитель */
  by: { name: string; phone: string; status: string; inn: string };
  /** Вводной, напр. «1ф 230 В, вводной C40» */
  input: string;
  lines: PassportLine[];
}

export function linesFromResult(res: BoardResult): PassportLine[] {
  return res.lines.map((l, i) => ({
    n: i + 1,
    t: l.title,
    ph: l.phase,
    b: l.breakerA ? `${l.curve}${l.breakerA}${l.breakerPoles === 3 ? ' 3P' : ''}` : '—',
    r: l.rcdMa ? `${l.rcbo ? 'АВДТ' : 'УЗО'} ${l.rcdMa} мА ${l.rcdType ?? ''}`.trim() : '—',
    c: l.cableBrand,
    l: Math.round(l.cableMeters),
  }));
}

export function contractorForPassport(c: Contractor): PassportData['by'] {
  return { name: c.name, phone: c.phone, status: c.status, inn: c.inn };
}

export function encodePassport(p: PassportData): string {
  return compressToEncodedURIComponent(JSON.stringify(p));
}

export function decodePassport(hash: string): PassportData | null {
  try {
    const raw = decompressFromEncodedURIComponent(hash.replace(/^#/, ''));
    if (!raw) return null;
    const p = JSON.parse(raw) as PassportData;
    return p && p.v === 1 && Array.isArray(p.lines) ? p : null;
  } catch {
    return null;
  }
}

export function passportUrl(p: PassportData): string {
  return `${location.origin}/p#${encodePassport(p)}`;
}

/** Если ссылка длиннее — некоторые мессенджеры её режут (screens./p). */
export const LONG_LINK_CHARS = 2000;
