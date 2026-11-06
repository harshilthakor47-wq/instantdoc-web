import { Loader2, ArrowRight } from 'lucide-react';
import { useProcessingLock } from '@/lib/processingLock';

interface ProcessingBannerProps {
  onNavigate: () => void;
}

export default function ProcessingBanner({ onNavigate }: ProcessingBannerProps) {
  const { state } = useProcessingLock();

  if (!state.isProcessing) return null;

  return (
    <div className="fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 px-4">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-2xl dark:border-slate-700 dark:bg-slate-800">
        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-indigo-600 dark:text-indigo-400" />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Please wait: <span className="font-bold text-slate-800 dark:text-white">{state.activeTask}</span> is currently being generated. It will complete in a few moments.
        </p>
        <button
          onClick={onNavigate}
          className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-indigo-700 active:scale-95"
        >
          View active draft
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
