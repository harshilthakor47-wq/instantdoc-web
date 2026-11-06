import { useRef, useEffect } from 'react';
import { Trash2, FileText } from 'lucide-react';
import { InvoiceRow, FIELD_KEYS, FIELD_LABELS } from '@/lib/supabase';

interface InvoiceTableProps {
  rows: InvoiceRow[];
  onEdit: (id: string, field: keyof InvoiceRow, value: string) => void;
  onDelete: (id: string) => void;
}

const FIELD_COL_WIDTHS: Record<string, string> = {
  vendor_name: 'min-w-[180px]',
  gstin: 'min-w-[160px]',
  invoice_number: 'min-w-[140px]',
  invoice_date: 'min-w-[120px]',
  taxable_amount: 'min-w-[130px]',
  cgst: 'min-w-[100px]',
  sgst: 'min-w-[100px]',
  igst: 'min-w-[100px]',
  total_amount: 'min-w-[130px]',
};

export default function InvoiceTable({ rows, onEdit, onDelete }: InvoiceTableProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [rows.length]);

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-50 dark:bg-slate-800">
          <FileText className="h-7 w-7 text-slate-300 dark:text-slate-600" />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-400 dark:text-slate-500">No invoices extracted yet</p>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">
          Upload invoice files above to start extracting data
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
      <div ref={scrollRef} className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50">
              <th className="sticky left-0 z-10 w-10 bg-slate-50/80 px-3 py-3 text-center text-xs font-semibold text-slate-400 dark:bg-slate-800/50 dark:text-slate-500">
                #
              </th>
              {FIELD_KEYS.map((key) => (
                <th
                  key={key}
                  className={`whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 ${FIELD_COL_WIDTHS[key]}`}
                >
                  {FIELD_LABELS[key]}
                </th>
              ))}
              <th className="sticky right-0 z-10 w-12 bg-slate-50/80 px-3 py-3 dark:bg-slate-800/50" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={row.id}
                className="group border-b border-slate-100 transition-colors hover:bg-blue-50/30 dark:border-slate-800 dark:hover:bg-blue-950/20"
              >
                <td className="sticky left-0 z-10 bg-white px-3 py-1 text-center text-xs font-medium text-slate-400 group-hover:bg-blue-50/30 dark:bg-slate-900/60 dark:text-slate-500 dark:group-hover:bg-blue-950/20">
                  {index + 1}
                </td>
                {FIELD_KEYS.map((key) => (
                  <td key={key} className="px-1 py-1">
                    <input
                      type="text"
                      value={(row[key] as string) || ''}
                      onChange={(e) => onEdit(row.id, key, e.target.value)}
                      placeholder="—"
                      className={`w-full rounded-lg border border-transparent px-3 py-1.5 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-300 hover:border-slate-200 focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:text-slate-200 dark:placeholder:text-slate-600 dark:hover:border-slate-700 dark:focus:border-blue-500 dark:focus:bg-slate-800 dark:focus:ring-blue-900/30 ${
                        key === 'total_amount' ? 'font-semibold text-slate-800 dark:text-slate-100' : ''
                      }`}
                    />
                  </td>
                ))}
                <td className="sticky right-0 z-10 bg-white px-3 py-1 group-hover:bg-blue-50/30 dark:bg-slate-900/60 dark:group-hover:bg-blue-950/20">
                  <button
                    onClick={() => onDelete(row.id)}
                    className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-red-50 hover:text-red-500 dark:text-slate-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                    title="Delete row"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
