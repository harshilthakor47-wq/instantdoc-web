import { X, ShieldCheck, FileText } from 'lucide-react';

interface LegalModalProps {
  type: 'privacy' | 'terms';
  onClose: () => void;
}

export default function LegalModal({ type, onClose }: LegalModalProps) {
  const isPrivacy = type === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/70"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900/80 dark:backdrop-blur-md dark:border dark:border-slate-800/80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-md ${
                isPrivacy
                  ? 'bg-gradient-to-br from-blue-500 to-indigo-600'
                  : 'bg-gradient-to-br from-slate-700 to-slate-900 dark:from-slate-600 dark:to-slate-800'
              }`}
            >
              {isPrivacy ? (
                <ShieldCheck className="h-5 w-5 text-white" />
              ) : (
                <FileText className="h-5 w-5 text-white" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-500">Last updated: October 2026</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto px-6 py-5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {isPrivacy ? (
            <div className="space-y-4">
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Zero Data Retention</h3>
                <p>
                  DocuPlus operates under a strict zero-data-retention
                  policy. Uploaded documents &mdash; invoices, court petitions, affidavits,
                  FIRs, or any other legal paperwork &mdash; are processed entirely in
                  volatile memory and are permanently discarded the moment extraction or
                  transcription is complete.
                </p>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">What We Never Store</h3>
                <ul className="ml-5 list-disc space-y-1">
                  <li>The original uploaded files (images or PDFs).</li>
                  <li>Court petitions, FIRs, or any case-related source documents.</li>
                  <li>Invoice images or PDFs after extraction.</li>
                  <li>Base64-encoded file data once processing finishes.</li>
                </ul>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Data Ownership</h3>
                <p>
                  All exported drafts, court petitions, and downloaded Word/PDF documents
                  remain your exclusive intellectual property. Only your basic account
                  email and active subscription quota are retained to manage service
                  access.
                </p>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Document Processing & Confidentiality</h3>
                <p>
                  Uploaded case papers, notices, and legal files are processed with
                  end-to-end encryption in temporary memory strictly to generate your
                  drafts. Files and client details are never permanently stored, never
                  shared, and never used to train public models.
                </p>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Instant Data Clearing</h3>
                <p>
                  Closing your session or clearing your workspace immediately purges all
                  active document data from temporary memory.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-4">
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Acceptable Use</h3>
                <p>
                  By using this service you agree to use it only for lawful document
                  extraction and transcription purposes, and to upload only documents you
                  are authorised to process.
                </p>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Advocate Verification Duties</h3>
                <p>
                  This tool assists advocates with transcription and translation of legal
                  documents. It does not replace professional legal judgement. The
                  advocate is solely responsible for:
                </p>
                <ul className="ml-5 mt-1.5 list-disc space-y-1">
                  <li>Verifying the accuracy of every transcribed or translated passage against the source document before filing or submission.</li>
                  <li>Confirming dates, names, amounts, and legal terminology extracted by the tool.</li>
                  <li>Ensuring the transcribed text faithfully reflects the original document&rsquo;s meaning and intent.</li>
                  <li>Cross-checking Gujarati Unicode output for correct character rendering before court use.</li>
                  <li>Taking full professional responsibility for any document produced using this tool.</li>
                </ul>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">No Warranties</h3>
                <p>
                  The service is provided &ldquo;as is&rdquo; without warranties of any
                  kind. AI-generated output may contain transcription, translation, or
                  extraction errors. Always verify output against source documents.
                </p>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Data Handling</h3>
                <p>
                  Our zero-data-retention policy (see Privacy Policy) applies to all
                  uploaded files. We do not retain, share, or sell your documents.
                </p>
              </section>
              <section>
                <h3 className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">Liability</h3>
                <p>
                  The service provider is not liable for any legal, financial, or
                  professional consequences arising from inaccuracies in AI-generated
                  output. The advocate bears full responsibility for verification.
                </p>
              </section>
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-6 py-3 text-right dark:border-slate-800">
          <button
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
