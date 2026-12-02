import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TopBar } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn, type AccountUser } from '@/stores/account';

/** Вход и регистрация одной формой. Нужны только для оплаты и синхронизации. */
export function AuthForm({ onDone, title }: { onDone: (u: AccountUser) => void; title?: string }) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onDone(await signIn(mode, email, password));
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Не получилось');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {title ? <p className="text-muted-foreground">{title}</p> : null}
      <div className="space-y-1">
        <Label htmlFor="auth-email">E-mail</Label>
        <Input id="auth-email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="auth-pass">Пароль</Label>
        <Input id="auth-pass" type="password" minLength={8} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {mode === 'register' ? <p className="text-xs text-muted-foreground">От 8 символов</p> : null}
      </div>
      {err ? <p role="alert" className="text-sm text-destructive">{err}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Секунду…' : mode === 'register' ? 'Создать аккаунт' : 'Войти'}</Button>
      <button type="button" className="h-11 w-full text-sm text-muted-foreground underline-offset-2 hover:underline"
        onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(null); }}>
        {mode === 'register' ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Создать'}
      </button>
    </form>
  );
}

export function LoginScreen() {
  const [q] = useSearchParams();
  const navigate = useNavigate();
  const next = q.get('next');
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/more';
  return (
    <div className="max-w-md space-y-4">
      <TopBar title="Аккаунт" back />
      <AuthForm title="Аккаунт нужен для оплаты и синхронизации между телефоном и компьютером. Расчёты работают и без него." onDone={() => navigate(safeNext, { replace: true })} />
    </div>
  );
}
