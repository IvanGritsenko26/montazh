import { describe, expect, it } from 'vitest';
import { detectPlatform } from '../src/features/platform/platform';

describe('определение платформы', () => {
  it('Telegram, MAX и обычный браузер', () => {
    expect(detectPlatform('#tgWebAppData=query_id%3D1&tgWebAppVersion=8.0', null)).toBe('telegram');
    expect(detectPlatform('#WebAppData=auth_date%3D1&WebAppPlatform=web', null)).toBe('max');
    expect(detectPlatform('', null)).toBe('pwa');
    expect(detectPlatform('', 'telegram')).toBe('telegram');
  });
  it('ссылка паспорта щита (#данные) не считается мессенджером', () => {
    expect(detectPlatform('#N4IgxgBgLiBcIGEDyB5AqgZQ', null)).toBe('pwa');
  });
});
