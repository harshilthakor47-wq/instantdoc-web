import { useState, useRef, useCallback } from 'react';
import { UploadCloud, FileImage, FileText, Loader2, Sparkles } from 'lucide-react';
import { validateFile, ALLOWED_EXTENSIONS } from '@/lib/fileValidation';
import ErrorBanner from '@/components/ErrorBanner';

interface UploadZoneProps {
  onFiles: (files: File[]) => void;
  isProcessing: boolean;
  processingFile: string | null;
  error: string | null;
  canProcess?: boolean;
  onRetry?: () => void;
}

export default function UploadZone({ onFiles, isProcessing, processingFile, error, canProcess = true, onRetry }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setLocalError(null);

      const validated: File[] = [];
      for (const file of Array.from(fileList)) {
        const result = await validateFile(file);
        if (!result.ok) {
          setLocalError(result.error);
          continue;
        }
        const sanitized = new File([file], result.sanitizedFileName, { type: file.type });
        validated.push(sanitized);
      }

      if (validated.length > 0) {
        onFiles(validated);
      }
    },
    [onFiles]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const displayError = localError || error;

  return (
    <div className="w-full">
      <div
        onClick={() => !isProcessing && canProcess && inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 px-6 py-14 transition-all duration-300 ${
          !canProcess
            ? 'border-slate-200 bg-slate-50 cursor-not-allowed opacity-60 dark:border-slate-800 dark:bg-slate-900'
            : isDragging
              ? 'border-indigo-500 bg-indigo-50/40 scale-[1.01] dark:border-indigo-400 dark:bg-indigo-950/20'
              : isProcessing
                ? 'border-slate-200 bg-slate-50 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900'
                : 'border-slate-200 bg-white shadow-sm hover:border-indigo-500 hover:bg-indigo-50/30 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20'
        }`}
      >
        {/* Subtle gradient glow on hover */}
        <div className="pointer-events-none absolute -top-1/2 left-1/2 h-full w-[80%] -translate-x-1/2 rounded-full bg-gradient-to-b from-indigo-200/0 to-indigo-200/0 transition-all duration-500 group-hover:from-indigo-200/20 dark:group-hover:from-indigo-500/10" />

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALLOWED_EXTENSIONS.join(',')}
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {isProcessing ? (
          <>
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400" />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-700 dark:text-slate-200">
              Processing{processingFile ? `: ${processingFile}` : '...'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Extracting invoice data with DocuPlus AI</p>
          </>
        ) : (
          <>
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl transition-all duration-300 group-hover:-translate-y-1 group-hover:scale-110 ${
                isDragging
                  ? 'bg-gradient-to-br from-indigo-500 to-blue-600 shadow-lg shadow-indigo-500/30'
                  : 'bg-slate-100 group-hover:bg-gradient-to-br group-hover:from-indigo-500 group-hover:to-blue-600 group-hover:shadow-lg group-hover:shadow-indigo-500/20 dark:bg-slate-800 dark:group-hover:from-indigo-500 dark:group-hover:to-blue-600'
              }`}
            >
              <UploadCloud
                className={`h-8 w-8 transition-colors duration-300 ${
                  isDragging
                    ? 'text-white'
                    : 'text-slate-400 group-hover:text-white dark:text-slate-500 dark:group-hover:text-white'
                }`}
              />
            </div>
            <p className="mt-4 text-base font-semibold text-slate-700 dark:text-slate-200">
              {isDragging ? 'Drop your invoices here' : 'Drag & drop invoice files here'}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              or <span className="font-medium text-indigo-600 dark:text-indigo-400">browse</span> from your computer
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FileImage className="h-3.5 w-3.5" /> PNG / JPG
              </span>
              <span className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FileText className="h-3.5 w-3.5" /> PDF
              </span>
              <span className="flex items-center gap-1.5 rounded-lg bg-indigo-100 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                <Sparkles className="h-3 w-3" /> AI-Powered
              </span>
            </div>
          </>
        )}
      </div>

      {displayError && (
        <ErrorBanner message={displayError} onRetry={onRetry} />
      )}
    </div>
  );
}
