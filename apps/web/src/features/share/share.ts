/** «Поделиться»: в мессенджере — его средствами, иначе Web Share API или копирование в буфер. */
import { platformShare } from '@/features/platform/platform';

export async function shareOrCopy(data: { title: string; text?: string; url?: string }): Promise<'shared' | 'copied' | 'failed'> {
  const viaApp = await platformShare(data.text ?? data.title, data.url);
  if (viaApp) return viaApp;
  try {
    if (navigator.share) {
      await navigator.share(data);
      return 'shared';
    }
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join('\n'));
    return 'copied';
  } catch {
    return 'failed';
  }
}
