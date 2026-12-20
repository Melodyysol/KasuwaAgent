interface StatusBadgeProps {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'sky';
}

const TONE_CLASSES: Record<StatusBadgeProps['tone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-700/20',
  amber: 'bg-amber-50 text-amber-900 ring-amber-700/25',
  rose: 'bg-rose-50 text-rose-800 ring-rose-700/20',
  slate: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  sky: 'bg-sky-50 text-sky-800 ring-sky-700/20',
};

export function StatusBadge({ label, tone }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-semibold leading-4 ring-1 ring-inset ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
