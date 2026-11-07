import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Wand2,
  FileText,
  Loader2,
  Download,
  Printer,
  Copy,
  Check,
  Languages,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel } from 'docx';
import type { LegalTemplate } from '@/lib/templates';
import { generateLegalDraft, autoFillFields } from '@/lib/legalDraft';
import { useProcessingLock } from '@/lib/processingLock';
import { UserProfile, decrementUserCredit } from '@/lib/supabase';

interface DraftWorkspaceProps {
  template: LegalTemplate;
  onClose: () => void;
  profile: UserProfile | null;
  canProcess: boolean;
  guardMessage: string | null;
  onCreditUsed: () => void;
}

export default function DraftWorkspace({ template, onClose, profile, canProcess, guardMessage, onCreditUsed }: DraftWorkspaceProps) {
  const { state: lockState, tryStart, stop } = useProcessingLock();
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [roughNotes, setRoughNotes] = useState('');
  const [fillingAI, setFillingAI] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState('');
  const [language, setLanguage] = useState<'en' | 'gu'>('en');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }, []);

  const handleFieldChange = (key: string, value: string) => {
    setFieldValues((prev) => ({ ...prev, [key]: value }));
  };

  const handleAutoFill = async () => {
    if (!roughNotes.trim()) return;
    if (!tryStart(`Auto-Fill: ${template.title}`, 'templates')) return;
    setFillingAI(true);
    setError(null);
    try {
      const filled = await autoFillFields(template, roughNotes);
      setFieldValues((prev) => {
        const merged = { ...prev };
        for (const [k, v] of Object.entries(filled)) {
          if (v) merged[k] = v;
        }
        return merged;
      });
      showToast('Fields auto-filled from notes');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract fields');
    } finally {
      setFillingAI(false);
      stop();
    }
  };

  const handleGenerate = async () => {
    if (!canProcess) {
      setError(guardMessage || 'Please log in to generate drafts.');
      return;
    }
    if (!tryStart(`Draft: ${template.title}`, 'templates')) return;
    setGenerating(true);
    setError(null);
    setDraft('');
    try {
      const result = await generateLegalDraft(template, fieldValues, language);
      setDraft(result);
      if (profile && profile.role !== 'ADMIN') {
        const newCredits = await decrementUserCredit();
        if (newCredits !== null) {
          onCreditUsed();
        }
      }
      showToast('Legal draft generated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate draft');
    } finally {
      setGenerating(false);
      stop();
    }
  };

  const handleCopy = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      showToast('Copied to clipboard');
    } catch {
      showToast('Copy failed — try selecting text manually');
    }
  };

  const handleDownloadDocx = async () => {
    if (!draft) return;
    const paragraphs = draft.split('\n').map(
      (line) =>
        new Paragraph({
          alignment: line.startsWith('IN THE COURT') || line.startsWith('PRAYER') || line.startsWith('VERIFICATION')
            ? AlignmentType.CENTER
            : AlignmentType.JUSTIFIED,
          children: [new TextRun({ text: line, bold: line.startsWith('IN THE COURT') || line.startsWith('PRAYER') || line.startsWith('VERIFICATION') || line.startsWith('MOST RESPECTFULLY') })],
          spacing: { after: 200 },
        })
    );

    const doc = new Document({
      sections: [{ properties: {}, children: paragraphs }],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${template.title.replace(/[^a-zA-Z0-9]/g, '_')}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Word document downloaded');
  };

  const handlePrint = () => {
    if (!draft) return;
    const printWin = window.open('', '_blank');
    if (!printWin) return;
    printWin.document.write(`<html><head><title>${template.title}</title><style>
      body{font-family:'Times New Roman',serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.8;color:#000;}
      h1,h2{text-align:center;}
      @media print{body{margin:20mm;}}
    </style></head><body><pre style="white-space:pre-wrap;font-family:'Times New Roman',serif;">${draft.replace(/</g, '&lt;')}</pre></body></html>`);
    printWin.document.close();
    printWin.print();
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const categoryBadgeColor: Record<string, string> = {
    court: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
    notice: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    affidavit: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400',
    property: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 backdrop-blur-sm dark:bg-black/80">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${categoryBadgeColor[template.category]}`}>
            {template.categoryLabel}
          </span>
          <h2 className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{template.title}</h2>
        </div>
        <button
          onClick={onClose}
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Split content */}
      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left: Form */}
        <div className="flex flex-col overflow-y-auto border-r border-slate-200 bg-white p-5 lg:w-[42%] dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Draft Details
            </h3>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Fill in the fields or paste rough notes and let AI auto-fill.
            </p>
          </div>

          {/* AI Quick Paste */}
          <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900/40 dark:bg-blue-900/10">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
              <Sparkles className="h-3.5 w-3.5" />
              AI Quick Paste / Voice Notes
            </label>
            <textarea
              value={roughNotes}
              onChange={(e) => setRoughNotes(e.target.value)}
              placeholder="Paste rough WhatsApp notes or voice transcription from your client here..."
              rows={3}
              className="mt-2 w-full resize-y rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-blue-900/40 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-600"
            />
            <button
              onClick={handleAutoFill}
              disabled={fillingAI || !roughNotes.trim() || lockState.isProcessing}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white transition-all duration-200 hover:bg-blue-700 hover:scale-[1.01] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
            >
              {fillingAI ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Extracting...
                </>
              ) : lockState.isProcessing ? (
                'Another document is processing...'
              ) : (
                <>
                  <Wand2 className="h-3.5 w-3.5" /> Auto-Fill Fields
                </>
              )}
            </button>
          </div>

          {/* Dynamic fields */}
          <div className="space-y-3.5">
            {template.fields.map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {field.label}
                  {field.required && <span className="ml-0.5 text-red-500">*</span>}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    value={fieldValues[field.key] || ''}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    rows={3}
                    className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-600"
                  />
                ) : (
                  <input
                    type="text"
                    value={fieldValues[field.key] || ''}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-600"
                  />
                )}
              </div>
            ))}
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-300">
              {error}
            </div>
          )}

          {guardMessage && !canProcess && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{guardMessage}</span>
            </div>
          )}

          <button
            onClick={handleGenerate}
            disabled={generating || lockState.isProcessing || !canProcess}
            className="dp-shimmer-btn mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-slate-900 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 dark:bg-slate-700 dark:hover:bg-slate-600"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generating Draft...
              </>
            ) : lockState.isProcessing ? (
              'Another document is processing...'
            ) : (
              <>
                <FileText className="h-4 w-4" /> Generate Legal Draft
              </>
            )}
          </button>
        </div>

        {/* Right: Preview */}
        <div className="flex flex-1 flex-col overflow-hidden bg-slate-100 dark:bg-slate-950">
          {/* Action bar */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Preview</span>
              {/* Language toggle */}
              <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  onClick={() => setLanguage('en')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition-all ${
                    language === 'en'
                      ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-500'
                  }`}
                >
                  English
                </button>
                <button
                  onClick={() => setLanguage('gu')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition-all ${
                    language === 'gu'
                      ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-500'
                  }`}
                >
                  ગુજરાતી
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopy}
                disabled={!draft}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-all hover:border-slate-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {toast === 'Copied to clipboard' ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </button>
              <button
                onClick={handleDownloadDocx}
                disabled={!draft}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-all hover:border-slate-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <Download className="h-3.5 w-3.5" />
                Word
              </button>
              <button
                onClick={handlePrint}
                disabled={!draft}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-blue-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </button>
            </div>
          </div>

          {/* Document area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            {generating ? (
              <div className="mx-auto max-w-2xl space-y-3">
                <div className="h-6 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="mt-6 h-6 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ) : draft ? (
              <div className="mx-auto max-w-2xl rounded-lg bg-white p-8 shadow-lg dark:bg-slate-900 sm:p-12">
                <pre
                  className="font-gujarati whitespace-pre-wrap text-sm leading-relaxed text-slate-900 dark:text-slate-100"
                  style={{ fontFamily: "'Times New Roman', serif" }}
                  dir={language === 'gu' ? 'auto' : 'ltr'}
                >
                  {draft}
                </pre>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800">
                  <FileText className="h-8 w-8 text-slate-400 dark:text-slate-600" />
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
                  Your draft preview will appear here
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-400 dark:text-slate-500">
                  Fill the form on the left and click "Generate Legal Draft" to create a court-ready document.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-xl dark:bg-slate-700">
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-400" />
            {toast}
          </span>
        </div>
      )}
    </div>
  );
}
