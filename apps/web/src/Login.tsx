import { useState, type FormEvent } from 'react';
import { api } from './api';

type LoginResult = Awaited<ReturnType<typeof api.login>>;

export function Login({ onLoggedIn }: { onLoggedIn: (data: LoginResult) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onLoggedIn(await api.login(username.trim(), password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-vy-navy to-vy-blue px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl sm:p-8" aria-labelledby="login-title">
        <div className="mb-6 flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-11 w-11 rounded-xl" />
          <div>
            <h1 id="login-title" className="text-lg font-extrabold text-vy-navy">VYAPARA Owner</h1>
            <p className="text-xs text-vy-muted">Laporan toko dari mana saja</p>
          </div>
        </div>

        <label className="mb-1 block text-sm font-semibold" htmlFor="username">Username</label>
        <input
          id="username"
          autoComplete="username"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="mb-4 w-full rounded-lg border border-vy-border px-3 py-2.5 text-sm focus:border-vy-blue focus:outline-none"
        />

        <label className="mb-1 block text-sm font-semibold" htmlFor="password">Password</label>
        <div className="relative mb-2">
          <input
            id="password"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-vy-border px-3 py-2.5 pr-20 text-sm focus:border-vy-blue focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-2 my-auto h-8 rounded-md px-2 text-xs font-semibold text-vy-blue hover:bg-vy-light"
            aria-pressed={show}
          >
            {show ? 'Sembunyi' : 'Lihat'}
          </button>
        </div>

        {error && (
          <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-vy-bad">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-4 w-full rounded-lg bg-vy-navy py-2.5 text-sm font-bold text-white transition hover:bg-vy-blue disabled:opacity-60"
        >
          {busy ? 'Masuk…' : 'Masuk'}
        </button>
        <p className="mt-4 text-center text-xs text-vy-muted">Akun owner dibuat oleh admin VYAPARA.</p>
      </form>
    </main>
  );
}
