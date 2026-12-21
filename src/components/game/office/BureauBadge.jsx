import React from 'react';

export default function BureauBadge({ label, className = 'td-office-bureau' }) {
  return (
    <p className={className}>
      <svg viewBox="0 0 40 40" fill="currentColor" aria-hidden="true">
        <circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M12 15 15 7.8q.5-1.3 2-.9l4 1 3.3-.8q1.3-.4 1.8 1l2 6.9q-8-1.3-16 0Z" />
        <path d="M6 18q14-4.2 28 0-12 2.8-28 0Zm8.2 2.4h11.6l-1.1 4-4.7 4.3-4.7-4.3Z" />
        <path d="m8.5 30.4 5.4-3.1-3.2-4.7 3.1.9L19 34l-10.5-3.6Zm23 0-5.4-3.1 3.2-4.7-3.1.9L21 34l10.5-3.6Z" />
      </svg>
      <span>{label}</span>
    </p>
  );
}
