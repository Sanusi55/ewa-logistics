"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { 
  CheckCircle, Loader2, ArrowRight, Hash, AlertCircle, 
  Building2, Copy, Clock, DollarSign 
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

function PaymentSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [isLoading, setIsLoading] = useState(true);
  const [order, setOrder] = useState<any>(null);
  const [notFound, setNotFound] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const urlOrderId = searchParams.get("order_id");

  // ✅ Fetch the order details so we can show the exact amount to transfer
  useEffect(() => {
    const fetchOrder = async () => {
      if (!urlOrderId) {
        setNotFound(true);
        setIsLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from("orders")
          .select("id, total_amount, payment_reference, status, delivery_code, material_type, tonnage, unit")
          .eq("id", urlOrderId)
          .single();

        if (error || !data) {
          setNotFound(true);
        } else {
          setOrder(data);
        }
      } catch (err) {
        console.error("❌ Error fetching order:", err);
        setNotFound(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchOrder();
  }, [urlOrderId, supabase]);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const formatNaira = (amount: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amount || 0);

  // ✅ Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Loader2 className="w-16 h-16 text-orange-500 animate-spin" />
      </div>
    );
  }

  // ✅ Order not found state
  if (notFound) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md glass rounded-2xl border border-border p-8 shadow-2xl text-center"
        >
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-foreground mb-2">Order Not Found</h2>
          <p className="text-muted-foreground mb-6">
            We couldn't locate your order. Please check your dashboard or contact support.
          </p>
          <Link href="/dashboard/customer">
            <button className="w-full flex items-center justify-center gap-2 py-3.5 bg-orange-500 text-white font-semibold rounded-xl hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20">
              Go to My Dashboard <ArrowRight className="w-4 h-4" />
            </button>
          </Link>
        </motion.div>
      </div>
    );
  }

  const shortOrderId = order.id.slice(0, 8).toUpperCase();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md glass rounded-2xl border border-border p-8 shadow-2xl text-center relative z-10"
      >
        {/* ✅ Header */}
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="w-20 h-20 bg-orange-500/20 rounded-full flex items-center justify-center mx-auto mb-6"
        >
          <Building2 className="w-10 h-10 text-orange-500" />
        </motion.div>

        <h2 className="text-2xl font-bold text-foreground mb-2">Complete Your Payment</h2>
        <p className="text-muted-foreground mb-6">
          Your order has been created and is <strong>waiting for payment</strong>. Please transfer the amount below to confirm your order.
        </p>

        {/* ✅ Order Summary Box */}
        <div className="mb-4 p-4 bg-muted/30 rounded-xl border border-border text-left">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Order ID</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-yellow-500/10 text-yellow-600">
              <Clock className="w-3 h-3" /> Pending Payment
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-lg font-mono font-bold text-orange-500 break-all">{shortOrderId}</p>
            <button
              type="button"
              onClick={() => copyToClipboard(shortOrderId, "orderId")}
              className="p-1.5 hover:bg-muted rounded-lg transition-colors cursor-pointer flex-shrink-0"
              title="Copy Order ID"
            >
              {copiedField === "orderId" ? (
                <CheckCircle className="w-4 h-4 text-green-500" />
              ) : (
                <Copy className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
            <span className="text-sm text-muted-foreground">Amount to Transfer</span>
            <span className="text-xl font-bold text-orange-500 flex items-center gap-1">
              <DollarSign className="w-4 h-4" />
              {formatNaira(order.total_amount)}
            </span>
          </div>
        </div>

        {/* ✅ Bank Details Box */}
        <div className="mb-4 p-5 bg-orange-500/5 rounded-xl border-2 border-orange-500/30 text-left">
          <p className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-orange-500" /> Transfer to this account:
          </p>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Account Number</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-bold text-orange-600 select-all">1312736500</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard("1312736500", "accountNumber")}
                  className="p-1.5 hover:bg-muted rounded-lg transition-colors cursor-pointer"
                  title="Copy account number"
                >
                  {copiedField === "accountNumber" ? (
                    <CheckCircle className="w-4 h-4 text-green-500" />
                  ) : (
                    <Copy className="w-4 h-4 text-muted-foreground" />
                  )}
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Account Name</span>
              <span className="font-semibold text-foreground select-all">EWA LOGISTICS LIMITED</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Bank Name</span>
              <span className="font-semibold text-foreground select-all">Zenith Bank</span>
            </div>
          </div>
        </div>

        {/* ✅ Important Instruction */}
        <div className="mb-6 flex items-start gap-2 bg-yellow-500/10 p-3 rounded-lg text-left">
          <AlertCircle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-yellow-700 dark:text-yellow-400">
            <strong>Important:</strong> Use your Order ID (<span className="font-mono font-bold">{shortOrderId}</span>) as the payment narration/reference. After transferring, our team will verify and confirm your order within <strong>30 minutes</strong>.
          </p>
        </div>

        {/* ✅ Action Buttons */}
        <Link href="/dashboard/customer">
          <button className="w-full flex items-center justify-center gap-2 py-3.5 bg-orange-500 text-white font-semibold rounded-xl hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20">
            <CheckCircle className="w-4 h-4" /> I Have Transferred <ArrowRight className="w-4 h-4" />
          </button>
        </Link>

        <div className="mt-4">
          <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-orange-500 transition-colors">
            Back to Main Dashboard
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
          <Loader2 className="w-16 h-16 text-orange-500 animate-spin mx-auto mb-6" />
        </div>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}