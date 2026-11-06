import { useState, useRef, useCallback } from 'react';
import {
  UploadCloud,
  FileImage,
  FileText,
  Loader2,
  MapPin,
  Map,
  Building2,
  Ruler,
  LandPlot,
  Users,
  Hash,
  Download,
  ShieldAlert,
  TriangleAlert,
  ScrollText,
  X,
  Eye,
  Trash2,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  HeadingLevel,
  AlignmentType,
  WidthType,
  BorderStyle,
} from 'docx';
import {
  analyzeLandRecord,
  PropertySnapshot,
  MutationEntry,
  EncumbranceAlert,
  LandRecordAnalysis,
} from '@/lib/gemini';
import { UserProfile, decrementUserCredit } from '@/lib/supabase';
import { validateFile, ALLOWED_EXTENSIONS } from '@/lib/fileValidation';
import { handleError, getErrorMessage } from '@/utils/errorHandler';
import ErrorBanner from '@/components/ErrorBanner';
import { useProcessingLock } from '@/lib/processingLock';

const ACCEPTED_EXTS = ['.png', '.jpg', '.jpeg', '.pdf'];

interface LandRecordsProps {
  profile: UserProfile | null;
  canProcess: boolean;
  guardMessage: string | null;
  onCreditUsed: () => void;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isOldTenure(tenure?: string): boolean {
  if (!tenure) return false;
  const t = tenure.toLowerCase();
  return t.includes('જુની') || t.includes('જૂની') || t.includes('old');
}

function isNewTenure(tenure?: string): boolean {
  if (!tenure) return false;
  const t = tenure.toLowerCase();
  return t.includes('નવી') || t.includes('new');
}

export default function LandRecords({ profile, canProcess, guardMessage, onCreditUsed }: LandRecordsProps) {
  const { state: lockState, tryStart, stop } = useProcessingLock();
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<LandRecordAnalysis | null>(null);
  const [opinionText, setOpinionText] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [exported, setExported] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const lastActionRef = useRef<(() => Promise<void>) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileObjectUrlRef = useRef<string | null>(null);

  const isPdf = file?.type === 'application/pdf' || file?.name.toLowerCase().endsWith('.pdf');

  const getFileObjectUrl = useCallback(() => {
    if (!file) return null;
    if (!fileObjectUrlRef.current) {
      fileObjectUrlRef.current = URL.createObjectURL(file);
    }
    return fileObjectUrlRef.current;
  }, [file]);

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
      setAnalysis(null);
      setOpinionText('');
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
    setAnalysis(null);
    setOpinionText('');
    setError(null);
    setPreviewOpen(false);
  };

  const handleAnalyze = async () => {
    if (!file) {
      setError('Please upload a 7/12, Form 6, or Form 8-A document first.');
      return;
    }
    if (!canProcess) {
      setError(guardMessage || 'Please log in to analyze documents.');
      return;
    }
    setError(null);
    setRetryable(false);
    if (!tryStart('Title Search Analysis', 'land')) return;
    setLoading(true);
    lastActionRef.current = handleAnalyze;
    try {
      const result = await analyzeLandRecord(file);
      setAnalysis(result);
      setOpinionText(result.legalDraftOpinion || '');
      if (profile && profile.role !== 'ADMIN') {
        const newCredits = await decrementUserCredit();
        if (newCredits !== null) {
          onCreditUsed();
        }
      }
    } catch (err) {
      const handled = handleError(err);
      setError(handled.message);
      setRetryable(handled.retryable);
    } finally {
      setLoading(false);
      stop();
    }
  };

  const openPreview = () => {
    if (!file) return;
    setZoom(1);
    setPreviewOpen(true);
  };

  const closePreview = () => {
    setPreviewOpen(false);
    setZoom(1);
  };

  const handleDownloadDocx = async () => {
    if (!analysis) return;
    const snap = analysis.propertySnapshot;
    const font = 'Noto Sans Gujarati';

    const heading = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_1) =>
      new Paragraph({
        heading: level,
        children: [new TextRun({ text, font, bold: true, size: 32 })],
        spacing: { after: 160 },
      });

    const para = (text: string, bold = false) =>
      new Paragraph({
        children: [new TextRun({ text, font, size: 24, bold })],
        spacing: { after: 120, line: 360 },
      });

    const labelValue = (label: string, value: string) =>
      new Paragraph({
        children: [
          new TextRun({ text: `${label}: `, font, bold: true, size: 24 }),
          new TextRun({ text: value || '—', font, size: 24 }),
        ],
        spacing: { after: 80, line: 360 },
      });

    const children: Paragraph[] = [];
    children.push(new Paragraph({
      children: [new TextRun({ text: '7/12 અને ટાઈટલ સર્ચ વિશ્લેષણ અહેવાલ', font, bold: true, size: 36 })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
    }));
    children.push(new Paragraph({
      children: [new TextRun({ text: new Date().toLocaleDateString('en-GB'), font, size: 22 })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
    }));

    // Property snapshot
    children.push(heading('૧. મિલકત વિગત'));
    children.push(labelValue('જિલ્લો', snap.district || ''));
    children.push(labelValue('તાલુકો', snap.taluka || ''));
    children.push(labelValue('મોજે', snap.village || ''));
    children.push(labelValue('સર્વે / બ્લોક નંબર', snap.surveyBlockNo || ''));
    children.push(labelValue('કુલ ક્ષેત્રફળ', snap.totalArea || ''));
    children.push(labelValue('જમીનનો પ્રકાર (Tenure)', snap.tenureType || ''));
    children.push(labelValue('ખાતા નંબર', snap.khataNumber || ''));
    if (snap.currentKhatedars && snap.currentKhatedars.length > 0) {
      children.push(para('વર્તમાન ખાતાદાર:', true));
      snap.currentKhatedars.forEach((k, i) => {
        children.push(labelValue(`  ${i + 1}`, `${k.name}${k.shares ? ` (${k.shares})` : ''}`));
      });
    }

    // Mutation chain
    if (analysis.chronologicalMutationChain.length > 0) {
      children.push(heading('૨. ફેરફાર નોંધ સાંકળ (Mutation History)'));
      const headerCells = ['નોંધ નં.', 'તારીખ', 'વ્યવહાર પ્રકાર', 'ટૂંકી વિગત', 'સ્ટેટસ'].map(
        (h) =>
          new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: h, font, bold: true, size: 22 })] })],
            shading: { fill: 'E2E8F0' },
          })
      );
      const rows: TableRow[] = [
        new TableRow({ children: headerCells, tableHeader: true }),
        ...analysis.chronologicalMutationChain.map(
          (m) =>
            new TableRow({
              children: [m.entryNo, m.date, m.transactionType, m.briefSummary, m.status].map(
                (val) =>
                  new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: val || '—', font, size: 20 })] })],
                  })
              ),
            })
        ),
      ];
      children.push(
        new Paragraph({
          children: [new TextRun({ text: '', font, size: 20 })],
          spacing: { after: 0 },
        })
      );
      const table = new Table({
        rows,
        width: { size: 100, type: WidthType.PERCENTAGE },
      });
      // Insert table directly - docx accepts Table in children array of section, not Paragraph.
      // We'll handle by pushing to a separate array and combining in section.
      (children as Array<Paragraph | Table>).push(table);
    }

    // Encumbrances
    if (analysis.encumbranceAndRedFlags.length > 0) {
      children.push(heading('૩. બોજા અને ચેતવણી'));
      analysis.encumbranceAndRedFlags.forEach((f) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${f.severity === 'red' ? '🔴' : '🟡'} ${f.category}`, font, bold: true, size: 22 }),
            ],
            spacing: { after: 40 },
          })
        );
        children.push(para(f.message));
      });
    }

    // Legal opinion
    if (opinionText.trim()) {
      children.push(heading('૪. કાયદાકીય ટાઈટલ અભિપ્રાય'));
      opinionText.split(/\n/).forEach((line) => {
        children.push(para(line));
      });
    }

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1440, bottom: 1440, left: 2160, right: 1440 },
            },
          },
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = file?.name.replace(/\.[^.]+$/, '') || 'title_report';
    a.download = `${baseName}_TitleReport.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 2500);
  };

  const snap = analysis?.propertySnapshot;
  const tenureIsOld = snap ? isOldTenure(snap.tenureType) : false;
  const tenureIsNew = snap ? isNewTenure(snap.tenureType) : false;

  return (
    <div className="space-y-5">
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
        className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 transition-all duration-300 ${
          file ? 'border-slate-200 bg-slate-50/40 cursor-default dark:border-slate-800 dark:bg-slate-900/60' : ''
        } ${
          isDragging
            ? 'border-emerald-500 bg-emerald-50 scale-[1.01] dark:border-emerald-400 dark:bg-emerald-950'
            : loading
              ? 'border-slate-200 bg-slate-50 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900'
              : 'border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-400 dark:hover:bg-emerald-950/30'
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
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-3.5 text-sm font-medium text-slate-700 dark:text-slate-200">Analyzing land revenue document...</p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Extracting title & mutation chain via AI</p>
          </>
        ) : !file ? (
          <>
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-full transition-all duration-300 ${
                isDragging ? 'bg-emerald-500' : 'bg-slate-100 group-hover:bg-emerald-100 dark:bg-slate-800 dark:group-hover:bg-emerald-950'
              }`}
            >
              <UploadCloud
                className={`h-7 w-7 transition-colors ${
                  isDragging ? 'text-white' : 'text-slate-500 group-hover:text-emerald-600 dark:text-slate-400 dark:group-hover:text-emerald-400'
                }`}
              />
            </div>
            <p className="mt-3.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              {isDragging ? 'Drop your 7/12 or land record here' : 'Drag & drop AnyRoR land record'}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              or <span className="font-medium text-slate-600 dark:text-slate-300">browse</span> from your computer
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-400 dark:text-slate-500">
              <span className="flex items-center gap-1">
                <FileImage className="h-3 w-3" /> PNG / JPG
              </span>
              <span className="flex items-center gap-1">
                <FileText className="h-3 w-3" /> PDF
              </span>
              <span className="text-slate-300 dark:text-slate-600">Max 60MB</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">સાત-બાર (7/12)</span>
              <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-400">હક્ક પત્રક (Form 6)</span>
              <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-950 dark:text-violet-400">ખાતાવહી (8-A)</span>
            </div>
          </>
        ) : (
          <div className="flex w-full max-w-md items-center gap-4 rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900/60">
            <button
              type="button"
              onClick={openPreview}
              className="group/thumb relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 transition-all hover:ring-2 hover:ring-emerald-400 hover:ring-offset-1 dark:bg-slate-800 dark:hover:ring-emerald-400"
              aria-label="Preview document"
            >
              {filePreview ? (
                <img src={filePreview} alt={file.name} className="h-full w-full object-cover" />
              ) : (
                <FileText className="h-7 w-7 text-slate-500 dark:text-slate-400" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-slate-900/40 opacity-0 transition-opacity group-hover/thumb:opacity-100">
                <Eye className="h-5 w-5 text-white" />
              </span>
            </button>
            <button type="button" onClick={openPreview} className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{file.name}</p>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{formatFileSize(file.size)}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Eye className="h-3 w-3" /> Click to preview
              </p>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                removeFile();
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-all hover:bg-red-50 hover:text-red-600 active:scale-95 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950 dark:hover:text-red-400"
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

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2.5">
        <button
          onClick={handleAnalyze}
          disabled={!file || loading || lockState.isProcessing}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
            lockState.isProcessing && !loading
              ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
              : !file || loading
                ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 active:scale-95 dark:bg-emerald-400 dark:hover:bg-emerald-500'
          }`}
        >
          <ScrollText className="h-4 w-4" />
          {lockState.isProcessing && !loading ? 'Another document is processing...' : 'Analyze Title'}
        </button>
        {analysis && (
          <button
            onClick={handleDownloadDocx}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${
              exported ? 'bg-green-500 text-white dark:bg-green-600' : 'bg-slate-800 text-white shadow-sm hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600'
            }`}
          >
            {exported ? <CheckCircle2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            {exported ? 'Downloaded!' : 'Download Title Report (.docx)'}
          </button>
        )}
      </div>

      {/* Results dashboard */}
      {analysis && snap && (
        <div className="space-y-5">
          {/* Property Snapshot Card */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
                <LandPlot className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                મિલકત વિગત (Property Snapshot)
              </h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  tenureIsOld
                    ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400'
                    : tenureIsNew
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {snap.tenureType || 'અજ્ઞાત'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
              <SnapField icon={<Map className="h-3.5 w-3.5" />} label="જિલ્લો" value={snap.district} />
              <SnapField icon={<MapPin className="h-3.5 w-3.5" />} label="તાલુકો" value={snap.taluka} />
              <SnapField icon={<Building2 className="h-3.5 w-3.5" />} label="મોજે" value={snap.village} />
              <SnapField icon={<Hash className="h-3.5 w-3.5" />} label="સર્વે / બ્લોક નં." value={snap.surveyBlockNo} />
              <SnapField icon={<Ruler className="h-3.5 w-3.5" />} label="કુલ ક્ષેત્રફળ" value={snap.totalArea} />
              <SnapField icon={<Hash className="h-3.5 w-3.5" />} label="ખાતા નં." value={snap.khataNumber} />
            </div>
            {snap.currentKhatedars && snap.currentKhatedars.length > 0 && (
              <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Users className="h-3.5 w-3.5" /> વર્તમાન ખાતાદાર
                </p>
                <ul className="mt-2 space-y-1">
                  {snap.currentKhatedars.map((k, i) => (
                    <li key={i} className="text-sm text-slate-700 dark:text-slate-200" dir="auto">
                      {i + 1}. {k.name}
                      {k.shares ? <span className="text-slate-400 dark:text-slate-500"> ({k.shares})</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Red Flag Radar */}
          {analysis.encumbranceAndRedFlags.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
                  <ShieldAlert className="h-4 w-4 text-red-500 dark:text-red-400" />
                  બોજા અને ચેતવણી (Red Flag Radar)
                </h3>
              </div>
              <div className="space-y-2.5 p-4">
                {analysis.encumbranceAndRedFlags.map((f, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
                      f.severity === 'red'
                        ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40'
                        : 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40'
                    }`}
                  >
                    {f.severity === 'red' ? (
                      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                    ) : (
                      <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <div className="min-w-0">
                      <p className={`text-sm font-bold ${f.severity === 'red' ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`} dir="auto">
                        {f.category}
                      </p>
                      <p className={`mt-0.5 text-sm ${f.severity === 'red' ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`} dir="auto">
                        {f.message}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mutation History Table */}
          {analysis.chronologicalMutationChain.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
              <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
                  <ScrollText className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  ફેરફાર નોંધ સાંકળ (Mutation History)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/80">
                      <th className="min-w-[80px] px-4 py-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400">નોંધ નં.</th>
                      <th className="min-w-[100px] px-4 py-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400">તારીખ</th>
                      <th className="min-w-[120px] px-4 py-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400">વ્યવહાર પ્રકાર</th>
                      <th className="min-w-[260px] px-4 py-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400">ટૂંકી વિગત</th>
                      <th className="min-w-[100px] px-4 py-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400">સ્ટેટસ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.chronologicalMutationChain.map((m: MutationEntry, i: number) => (
                      <tr key={i} className="border-b border-slate-100 transition-colors hover:bg-slate-50/50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                        <td className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200" dir="auto">{m.entryNo || '—'}</td>
                        <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200" dir="auto">{m.date || '—'}</td>
                        <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200" dir="auto">{m.transactionType || '—'}</td>
                        <td className="px-4 py-2.5 text-sm text-slate-600 dark:text-slate-400" dir="auto">{m.briefSummary || '—'}</td>
                        <td className="px-4 py-2.5">
                          <StatusPill status={m.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Editable Legal Draft Opinion */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-100">
                <ScrollText className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                કાયદાકીય ટાઈટલ અભિપ્રાય (Editable Draft Opinion)
              </h3>
              <span className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                <Info className="h-3 w-3" /> Editable
              </span>
            </div>
            <textarea
              value={opinionText}
              onChange={(e) => setOpinionText(e.target.value)}
              dir="auto"
              className="font-gujarati h-72 w-full resize-y border-0 px-4 py-3 text-[15px] leading-relaxed text-slate-800 outline-none focus:ring-2 focus:ring-emerald-100 dark:text-slate-200 dark:focus:ring-emerald-900"
              placeholder="કાયદાકીય અભિપ્રાય અહીં દેખાશે..."
            />
          </div>
        </div>
      )}

      {/* Full-screen preview modal */}
      {previewOpen && file && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm"
          onClick={closePreview}
        >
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
                onClick={removeFile}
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

function SnapField({ icon, label, value }: { icon: React.ReactNode; label: string; value?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-slate-800">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200" dir="auto">
        {value || '—'}
      </p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const normalized = (status || '').trim();
  let cls = 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
  if (normalized === 'પ્રમાણિત' || normalized.toLowerCase() === 'certified' || normalized.toLowerCase() === 'approved') {
    cls = 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400';
  } else if (normalized === 'પેન્ડિંગ' || normalized.toLowerCase() === 'pending') {
    cls = 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400';
  } else if (normalized === 'રદ્દ' || normalized === 'ના-મંજૂર' || normalized.toLowerCase() === 'cancelled' || normalized.toLowerCase() === 'rejected') {
    cls = 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400';
  }
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`} dir="auto">
      {normalized || '—'}
    </span>
  );
}
