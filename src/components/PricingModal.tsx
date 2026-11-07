import { useState, useEffect } from 'react';
import { X, Sparkles, Check, Loader2, Zap, FileText, Crown, ShieldCheck, Gift } from 'lucide-react';
import { getPlanSettings, loadRazorpay, RAZORPAY_KEY_ID, type PlanSettings } from '@/lib/planSettings';

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  userPlan: PlanSettings;
  paymentsEnabled?: boolean;
}

export default function PricingModal({ isOpen, onClose, userPlan, paymentsEnabled = false }: PricingModalProps) {
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setProcessing(false);
      setToast(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processing) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, processing, onClose]);

  if (!isOpen) return null;

  const features = [
    { icon: Zap, text: `${userPlan.dailyFileQuota} files / day — high-speed processing` },
    { icon: Crown, text: 'Instant drafting' },
    { icon: FileText, text: 'Court templates designed to save your hours' },
    { icon: ShieldCheck, text: 'No watermarks on generated documents' },
  ];

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleSubscribe = async () => {
    setProcessing(true);
    try {
      await loadRazorpay();
      if (!window.Razorpay) {
        showToast('Payment gateway not available. Please try again.');
        setProcessing(false);
        return;
      }

      const options: Record<string, unknown> = {
        key: RAZORPAY_KEY_ID,
        amount: Math.round(userPlan.monthlyPrice * 100),
        currency: 'INR',
        name: 'instantdoc.in',
        description: 'DocuPlus Plus — Monthly Subscription',
        theme: { color: '#6366f1' },
        handler: () => {
          showToast('Payment successful! Your Plus plan is now active.');
          setProcessing(false);
          setTimeout(() => onClose(), 2000);
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch {
      showToast('Could not start payment. Please try again.');
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/70">
      <div className="dp-float-in relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Gradient header banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 px-6 py-8 text-center">
          <div className="pointer-events-none absolute -top-8 left-1/2 h-32 w-32 -translate-x-1/2 rounded-full bg-white/10 blur-2xl" />
          <button
            onClick={() => !processing && onClose()}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-white/70 transition-colors hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
            <Sparkles className="h-7 w-7 text-white" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">Upgrade to Plus</h2>
          <p className="mt-1 text-sm text-white/80">{userPlan.subtitle}</p>
        </div>

        {/* Price */}
        <div className="px-6 pt-6 text-center">
          <div className="flex items-end justify-center gap-1">
            <span className="text-2xl font-bold text-slate-500 dark:text-slate-400">₹</span>
            <span className="text-5xl font-extrabold tracking-tight text-slate-800 dark:text-white">
              {userPlan.monthlyPrice}
            </span>
            <span className="mb-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">/month</span>
          </div>
        </div>

        {/* Features */}
        <div className="px-6 py-6">
          <div className="space-y-3">
            {features.map((feature, i) => {
              const Icon = feature.icon;
              return (
                <div key={i} className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 dark:bg-indigo-900/40">
                    <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {feature.text}
                  </span>
                  <Check className="ml-auto h-4 w-4 shrink-0 text-green-500" />
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <div className="px-6 pb-6">
          {paymentsEnabled ? (
            <button
              onClick={handleSubscribe}
              disabled={processing}
              className="dp-shimmer-btn flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:scale-[1.02] hover:shadow-xl hover:shadow-indigo-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Opening payment...
                </>
              ) : (
                'Subscribe Now'
              )}
            </button>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-4 text-center dark:border-green-900/50 dark:bg-green-900/20">
              <div className="flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-green-700 dark:bg-green-900/40 dark:text-green-300">
                <Gift className="h-3.5 w-3.5" /> 15-Day Free Beta
              </div>
              <p className="text-sm font-medium text-green-800 dark:text-green-200">
                Payments are temporarily disabled. Enjoy full Plus access free during the beta period.
              </p>
            </div>
          )}
        </div>

        {/* Toast */}
        {toast && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-xl dark:bg-slate-700">
            <span className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-400" />
              {toast}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
