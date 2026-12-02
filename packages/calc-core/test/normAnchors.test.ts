/**
 * Регрессионный тест мёртвых якорей NormChip.
 *
 * Каждый `anchor: '...'` / `anchor="..."`, использованный в коде (страницы,
 * движки, данные), обязан существовать среди id карточек справочника
 * (src/data/handbook.ts). Иначе ссылка «Норма» ведёт в никуда.
 *
 * Добавлен после аудита 31.10.2026: найдено 4 семейства мёртвых якорей
 * (gost-iec-60898-1, gost-50571-4-43-433-1, gost-50571-5-52-g, pue-1-3).
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORM_CARDS } from '@montazh/norms-data/handbook';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Рекурсивно собирает все .ts/.tsx файлы внутри src (кроме самого теста). */
function collectSources(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSources(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry) && entry !== 'normAnchors.test.ts') {
      acc.push(full);
    }
  }
  return acc;
}

const ANCHOR_RE = /anchor:\s*'([a-z0-9-]+)'|anchor="([a-z0-9-]+)"/g;

describe('якоря норм → карточки справочника', () => {
  const knownIds = new Set(NORM_CARDS.map((c) => c.id));
  // В монорепо исходники лежат в нескольких пакетах: сканируем src каждого
  // (node_modules не заходим). Это единственное отличие от эталона.
  const srcRoot = join(HERE, '..', '..', '..');
  const roots = ['packages/calc-core/src', 'packages/norms-data/src', 'apps/web/src']
    .map((r) => join(srcRoot, r))
    .filter((r) => existsSync(r));
  const used = new Map<string, string[]>();

  for (const file of roots.flatMap((r) => collectSources(r))) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(ANCHOR_RE)) {
      const anchor = match[1] ?? match[2];
      if (!anchor) continue;
      const list = used.get(anchor) ?? [];
      list.push(file.replace(srcRoot, 'src'));
      used.set(anchor, list);
    }
  }

  it('в коде есть хотя бы одна ссылка на нормы (самопроверка теста)', () => {
    expect(used.size).toBeGreaterThan(10);
  });

  it('каждый использованный якорь существует в справочнике', () => {
    const dead = [...used.entries()]
      .filter(([anchor]) => !knownIds.has(anchor))
      .map(([anchor, files]) => `${anchor} (${files.length} ссылок: ${[...new Set(files)].join(', ')})`);
    expect(dead).toEqual([]);
  });

  it('ключевые якоря, починённые в аудите 31.10.2026, существуют', () => {
    for (const anchor of ['gost-60898', 'gost-50571-433-1', 'gost-50571-g', 'pue-1-3-4']) {
      expect(knownIds.has(anchor), `нет карточки ${anchor}`).toBe(true);
    }
  });

  it('старые (мёртвые) варианты якорей не используются', () => {
    for (const dead of ['gost-iec-60898-1', 'gost-50571-4-43-433-1', 'gost-50571-5-52-g']) {
      expect(used.has(dead), `мёртвый якорь ${dead} снова используется`).toBe(false);
    }
    // 'pue-1-3' допустим только как префикс (pue-1-3-4 и т.п.), точного якоря быть не должно
    expect(used.has('pue-1-3')).toBe(false);
  });
});
