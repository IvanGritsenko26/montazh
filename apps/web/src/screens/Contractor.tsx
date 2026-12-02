import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useContractor, type Contractor } from '@/stores/contractor';

/** Уменьшает логотип до 240 px по большей стороне, чтобы не раздувать хранилище. */
async function shrinkLogo(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 240 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

export function ContractorScreen() {
  const c = useContractor();
  const field = (key: keyof Contractor, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={key}>{label}</Label>
      <Input id={key} value={c[key]} onChange={(e) => c.set({ [key]: e.target.value } as Partial<Contractor>)} {...props} />
    </div>
  );
  return (
    <div className="max-w-xl space-y-4">
      <TopBar title="Шапка исполнителя" back />
      <p className="text-muted-foreground">Попадает в паспорт щита, смету и акты. Название приложения в документах не пишется.</p>
      {field('name', 'Имя или название', { placeholder: 'Сергей Петров' })}
      {field('phone', 'Телефон', { inputMode: 'tel', placeholder: '+7 900 000-00-00' })}
      <div className="space-y-1.5">
        <Label htmlFor="status">Статус</Label>
        <select id="status" value={c.status} onChange={(e) => c.set({ status: e.target.value as Contractor['status'] })} className="h-12 w-full rounded-lg border border-border bg-card px-3">
          <option value="">Не указывать</option>
          <option>Самозанятый</option>
          <option>ИП</option>
          <option>ООО</option>
        </select>
      </div>
      {field('inn', 'ИНН', { inputMode: 'numeric' })}
      {field('city', 'Город')}
      <div className="space-y-1.5">
        <Label>Логотип</Label>
        <div className="flex items-center gap-3">
          {c.logo ? <img src={c.logo} alt="Логотип" className="h-12 rounded border border-border bg-white p-1" /> : null}
          <label className="inline-flex h-12 cursor-pointer items-center rounded-lg bg-muted px-4">
            Выбрать файл
            <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) c.set({ logo: await shrinkLogo(f) }); }} />
          </label>
          {c.logo ? <Button variant="ghost" onClick={() => c.set({ logo: '' })}>Убрать</Button> : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Сохраняется сразу, на этом телефоне.</p>
    </div>
  );
}
