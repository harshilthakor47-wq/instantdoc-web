import { useState, useRef, useCallback, useEffect } from 'react';
import {
  UploadCloud,
  FileImage,
  FileText,
  Loader2,
  Copy,
  Check,
  Download,
  CalendarClock,
  FileType2,
  Languages,
  FileDown,
  X,
  Eye,
  Trash2,
  ZoomIn,
  ZoomOut,
  FileType,
  Clipboard,
  Info,
} from 'lucide-react';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { transcribeGujaratiText, extractDatesAndEvents, translateLegalText, DateEventEntry, TranslationMode } from '@/lib/gemini';
import { UserProfile, decrementUserCredit } from '@/lib/supabase';
import { validateFile, ALLOWED_EXTENSIONS } from '@/lib/fileValidation';
import { getErrorMessage, handleError } from '@/utils/errorHandler';
import ErrorBanner from '@/components/ErrorBanner';
import { useProcessingLock } from '@/lib/processingLock';

const ACCEPTED_EXTS = ['.png', '.jpg', '.jpeg', '.pdf'];

interface AdvocateOCRProps {
  profile: UserProfile | null;
  canProcess: boolean;
  guardMessage: string | null;
  onCreditUsed: () => void;
}

type ActionMode = 'transcribe' | 'dates' | 'translate' | null;

const TRANSLATION_OPTIONS: { value: TranslationMode; label: string; short: string }[] = [
  { value: 'none', label: 'Original Text (As-Is)', short: 'Original' },
  { value: 'gu-to-en', label: 'Gujarati → English', short: 'GU → EN' },
  { value: 'en-to-gu', label: 'English → Gujarati', short: 'EN → GU' },
];

function loadHtml2Pdf(): Promise<any> {
  return import('html2pdf.js');
}

export default function AdvocateOCR({ profile, canProcess, guardMessage, onCreditUsed }: AdvocateOCRProps) {
  const { state: lockState, tryStart, stop } = useProcessingLock();
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState<ActionMode>(null);
  const [error, setError] = useState<string | null>(null);
  const [originalText, setOriginalText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [translationMode, setTranslationMode] = useState<TranslationMode>('none');
  const [copied, setCopied] = useState(false);
  const [copiedPm, setCopiedPm] = useState(false);
  const [pmTipOpen, setPmTipOpen] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const lastActionRef = useRef<(() => Promise<void>) | null>(null);
  const [viewTab, setViewTab] = useState<'original' | 'translated'>('original');
  const [dateEvents, setDateEvents] = useState<DateEventEntry[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const pdfContainerRef = useRef<HTMLDivElement>(null);
  const fileObjectUrlRef = useRef<string | null>(null);

  const isPdf = file?.type === 'application/pdf' ||
    file?.name.toLowerCase().endsWith('.pdf');

  const getFileObjectUrl = useCallback(() => {
    if (!file) return null;
    if (!fileObjectUrlRef.current) {
      fileObjectUrlRef.current = URL.createObjectURL(file);
    }
    return fileObjectUrlRef.current;
  }, [file]);

  // Esc to close modal
  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [previewOpen]);

  const openPreview = () => {
    if (!file) return;
    setZoom(1);
    setPreviewOpen(true);
  };

  const closePreview = () => {
    setPreviewOpen(false);
    setZoom(1);
  };

  const handleFileSelect = useCallback(async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    for (const candidate of Array.from(fileList)) {
      const result = await validateFile(candidate);
      if (!result.ok) {
        setError(result.error);
        continue;
      }
      const valid = new File([candidate], result.sanitizedFileName, { type: candidate.type });
      setFile(valid);
      setOriginalText('');
      setTranslatedText('');
      setDateEvents([]);
      if (valid.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => setFilePreview(reader.result as string);
        reader.readAsDataURL(valid);
      } else {
        setFilePreview(null);
      }
      break;
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      handleFileSelect(e.dataTransfer.files);
    },
    [handleFileSelect]
  );

  const removeFile = () => {
    if (fileObjectUrlRef.current) {
      URL.revokeObjectURL(fileObjectUrlRef.current);
      fileObjectUrlRef.current = null;
    }
    setFile(null);
    setFilePreview(null);
    setOriginalText('');
    setTranslatedText('');
    setDateEvents([]);
    setError(null);
    setPreviewOpen(false);
  };

  const handleTranscribe = async () => {
    if (!file) {
      setError('Please upload a document first.');
      return;
    }
    if (!canProcess) {
      setError(guardMessage || 'Please log in to extract documents.');
      return;
    }
    setError(null);
    setRetryable(false);
    if (!tryStart('Text Extraction (Drafting)', 'advocate')) return;
    setLoading('transcribe');
    lastActionRef.current = handleTranscribe;
    try {
      const text = await transcribeGujaratiText(file);
      setOriginalText(text);
      setTranslatedText('');
      setViewTab('original');

      if (profile && profile.role !== 'ADMIN') {
        const newCredits = await decrementUserCredit();
        if (newCredits !== null) {
          onCreditUsed();
        }
      }

      if (translationMode !== 'none') {
        setLoading('translate');
        try {
          const translated = await translateLegalText(text, translationMode);
          setTranslatedText(translated);
          setViewTab('translated');
        } catch (err) {
          const handled = handleError(err);
          setError(`Transcription succeeded, but translation failed: ${handled.message}`);
          setRetryable(false);
        }
      }
    } catch (err) {
      const handled = handleError(err);
      setError(handled.message);
      setRetryable(handled.retryable);
    } finally {
      setLoading(null);
      stop();
    }
  };

  const handleTranslate = async () => {
    if (!originalText) {
      setError('Please extract the text first before translating.');
      return;
    }
    if (translationMode === 'none') {
      setError('Please select a translation direction.');
      return;
    }
    setError(null);
    setRetryable(false);
    if (!tryStart('Translation (Drafting)', 'advocate')) return;
    setLoading('translate');
    lastActionRef.current = handleTranslate;
    try {
      const translated = await translateLegalText(originalText, translationMode);
      setTranslatedText(translated);
      setViewTab('translated');
    } catch (err) {
      const handled = handleError(err);
      setError(handled.message);
      setRetryable(handled.retryable);
    } finally {
      setLoading(null);
      stop();
    }
  };

  const handleExtractDates = async () => {
    if (!file) {
      setError('Please upload a document first.');
      return;
    }
    if (!canProcess) {
      setError(guardMessage || 'Please log in to extract documents.');
      return;
    }
    setError(null);
    setRetryable(false);
    if (!tryStart('Date Extraction (Drafting)', 'advocate')) return;
    setLoading('dates');
    lastActionRef.current = handleExtractDates;
    try {
      const entries = await extractDatesAndEvents(file);
      setDateEvents(entries);
      if (profile && profile.role !== 'ADMIN') {
        await decrementUserCredit();
        onCreditUsed();
      }
      if (entries.length === 0) {
        setError('No dates or events were found in this document.');
      }
    } catch (err) {
      const handled = handleError(err);
      setError(handled.message);
      setRetryable(handled.retryable);
    } finally {
      setLoading(null);
      stop();
    }
  };

  const handleCopy = async () => {
    const textToCopy = viewTab === 'translated' && translatedText ? translatedText : originalText;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Failed to copy to clipboard. Please try selecting and copying manually.');
      setRetryable(false);
    }
  };

  const handleDownloadDocx = async () => {
    const content =
      viewTab === 'translated' && translatedText ? translatedText : originalText;
    if (!content) return;

    const paragraphs = content.split(/\n/).map(
      (line) =>
        new Paragraph({
          children: [new TextRun({ text: line, font: 'Noto Sans Gujarati', size: 24 })],
          spacing: { after: 200, line: 360 },
        })
    );

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 },
            },
          },
          children: paragraphs,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = file?.name.replace(/\.[^.]+$/, '') || 'transcription';
    const suffix = viewTab === 'translated' ? '_translated' : '';
    a.download = `${baseName}${suffix}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    const content =
      viewTab === 'translated' && translatedText ? translatedText : originalText;
    if (!content) return;

    const el = pdfContainerRef.current;
    if (!el) return;
    el.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.style.cssText =
      'padding:48px;font-family:\'Noto Sans Gujarati\',\'Shruti\',\'Inter\',sans-serif;color:#1e293b;font-size:14px;line-height:1.8;width:794px;';

    const heading = document.createElement('div');
    heading.textContent =
      viewTab === 'translated' ? 'Translated Legal Text' : 'Extracted Legal Text';
    heading.style.cssText =
      'font-size:18px;font-weight:600;margin-bottom:16px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:10px;';
    wrapper.appendChild(heading);

    content.split(/\n/).forEach((line) => {
      const p = document.createElement('div');
      p.textContent = line || ' ';
      p.style.cssText = 'margin:0 0 10px 0;white-space:pre-wrap;word-wrap:break-word;';
      wrapper.appendChild(p);
    });

    el.appendChild(wrapper);

    try {
      const html2pdf = await loadHtml2Pdf();
      const baseName = file?.name.replace(/\.[^.]+$/, '') || 'transcription';
      const suffix = viewTab === 'translated' ? '_translated' : '';
      await html2pdf.default().set({
        margin: [10, 10, 10, 10],
        filename: `${baseName}${suffix}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
      }).from(wrapper).save();
    } catch (err) {
      setError(getErrorMessage(err));
      setRetryable(false);
    } finally {
      el.innerHTML = '';
    }
  };

  const handleDownloadRtf = () => {
    const content =
      viewTab === 'translated' && translatedText ? translatedText : originalText;
    if (!content) return;

    const paragraphs = content.split(/\n/);
    const escapeRtf = (text: string): string =>
      text
        .replace(/\\/g, '\\\\')
        .replace(/\{/g, '\\{')
        .replace(/\}/g, '\\}');

    const rtfParagraphs = paragraphs
      .map((line) => {
        const escaped = escapeRtf(line || ' ');
        return `{\\pard \\qj \\fi720 \\sl480 \\slmult1 ${escaped}\\par}`;
      })
      .join('\n');

    const rtf = `{\\rtf1\\ansi\\ansicpg1252\\deff0
{\\fonttbl{\\f0\\fnil\\fcharset0 Noto Sans Gujarati;}{\\f1\\fnil\\fcharset0 Times New Roman;}}
{\\info{\\margl2160}{\\margr1440}{\\margt1440}{\\margb1440}}
\\paperw12240\\paperh15840
\\f0\\fs24
${rtfParagraphs}
}`;

    const blob = new Blob([rtf], { type: 'application/rtf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = file?.name.replace(/\.[^.]+$/, '') || 'transcription';
    const suffix = viewTab === 'translated' ? '_translated' : '';
    a.download = `${baseName}${suffix}_pagemaker.rtf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyForPageMaker = async () => {
    const content =
      viewTab === 'translated' && translatedText ? translatedText : originalText;
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPm(true);
      setTimeout(() => setCopiedPm(false), 2000);
    } catch {
      setError('Failed to copy to clipboard. Please try selecting and copying manually.');
    }
  };

  const showTranslatedView = translatedText && translationMode !== 'none';
  const currentText = viewTab === 'translated' && translatedText ? translatedText : originalText;
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-5">
      {/* Hidden PDF render container */}
      <div ref={pdfContainerRef} className="hidden" aria-hidden />

      {/* Upload zone */}
      <div
        onClick={() => !loading && !file && inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        className={`group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 px-6 py-10 transition-all duration-300 ${
          file ? 'border-slate-200 bg-slate-50/40 cursor-default dark:border-slate-800 dark:bg-slate-900/40' : ''
        } ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/40 scale-[1.01] dark:border-indigo-400 dark:bg-indigo-950/20'
            : loading
              ? 'border-slate-200 bg-slate-50 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900'
              : 'border-slate-200 bg-white shadow-sm hover:border-indigo-500 hover:bg-indigo-50/30 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(',')}
          className="hidden"
          onChange={(e) => {
            handleFileSelect(e.target.files);
            e.target.value = '';
          }}
        />
        {loading ? (
          <>
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
              <Loader2 className="h-7 w-7 animate-spin text-slate-700 dark:text-slate-200" />
            </div>
            <p className="mt-3.5 text-sm font-medium text-slate-700 dark:text-slate-200">
              {loading === 'transcribe' && 'Extracting text from all pages...'}
              {loading === 'translate' && 'Translating legal text...'}
              {loading === 'dates' && 'Extracting dates & events...'}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-400">Processed by DocuPlus AI</p>
          </>
        ) : !file ? (
          <>
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl transition-all duration-300 group-hover:-translate-y-1 group-hover:scale-110 ${
                isDragging ? 'bg-gradient-to-br from-indigo-500 to-blue-600 shadow-lg shadow-indigo-500/30' : 'bg-slate-100 group-hover:bg-gradient-to-br group-hover:from-indigo-500 group-hover:to-blue-600 group-hover:shadow-lg group-hover:shadow-indigo-500/20 dark:bg-slate-800 dark:group-hover:from-indigo-500 dark:group-hover:to-blue-600'
              }`}
            >
              <UploadCloud
                className={`h-7 w-7 transition-colors duration-300 ${
                  isDragging ? 'text-white' : 'text-slate-500 group-hover:text-white dark:text-slate-500 dark:group-hover:text-white'
                }`}
              />
            </div>
            <p className="mt-3.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              {isDragging ? 'Drop your legal document here' : 'Drag & drop a legal document'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              or <span className="font-medium text-indigo-600 dark:text-indigo-400">browse</span> from your computer
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FileImage className="h-3 w-3" /> PNG / JPG
              </span>
              <span className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FileText className="h-3 w-3" /> PDF (multi-page)
              </span>
              <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">Max 60MB</span>
            </div>
          </>
        ) : (
          /* Inline preview card */
          <div className="flex w-full max-w-md items-center gap-4 rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900/60">
            <button
              type="button"
              onClick={openPreview}
              className="group/thumb relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 transition-all hover:ring-2 hover:ring-slate-400 hover:ring-offset-1 dark:bg-slate-800 dark:hover:ring-slate-600 dark:ring-offset-slate-950"
              aria-label="Preview document"
            >
              {filePreview ? (
                <img
                  src={filePreview}
                  alt={file.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <FileText className="h-7 w-7 text-slate-500 dark:text-slate-500" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-slate-900/40 opacity-0 transition-opacity group-hover/thumb:opacity-100">
                <Eye className="h-5 w-5 text-white" />
              </span>
            </button>
            <button
              type="button"
              onClick={openPreview}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-sm font-semibold text-slate-700 transition-colors group-hover/thumb:text-slate-900 dark:text-slate-200 dark:group-hover/thumb:text-slate-50">
                {file.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">{formatFileSize(file.size)}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-500">
                <Eye className="h-3 w-3" /> Click to preview
              </p>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                removeFile();
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-all hover:bg-red-50 hover:text-red-600 active:scale-95 dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-red-950 dark:hover:text-red-400"
              aria-label="Remove file"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={retryable && lastActionRef.current ? () => lastActionRef.current?.() : undefined}
        />
      )}

      {/* Translation mode segmented selector */}
      <div className="flex items-center gap-2.5">
        <Languages className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-500" />
        <div className="flex flex-1 flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {TRANSLATION_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setTranslationMode(opt.value)}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                translationMode === opt.value
                  ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
              }`}
            >
              {opt.short}
            </button>
          ))}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2.5">
        <button
          onClick={handleTranscribe}
          disabled={!file || !!loading || lockState.isProcessing}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
            lockState.isProcessing && !loading
              ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
              : !file || loading
                ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                : 'bg-slate-800 text-white shadow-sm hover:bg-slate-900 active:scale-95 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600'
          }`}
        >
          <FileType2 className="h-4 w-4" />
          {lockState.isProcessing && !loading ? 'Another document is processing...' : 'Extract Text'}
        </button>
        {originalText && translationMode !== 'none' && !translatedText && !loading && !lockState.isProcessing && (
          <button
            onClick={handleTranslate}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-slate-400 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
          >
            <Languages className="h-4 w-4" />
            Translate
          </button>
        )}
        <button
          onClick={handleExtractDates}
          disabled={!file || !!loading || lockState.isProcessing}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-all ${
            lockState.isProcessing && !loading
              ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
              : !file || loading
                ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                : 'border-slate-300 bg-white text-slate-700 shadow-sm hover:border-slate-400 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600'
          }`}
        >
          <CalendarClock className="h-4 w-4" />
          {lockState.isProcessing && !loading ? 'Another document is processing...' : 'Extract Dates & Events'}
        </button>
      </div>

      {/* Result container */}
      {originalText && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-100">Extracted Text</h3>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={handleCopy}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                  copied
                    ? 'bg-green-500 text-white dark:bg-green-600 dark:text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                onClick={handleDownloadDocx}
                className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-slate-900 active:scale-95 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600"
              >
                <Download className="h-3.5 w-3.5" />
                Word (.docx)
              </button>
              <button
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:border-slate-400 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF (.pdf)
              </button>
              <button
                onClick={handleDownloadRtf}
                className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition-all hover:border-amber-400 hover:bg-amber-100 active:scale-95 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-400 dark:hover:border-amber-600 dark:hover:bg-amber-900/50"
              >
                <FileType className="h-3.5 w-3.5" />
                PageMaker (.rtf)
              </button>
              <button
                onClick={handleCopyForPageMaker}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                  copiedPm
                    ? 'bg-green-500 text-white dark:bg-green-600 dark:text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {copiedPm ? <Check className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />}
                {copiedPm ? 'Copied' : 'Copy for PM'}
              </button>
              <div className="relative">
                <button
                  onClick={() => setPmTipOpen(!pmTipOpen)}
                  onBlur={() => setTimeout(() => setPmTipOpen(false), 200)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                  aria-label="PageMaker instructions"
                >
                  <Info className="h-4 w-4" />
                </button>
                {pmTipOpen && (
                  <div className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-600 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <p className="font-semibold text-slate-700 dark:text-slate-100">PageMaker Instructions</p>
                    <p className="mt-1">
                      In PageMaker: Go to <strong>File → Place</strong> (Ctrl + D) and select
                      the downloaded file, or click inside your text frame and press
                      <strong> Ctrl + V</strong> to paste the copied text directly.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {showTranslatedView && (
            <div className="flex border-b border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setViewTab('original')}
                className={`flex-1 px-4 py-2 text-xs font-semibold transition-colors ${
                  viewTab === 'original'
                    ? 'border-b-2 border-slate-800 text-slate-800 dark:border-slate-100 dark:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                }`}
              >
                Original
              </button>
              <button
                onClick={() => setViewTab('translated')}
                className={`flex-1 px-4 py-2 text-xs font-semibold transition-colors ${
                  viewTab === 'translated'
                    ? 'border-b-2 border-slate-800 text-slate-800 dark:border-slate-100 dark:text-slate-100'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                }`}
              >
                Translated
              </button>
            </div>
          )}

          <textarea
            value={currentText}
            onChange={(e) => {
              if (viewTab === 'translated') {
                setTranslatedText(e.target.value);
              } else {
                setOriginalText(e.target.value);
              }
            }}
            dir="auto"
            className="font-gujarati h-80 w-full resize-y border-0 px-4 py-3 text-[15px] leading-relaxed text-slate-800 outline-none focus:ring-2 focus:ring-slate-100 dark:text-slate-100 dark:focus:ring-slate-800"
            placeholder="Text will appear here..."
          />
        </div>
      )}

      {/* Dates & events table */}
      {dateEvents.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
              <CalendarClock className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              Dates & Events
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/80">
                  <th className="min-w-[140px] px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-500">
                    Date
                  </th>
                  <th className="min-w-[220px] px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-500">
                    Event
                  </th>
                  <th className="min-w-[220px] px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-500">
                    Remarks
                  </th>
                </tr>
              </thead>
              <tbody>
                {dateEvents.map((entry, i) => (
                  <tr key={i} className="border-b border-slate-100 transition-colors hover:bg-slate-50/50 dark:border-slate-800 dark:hover:bg-slate-900/50">
                    <td className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200" dir="auto">
                      {entry.date || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200" dir="auto">
                      {entry.event || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-slate-500 dark:text-slate-500" dir="auto">
                      {entry.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full-screen preview modal */}
      {previewOpen && file && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm"
          onClick={closePreview}
        >
          {/* Modal header */}
          <div
            className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900 px-4 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-center gap-2.5 text-white">
              {isPdf ? (
                <FileText className="h-5 w-5 shrink-0 text-slate-300" />
              ) : (
                <FileImage className="h-5 w-5 shrink-0 text-slate-300" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{file.name}</p>
                <p className="text-xs text-slate-400">{formatFileSize(file.size)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!isPdf && (
                <div className="mr-1 flex items-center gap-1 rounded-lg bg-white/10 p-1">
                  <button
                    onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                    className="flex h-7 w-7 items-center justify-center rounded text-white transition-colors hover:bg-white/20"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center text-xs font-medium text-slate-200">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                    className="flex h-7 w-7 items-center justify-center rounded text-white transition-colors hover:bg-white/20"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>
              )}
              <button
                onClick={() => {
                  removeFile();
                }}
                className="flex items-center gap-1.5 rounded-lg bg-red-500/90 px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-red-500 active:scale-95"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove File
              </button>
              <button
                onClick={closePreview}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white transition-all hover:bg-white/20 active:scale-95"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Modal body */}
          <div
            className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8"
            onClick={closePreview}
          >
            {isPdf ? (
              <iframe
                src={getFileObjectUrl() || undefined}
                title={file.name}
                className="h-full w-full max-w-5xl rounded-lg bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <img
                src={filePreview || getFileObjectUrl() || undefined}
                alt={file.name}
                style={{ transform: `scale(${zoom})` }}
                className="max-h-full max-w-full origin-center rounded-lg bg-white shadow-2xl transition-transform duration-200"
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
