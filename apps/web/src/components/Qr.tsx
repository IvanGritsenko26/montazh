import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR-код как SVG (работает офлайн, печатается чётко). */
export function Qr({ value, size = 160, className }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'L', width: size })
      .then((s) => { if (alive) setSvg(s); })
      .catch(() => setSvg(''));
    return () => { alive = false; };
  }, [value, size]);
  return <div className={className} style={{ width: size, height: size }} aria-label="QR-код ссылки на паспорт" dangerouslySetInnerHTML={{ __html: svg }} />;
}
