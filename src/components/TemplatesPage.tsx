import { useState, useMemo, useCallback } from 'react';
import { Search, FileText, Clock, ArrowRight, X, Scale, Gavel, ScrollText, Building2 } from 'lucide-react';
import { TEMPLATES, CATEGORY_FILTERS, type LegalTemplate, type TemplateCategory } from '@/lib/templates';
import { UserProfile } from '@/lib/supabase';
import DraftWorkspace from '@/components/DraftWorkspace';

interface TemplatesPageProps {
  profile: UserProfile | null;
  canProcess: boolean;
  guardMessage: string | null;
  onCreditUsed: () => void;
}

const CATEGORY_ICONS: Record<TemplateCategory, typeof Scale> = {
  court: Gavel,
  notice: ScrollText,
  affidavit: Scale,
  property: Building2,
};

const CATEGORY_BADGE: Record<TemplateCategory, string> = {
  court: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  notice: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  affidavit: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400',
  property: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
};

export default function TemplatesPage({ profile, canProcess, guardMessage, onCreditUsed }: TemplatesPageProps) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<TemplateCategory | 'all'>('all');
  const [selectedTemplate, setSelectedTemplate] = useState<LegalTemplate | null>(null);

  const filteredTemplates = useMemo(() => {
    return TEMPLATES.filter((t) => {
      const matchesCategory = activeCategory === 'all' || t.category === activeCategory;
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.categoryLabel.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [search, activeCategory]);

  const handleUseTemplate = useCallback((template: LegalTemplate) => {
    setSelectedTemplate(template);
  }, []);

  const handleCloseWorkspace = useCallback(() => {
    setSelectedTemplate(null);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Hero header */}
      <div className="dp-slide-up relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-white via-blue-50/30 to-slate-50 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        <div
          className="dp-glow pointer-events-none absolute left-1/2 top-0 h-[400px] w-[600px] -translate-x-1/2 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(6,182,212,0.3) 0%, rgba(79,70,229,0.2) 50%, transparent 70%)' }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-cyan-400">
            <FileText className="h-4 w-4" />
            Templates Library
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-800 dark:text-white sm:text-4xl">
            Legal Drafts & Court Templates Library
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400 sm:text-base">
            Generate court-ready legal notices, court applications, and affidavits in seconds —
            built for Indian advocates and local courts.
          </p>

          {/* Search */}
          <div className="mt-6 max-w-xl">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates by name or category..."
                className="w-full rounded-xl border border-slate-200 bg-white/80 py-3 pl-11 pr-4 text-sm text-slate-700 shadow-sm outline-none transition-all placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:placeholder:text-slate-600"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Category filter tabs */}
          <div className="mt-5 flex flex-wrap gap-2">
            {CATEGORY_FILTERS.map((filter) => {
              const Icon = filter.value === 'all' ? FileText : CATEGORY_ICONS[filter.value as TemplateCategory];
              return (
                <button
                  key={filter.value}
                  onClick={() => setActiveCategory(filter.value)}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] ${
                    activeCategory === filter.value
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-white text-slate-600 shadow-sm hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Template grid */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {filteredTemplates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800">
              <Search className="h-8 w-8 text-slate-400 dark:text-slate-600" />
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-500 dark:text-slate-400">No templates found</p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Try a different search or category filter.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((template) => {
              const Icon = CATEGORY_ICONS[template.category];
              return (
                <div
                  key={template.id}
                  className="dp-float-in group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:shadow-xl hover:scale-[1.02] dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${CATEGORY_BADGE[template.category]}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${CATEGORY_BADGE[template.category]}`}>
                      {template.categoryLabel}
                    </span>
                  </div>

                  <h3 className="mt-4 text-sm font-bold leading-snug text-slate-800 dark:text-slate-100">
                    {template.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {template.description}
                  </p>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      <Clock className="h-3 w-3" />
                      {template.estimatedTime}
                    </span>
                    <button
                      onClick={() => handleUseTemplate(template)}
                      className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-blue-700 hover:shadow-md active:scale-95"
                    >
                      Use Template
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Draft workspace modal */}
      {selectedTemplate && (
        <DraftWorkspace template={selectedTemplate} onClose={handleCloseWorkspace} profile={profile} canProcess={canProcess} guardMessage={guardMessage} onCreditUsed={onCreditUsed} />
      )}
    </div>
  );
}
