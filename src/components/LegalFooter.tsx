interface LegalFooterProps {
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

export default function LegalFooter({ onOpenPrivacy, onOpenTerms }: LegalFooterProps) {
  return (
    <footer className="mt-8 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
        <p className="text-xs text-slate-500 dark:text-slate-500">
          &copy; 2026 DocuPlus by InstantDoc &mdash; instantdoc.in (Beta)
        </p>
        <div className="flex items-center gap-4">
          <button
            onClick={onOpenPrivacy}
            className="text-xs font-medium text-slate-500 transition-colors hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400"
          >
            Privacy Policy
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <button
            onClick={onOpenTerms}
            className="text-xs font-medium text-slate-500 transition-colors hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400"
          >
            Terms of Service
          </button>
        </div>
      </div>
    </footer>
  );
}
