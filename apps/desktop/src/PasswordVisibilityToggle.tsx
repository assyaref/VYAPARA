import React from 'react';

type PasswordVisibilityToggleProps = {
  visible: boolean;
  onToggle: () => void;
  className?: string;
};

const PasswordVisibilityToggle: React.FC<PasswordVisibilityToggleProps> = ({ visible, onToggle, className = '' }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
    aria-pressed={visible}
    title={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
    className={className}
  >
    {visible ? (
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3l18 18" />
        <path d="M10.6 10.6a2 2 0 002.8 2.8" />
        <path d="M9.9 5.2A10.7 10.7 0 0112 5c6.5 0 10 7 10 7a16 16 0 01-3 3.8M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10.5 10.5 0 004.1-.8" />
      </svg>
    ) : (
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    )}
  </button>
);

export default PasswordVisibilityToggle;
