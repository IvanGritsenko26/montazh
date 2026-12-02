/** /p#<данные> — паспорт щита для заказчика: только чтение, без входа, офлайн. */
import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PassportSheet } from '@/components/PassportSheet';
import { decodePassport, type PassportData } from '@/features/share/passport';

export function PublicPassportScreen() {
  const [data, setData] = useState<PassportData | null | undefined>(undefined);
  useEffect(() => {
    const read = () => setData(decodePassport(location.hash));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  if (data === undefined) return null;
  if (!data) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-2xl font-semibold">Паспорт не открылся</h1>
        <p className="mt-2 text-muted-foreground">Ссылка обрезана или повреждена. Попросите мастера прислать её ещё раз или PDF.</p>
      </main>
    );
  }
  return (
    <main className="min-h-dvh bg-muted/40 px-3 py-4 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-3 flex max-w-3xl justify-end">
        <Button onClick={() => window.print()}><Printer className="h-4 w-4" />Сохранить PDF</Button>
      </div>
      <PassportSheet data={data} />
    </main>
  );
}
