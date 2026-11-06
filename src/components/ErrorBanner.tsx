import { AlertCircle, RotateCw } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  variant?: 'amber' | 'red';
}

export default function ErrorBanner({ message, onRetry, variant = 'amber' }: ErrorBannerProps) {
  const styles =
    variant === 'red'
      ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-300'
      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200';
  const iconColor = variant === 'red' ? 'text-red-500 dark:text-red-400' : 'text-amber-600 dark:text-amber-400';

  return (
    <div className={`mt-3 flex items-start gap-2.5 rounded-xl border px-4 py-3 ${styles}`}>
      <AlertCircle className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${iconColor}`} />
      <p className="flex-1 text-sm">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all active:scale-95 hover:opacity-80"
          style={{
            background: variant === 'red' ? 'rgba(239,68,68,0.1)' : 'rgba(217,119,6,0.1)',
          }}
        >
          <RotateCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
