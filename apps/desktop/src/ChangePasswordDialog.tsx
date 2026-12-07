import React, { useState } from 'react';
import useAuth from './authStore';
import PasswordVisibilityToggle from './PasswordVisibilityToggle';

type Props = {
  /** When true the user must change the password before using the app: no cancel, no Escape. */
  forced?: boolean;
  onClose: () => void;
};

const inputCls =
  'w-full pl-3 pr-10 py-2.5 text-sm border border-vyapara-border rounded-lg focus:outline-none focus:ring-2 focus:ring-vyapara-blue focus:border-transparent';
const toggleCls =
  'absolute right-3 top-1/2 -translate-y-1/2 text-vyapara-secondary hover:text-vyapara-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-vyapara-blue rounded';

function PasswordField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={props.id} className="block text-xs font-semibold text-vyapara-text mb-1.5">
        {props.label}
      </label>
      <div className="relative">
        <input
          id={props.id}
          type={visible ? 'text' : 'password'}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          autoComplete={props.autoComplete}
          autoFocus={props.autoFocus}
          required
          className={inputCls}
        />
        <PasswordVisibilityToggle visible={visible} onToggle={() => setVisible((v) => !v)} className={toggleCls} />
      </div>
    </div>
  );
}

const ChangePasswordDialog: React.FC<Props> = ({ forced = false, onClose }) => {
  const changePassword = useAuth((state) => state.changePassword);
  const logout = useAuth((state) => state.logout);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next.length < 10) {
      setError('Kata sandi baru minimal 10 karakter');
      return;
    }
    if (next !== confirm) {
      setError('Konfirmasi kata sandi baru tidak cocok');
      return;
    }
    if (next === current) {
      setError('Kata sandi baru harus berbeda dari yang lama');
      return;
    }
    setSubmitting(true);
    const result = await changePassword(current, next);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 font-inter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !forced) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm px-6 py-6">
        <h2 id="change-password-title" className="text-lg font-bold text-vyapara-navy">
          Ganti Kata Sandi
        </h2>

        {done ? (
          <>
            <p className="text-sm text-vyapara-text mt-3">
              Kata sandi berhasil diganti. Sesi di perangkat lain telah dikeluarkan.
            </p>
            <button
              type="button"
              onClick={onClose}
              autoFocus
              className="mt-5 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0D47A1] to-[#1976D2] text-white text-sm font-semibold"
            >
              Selesai
            </button>
          </>
        ) : (
          <>
            <p className="text-xs text-vyapara-secondary mt-1 mb-4">
              {forced
                ? 'Akun Anda wajib mengganti kata sandi sebelum melanjutkan.'
                : 'Masukkan kata sandi saat ini, lalu kata sandi baru (min. 10 karakter).'}
            </p>

            {error && (
              <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <PasswordField id="cp-current" label="Kata Sandi Saat Ini" value={current} onChange={setCurrent}
                autoComplete="current-password" autoFocus />
              <PasswordField id="cp-next" label="Kata Sandi Baru" value={next} onChange={setNext}
                autoComplete="new-password" />
              <PasswordField id="cp-confirm" label="Ulangi Kata Sandi Baru" value={confirm} onChange={setConfirm}
                autoComplete="new-password" />

              <div className="flex gap-2 pt-1">
                {forced ? (
                  <button type="button" onClick={() => logout()}
                    className="flex-1 py-2.5 rounded-xl border border-vyapara-border text-sm font-medium text-vyapara-text hover:bg-gray-50">
                    Keluar
                  </button>
                ) : (
                  <button type="button" onClick={onClose}
                    className="flex-1 py-2.5 rounded-xl border border-vyapara-border text-sm font-medium text-vyapara-text hover:bg-gray-50">
                    Batal
                  </button>
                )}
                <button type="submit" disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#0D47A1] to-[#1976D2] text-white text-sm font-semibold disabled:opacity-60">
                  {submitting ? 'Menyimpan…' : 'Simpan'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default ChangePasswordDialog;
