import { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Check,
  Loader2,
  Zap,
  FileText,
  Crown,
  ShieldCheck,
  Gift,
  CheckCircle2,
  Printer,
  Calendar,
  Lock,
  Mail,
} from 'lucide-react';
import {
  fetchPlanSettingsFromDB,
  loadRazorpay,
  RAZORPAY_KEY_ID,
  type PlanSettings,
} from '@/lib/planSettings';
import { supabase, linkOrSignInWithGoogle } from '@/lib/supabase';

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  userPlan: PlanSettings;
  paymentsEnabled?: boolean;
  userEmail?: string | null;
  isGuest?: boolean;
  isAlreadyPlus?: boolean;
  expiresAt?: string | null;
  onRequireAuth?: () => void;
  onOpenGoogleAuth?: () => void;
  onPaymentSuccess?: () => Promise<void> | void;
}

interface PaymentInvoice {
  invoice_number: string;
  user_email: string;
  razorpay_payment_id: string;
  amount_inr: number;
  daily_quota: number;
  validity_days: number;
  credits_granted: number;
  expires_at: string;
  created_at: string;
}

export default function PricingModal({
  isOpen,
  onClose,
  userPlan,
  paymentsEnabled = false,
  userEmail,
  isGuest = false,
  isAlreadyPlus = false,
  expiresAt = null,
  onRequireAuth,
  onOpenGoogleAuth,
  onPaymentSuccess,
}: PricingModalProps) {
  const [activePlan, setActivePlan] = useState<PlanSettings>(userPlan);
  const [processing, setProcessing] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<PaymentInvoice | null>(null);

  useEffect(() => {
    setActivePlan(userPlan);
  }, [userPlan]);

  useEffect(() => {
    if (!isOpen) {
      setProcessing(false);
      setLinkingGoogle(false);
      setToast(null);
      setInvoice(null);
      return;
    }
    fetchPlanSettingsFromDB().then(setActivePlan);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processing && !linkingGoogle) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, processing, linkingGoogle, onClose]);

  if (!isOpen) return null;

  const creditHeadline =
    activePlan.paidCredits >= 9999
      ? 'Unlimited document credits'
      : `${activePlan.paidCredits} total document credits`;

  const dailyCapText =
    activePlan.paidDailyLimit > 0
      ? `Up to ${activePlan.paidDailyLimit} files / day`
      : 'No daily file limit — process anytime';

  const features = [
    { icon: Zap, text: `${creditHeadline} (${dailyCapText})` },
    { icon: Calendar, text: `Full account access for ${activePlan.paidValidityDays} days` },
    { icon: Crown, text: 'Instant AI OCR & legal drafting' },
    { icon: FileText, text: 'Court templates designed to save your hours' },
    { icon: ShieldCheck, text: 'No watermarks on generated documents' },
  ];

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  const handleGoogleLinkBeforePay = async () => {
    if (onOpenGoogleAuth) {
      onOpenGoogleAuth();
      return;
    }
    setLinkingGoogle(true);
    try {
      const { error } = await linkOrSignInWithGoogle();
      if (error) {
        showToast(error.message || 'Could not link Google account. Please sign in with email.');
        setLinkingGoogle(false);
      }
    } catch {
      showToast('Could not connect to Google. Please try email login.');
      setLinkingGoogle(false);
    }
  };

  const handlePrintInvoice = (inv: PaymentInvoice) => {
    const win = window.open('', '_blank', 'width=720,height=840');
    if (!win) return;
    const paidDate = new Date(inv.created_at).toLocaleString('en-IN');
    const validTill = new Date(inv.expires_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const quotaLabel =
      inv.daily_quota > 0
        ? `${inv.credits_granted} Credits (${inv.daily_quota}/day)`
        : `${inv.credits_granted} Credits (No daily limit)`;

    win.document.write(`
      <!doctype html>
      <html>
      <head>
        <title>Invoice ${inv.invoice_number} - DocuPlus</title>
        <style>
          body { font-family: Arial, sans-serif; color: #1e293b; padding: 40px; max-width: 640px; margin: auto; }
          .header { display: flex; justify-content: space-between; border-bottom: 2px solid #4f46e5; padding-bottom: 16px; }
          .brand { font-size: 22px; font-weight: bold; color: #4f46e5; }
          .badge { background: #dcfce7; color: #15803d; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: bold; }
          .meta { margin: 24px 0; font-size: 14px; line-height: 1.7; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th, td { border: 1px solid #cbd5e1; padding: 12px; text-align: left; font-size: 14px; }
          th { background: #f8fafc; }
          .total { font-size: 18px; font-weight: bold; text-align: right; margin-top: 20px; }
          .footer { margin-top: 40px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="brand">DocuPlus (instantdoc.in)</div>
            <div style="font-size:12px;color:#64748b;">Legal & Land Record AI Automation</div>
          </div>
          <div style="text-align:right;">
            <span class="badge">PAID</span>
            <div style="font-size:13px;font-weight:bold;margin-top:6px;">${inv.invoice_number}</div>
          </div>
        </div>
        <div class="meta">
          <strong>Billed To:</strong> ${inv.user_email || 'Registered User'}<br/>
          <strong>Payment Date:</strong> ${paidDate}<br/>
          <strong>Razorpay Payment ID:</strong> ${inv.razorpay_payment_id}<br/>
          <strong>Plan Validity:</strong> ${inv.validity_days} Days (Valid until ${validTill})
        </div>
        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Credits & Quota</th>
              <th>Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>DocuPlus Plus Subscription (${inv.validity_days} Days)</td>
              <td>${quotaLabel}</td>
              <td>₹${Number(inv.amount_inr).toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
        <div class="total">Total Paid: ₹${Number(inv.amount_inr).toFixed(2)}</div>
        <div class="footer">
          This is a computer-generated payment receipt from instantdoc.in. For support, contact harshilzala47@gmail.com.
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  const handleSubscribe = async () => {
    if (isGuest || !userEmail) {
      showToast('Please sign in with Google or Email first so your plan is saved permanently.');
      return;
    }

    setProcessing(true);
    try {
      const latestPlan = await fetchPlanSettingsFromDB();
      setActivePlan(latestPlan);

      await loadRazorpay();
      if (!window.Razorpay) {
        showToast('Payment gateway not available. Please try again.');
        setProcessing(false);
        return;
      }

      const amountInRupees = latestPlan.monthlyPrice;

      const options: Record<string, unknown> = {
        key: RAZORPAY_KEY_ID,
        amount: Math.round(amountInRupees * 100),
        currency: 'INR',
        name: 'instantdoc.in',
        description: `DocuPlus Plus — ${latestPlan.paidCredits} Credits (${latestPlan.paidValidityDays} Days)`,
        prefill: {
          email: userEmail || '',
        },
        theme: { color: '#6366f1' },
        handler: async (response: { razorpay_payment_id?: string }) => {
          const paymentId = response?.razorpay_payment_id || `pay_${Date.now()}`;
          const { data, error } = await supabase.rpc('complete_razorpay_payment', {
            p_payment_id: paymentId,
            p_amount: amountInRupees,
          });

          if (error) {
            showToast(`Payment received (${paymentId}), but account sync failed. Contact support.`);
            setProcessing(false);
            return;
          }

          if (onPaymentSuccess) {
            await onPaymentSuccess();
          }

          setInvoice(data as PaymentInvoice);
          setProcessing(false);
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

  if (invoice) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/70">
        <div className="dp-float-in relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          <div className="bg-gradient-to-br from-emerald-600 to-teal-700 px-6 py-7 text-center text-white">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20">
              <CheckCircle2 className="h-8 w-8 text-white" />
            </div>
            <h2 className="mt-3 text-xl font-bold">Payment Completed!</h2>
            <p className="mt-1 text-sm text-emerald-100">
              Your account is now unlocked with {invoice.credits_granted} credits for {invoice.validity_days} days.
            </p>
          </div>

          <div className="space-y-3 px-6 py-5 text-sm">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Invoice No</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{invoice.invoice_number}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Payment ID</span>
                <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {invoice.razorpay_payment_id}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Amount Paid</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">₹{invoice.amount_inr}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Credits Added</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {invoice.credits_granted} ({invoice.daily_quota > 0 ? `${invoice.daily_quota}/day` : 'No daily cap'})
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Valid Until</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {new Date(invoice.expires_at).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </div>

            <button
              onClick={() => handlePrintInvoice(invoice)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 py-3 text-sm font-bold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
            >
              <Printer className="h-4 w-4" /> Download / Print Invoice
            </button>

            <button
              onClick={onClose}
              className="w-full rounded-2xl bg-slate-900 py-3 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
            >
              Start Using DocuPlus
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/70">
      <div className="dp-float-in relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Gradient header banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 px-6 py-8 text-center">
          <div className="pointer-events-none absolute -top-8 left-1/2 h-32 w-32 -translate-x-1/2 rounded-full bg-white/10 blur-2xl" />
          <button
            onClick={() => !processing && !linkingGoogle && onClose()}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-white/70 transition-colors hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
            <Sparkles className="h-7 w-7 text-white" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">
            {isAlreadyPlus ? 'DocuPlus Plus Active' : 'Upgrade to Plus'}
          </h2>
          <p className="mt-1 text-sm text-white/80">{activePlan.subtitle}</p>
        </div>

        {/* Price */}
        <div className="px-6 pt-6 text-center">
          <div className="flex items-end justify-center gap-1">
            <span className="text-2xl font-bold text-slate-500 dark:text-slate-400">₹</span>
            <span className="text-5xl font-extrabold tracking-tight text-slate-800 dark:text-white">
              {activePlan.monthlyPrice}
            </span>
            <span className="mb-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
              /{activePlan.paidValidityDays} days
            </span>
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
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{feature.text}</span>
                  <Check className="ml-auto h-4 w-4 shrink-0 text-green-500" />
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <div className="px-6 pb-6">
          {isAlreadyPlus ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-center dark:border-amber-900/50 dark:bg-amber-900/20">
              <div className="flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                <Crown className="h-3.5 w-3.5" /> Plus Membership Active
              </div>
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                Your Plus plan is already active
                {expiresAt
                  ? ` until ${new Date(expiresAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}`
                  : ''}
                . You can renew once your current validity ends.
              </p>
            </div>
          ) : !paymentsEnabled ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-4 text-center dark:border-green-900/50 dark:bg-green-900/20">
              <div className="flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-green-700 dark:bg-green-900/40 dark:text-green-300">
                <Gift className="h-3.5 w-3.5" /> 15-Day Free Beta
              </div>
              <p className="text-sm font-medium text-green-800 dark:text-green-200">
                Payments are temporarily disabled. Enjoy free access during the beta period.
              </p>
            </div>
          ) : isGuest || !userEmail ? (
            <div className="space-y-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-center dark:border-indigo-900/50 dark:bg-indigo-950/30">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                <Lock className="h-3.5 w-3.5" /> Sign In Required Before Payment
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Guest accounts are tied to this browser only. Link Google or Email so you never lose your Plus
                subscription across devices or tabs.
              </p>
              <button
                onClick={handleGoogleLinkBeforePay}
                disabled={linkingGoogle}
                className="dp-shimmer-btn flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-md transition-all hover:scale-[1.01] disabled:opacity-60"
              >
                {linkingGoogle ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Connecting Google...
                  </>
                ) : (
                  'Continue with Google to Subscribe'
                )}
              </button>
              {onRequireAuth && (
                <button
                  onClick={onRequireAuth}
                  disabled={linkingGoogle}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Mail className="h-3.5 w-3.5" /> Sign in / Register with Email
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={handleSubscribe}
              disabled={processing}
              className="dp-shimmer-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:scale-[1.02] hover:shadow-xl hover:shadow-indigo-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Opening payment...
                </>
              ) : (
                `Pay ₹${activePlan.monthlyPrice} & Unlock Now`
              )}
            </button>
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