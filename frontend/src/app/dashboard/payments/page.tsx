"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  CreditCard, Building2, ShieldCheck, ArrowUpRight, ArrowDownRight, 
  Search, Plus, MoreHorizontal, CheckCircle, Clock, 
  AlertCircle, XCircle, Wallet, Download, Loader2, 
  Banknote, X, AlertTriangle, KeyRound
} from "lucide-react";
import DashboardLayout from "@/components/dashboard-layout";
import { useToast } from "@/components/providers/toast-provider";
import { createClient } from "@/lib/supabase/client";

const statusConfig: Record<string, { label: string; color: string; bg: string; icon: any }> = {
  "success": { label: "Completed", color: "text-green-600 dark:text-green-400", bg: "bg-green-100 dark:bg-green-900/30", icon: CheckCircle },
  "pending": { label: "Pending", color: "text-yellow-600 dark:text-yellow-400", bg: "bg-yellow-100 dark:bg-yellow-900/30", icon: Clock },
  "escrow": { label: "Held in Escrow", color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-100 dark:bg-blue-900/30", icon: ShieldCheck },
  "refunded": { label: "Refunded", color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-100 dark:bg-purple-900/30", icon: ArrowUpRight },
  "failed": { label: "Failed", color: "text-red-600 dark:text-red-400", bg: "bg-red-100 dark:bg-red-900/30", icon: XCircle },
};

function PaymentSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="glass p-5 rounded-xl border border-border animate-pulse">
            <div className="h-4 w-24 bg-muted rounded mb-3" />
            <div className="h-8 w-32 bg-muted rounded" />
          </div>
        ))}
      </div>
      <div className="glass p-6 rounded-xl border border-border animate-pulse space-y-4">
        <div className="h-6 w-40 bg-muted rounded" />
        {[1, 2, 3, 4].map(i => <div key={i} className="h-16 w-full bg-muted rounded-lg" />)}
      </div>
    </div>
  );
}

export default function PaymentsPage() {
  const { addToast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  
  const [transactions, setTransactions] = useState<any[]>([]);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [userRole, setUserRole] = useState<string>("customer");

  // ✅ Withdrawal Modal State
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        
        if (user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();
          
          const role = profile?.role || "customer";
          setUserRole(role);
          let earningsData: any[] = [];

          if (role === "supplier") {
            const { data } = await supabase
              .from("supplier_earnings")
              .select("amount, status, created_at, order_id")
              .eq("user_id", user.id)
              .order("created_at", { ascending: false });
            earningsData = data || [];
          } else if (role === "driver") {
            const { data } = await supabase
              .from("driver_earnings")
              .select("amount, status, created_at, order_id")
              .eq("user_id", user.id)
              .order("created_at", { ascending: false });
            earningsData = data || [];
          }

          const currentBalance = earningsData
            .filter((e: any) => e.status === "available")
            .reduce((acc: number, curr: any) => acc + (curr.amount || 0), 0);

          const formattedTxs = earningsData.map((e: any) => ({
            id: e.order_id || `TXN-${Date.now()}`,
            amount: e.amount,
            type: "credit",
            status: e.status === "available" ? "success" : (e.status === "held" ? "escrow" : "pending"),
            description: role === "supplier" ? "Supplier Order Payout" : "Driver Trip Earnings",
            created_at: e.created_at,
            method: "EWA Wallet"
          }));

          // Also fetch past withdrawal requests to show in history
          const { data: withdrawals } = await supabase
            .from("withdrawal_requests")
            .select("amount, status, created_at, id")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false });

          const formattedWithdrawals = (withdrawals || []).map((w: any) => ({
            id: w.id,
            amount: w.amount,
            type: "debit",
            status: w.status === "approved" ? "success" : (w.status === "rejected" ? "failed" : "pending"),
            description: "Withdrawal Request",
            created_at: w.created_at,
            method: "Bank Transfer"
          }));

          setTransactions([...formattedTxs, ...formattedWithdrawals].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
          setWalletBalance(currentBalance);
        }
      } catch (error) {
        console.error("Failed to fetch payment data:", error);
        addToast({ type: "error", title: "Error", message: "Failed to load payment data." });
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [addToast]);

  const filteredTransactions = transactions.filter((txn: any) => {
    const matchesSearch = (txn.description || "").toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (txn.id || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || txn.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const stats = {
    totalSpent: transactions.filter((t: any) => t.type === "debit" && t.status === "success").reduce((acc: number, curr: any) => acc + (curr.amount || 0), 0),
    inEscrow: transactions.filter((t: any) => t.status === "escrow").reduce((acc: number, curr: any) => acc + (curr.amount || 0), 0),
    walletBalance: walletBalance,
  };

  const formatNaira = (amount: number) => {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);
  };

  const handleWithdrawRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(withdrawAmount);
    
    if (isNaN(amount) || amount <= 0) {
      addToast({ type: "error", title: "Invalid Amount", message: "Please enter a valid amount." });
      return;
    }
    if (amount > walletBalance) {
      addToast({ type: "error", title: "Insufficient Balance", message: "You cannot withdraw more than your available balance." });
      return;
    }

    setIsWithdrawing(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase.from("withdrawal_requests").insert({
        user_id: user?.id,
        role: userRole,
        amount: amount,
        status: "pending",
      });

      if (error) throw error;

      addToast({ type: "success", title: "Withdrawal Requested! 🎉", message: "Your request has been submitted. Admin will process the manual bank transfer within 30 minutes." });
      setShowWithdrawModal(false);
      setWithdrawAmount("");
      
      // Refresh data
      const { data: withdrawals } = await supabase.from("withdrawal_requests").select("amount, status, created_at, id").eq("user_id", user?.id).order("created_at", { ascending: false });
      const formattedWithdrawals = (withdrawals || []).map((w: any) => ({
        id: w.id, amount: w.amount, type: "debit",
        status: w.status === "approved" ? "success" : (w.status === "rejected" ? "failed" : "pending"),
        description: "Withdrawal Request", created_at: w.created_at, method: "Bank Transfer"
      }));
      // Note: In a real app, you'd re-run the whole fetchData, but this is a quick UI update
      setTransactions(prev => [...formattedWithdrawals, ...prev.filter(t => t.type === "credit")].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
      
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "Failed to request withdrawal." });
    } finally {
      setIsWithdrawing(false);
    }
  };

  return (
    <DashboardLayout>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Payments & Earnings</h1>
            <p className="text-muted-foreground mt-1">Manage your wallet, track payouts, and request withdrawals securely.</p>
          </div>
          <button 
            onClick={() => walletBalance > 0 ? setShowWithdrawModal(true) : addToast({ type: "info", title: "No Funds", message: "You need an available balance to withdraw." })}
            disabled={walletBalance <= 0}
            className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Banknote className="w-4 h-4" /> Request Withdrawal
          </button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Available Balance", value: formatNaira(stats.walletBalance), icon: Wallet, color: "text-orange-500", bg: "bg-orange-500/10" },
            { label: "Held in Escrow", value: formatNaira(stats.inEscrow), icon: ShieldCheck, color: "text-blue-500", bg: "bg-blue-500/10" },
            { label: "Total Withdrawn", value: formatNaira(stats.totalSpent), icon: ArrowDownRight, color: "text-green-500", bg: "bg-green-500/10" },
          ].map((stat, i) => (
            <motion.div 
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="glass p-5 rounded-xl border border-border flex items-center justify-between"
            >
              <div>
                <p className="text-sm text-muted-foreground font-medium">{stat.label}</p>
                <p className="text-2xl font-bold mt-1">{stat.value}</p>
              </div>
              <div className={`p-3 rounded-lg ${stat.bg}`}>
                <stat.icon className={`w-6 h-6 ${stat.color}`} />
              </div>
            </motion.div>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left: Transaction History */}
          <div className="lg:col-span-2 space-y-4">
            {/* Filters & Search */}
            <div className="glass p-4 rounded-xl border border-border flex flex-col md:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input 
                  type="text" 
                  placeholder="Search by Transaction ID or Description..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-muted/50 border border-border rounded-lg outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-sm transition-all"
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0 custom-scrollbar">
                {["all", "success", "escrow", "pending", "failed"].map((status) => (
                  <button 
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`px-4 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-all cursor-pointer ${
                      statusFilter === status 
                        ? "bg-orange-500 text-white shadow-md shadow-orange-500/20" 
                        : "bg-muted hover:bg-muted/80 text-muted-foreground"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {/* Transactions List */}
            <div className="glass rounded-xl border border-border overflow-hidden">
              {isLoading ? (
                <div className="p-6"><PaymentSkeleton /></div>
              ) : filteredTransactions.length > 0 ? (
                <div className="divide-y divide-border">
                  <AnimatePresence>
                    {filteredTransactions.map((txn: any, index: number) => {
                      const status = statusConfig[txn.status] || statusConfig["pending"];
                      const StatusIcon = status.icon;
                      const isDebit = txn.type === "debit";

                      return (
                        <motion.div
                          key={txn.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ delay: index * 0.05 }}
                          className="p-4 md:p-5 hover:bg-muted/30 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="flex items-start gap-4 flex-1">
                            <div className={`p-2.5 rounded-full ${isDebit ? "bg-red-500/10 text-red-500" : "bg-green-500/10 text-green-500"}`}>
                              {isDebit ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                            </div>
                            <div>
                              <p className="font-semibold text-foreground text-sm md:text-base">{txn.description || "Transaction"}</p>
                              <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                                <span className="font-mono">{txn.id.slice(0, 8)}...</span>
                                <span>•</span>
                                <span>{new Date(txn.created_at).toLocaleDateString()}</span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <Building2 className="w-3 h-3" />
                                  {txn.method || "EWA Wallet"}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between md:justify-end gap-4 md:gap-6 pl-14 md:pl-0">
                            <div className="text-right">
                              <p className={`font-bold text-sm md:text-base ${isDebit ? "text-foreground" : "text-green-600 dark:text-green-400"}`}>
                                {isDebit ? "-" : "+"}{formatNaira(txn.amount || 0)}
                              </p>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium mt-1 ${status.bg} ${status.color}`}>
                                <StatusIcon className="w-3 h-3" />
                                {status.label}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-muted flex items-center justify-center">
                    <Search className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="text-lg font-bold mb-1">No transactions found</h3>
                  <p className="text-sm text-muted-foreground">
                    {transactions.length === 0 ? "You haven't made any transactions yet." : "Try adjusting your search or filter criteria."}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right: Withdrawal Info & Escrow Notice */}
          <div className="space-y-6">
            
            {/* ✅ NEW: Manual Withdrawal Notice */}
            <div className="glass p-6 rounded-2xl border border-yellow-500/20 bg-yellow-500/5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-yellow-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-foreground mb-1">Manual Payout Notice</h4>
                  <p className="text-sm text-muted-foreground mb-3">
                    Withdrawals are processed manually by our admin team via direct bank transfer.
                  </p>
                  <ul className="space-y-2 text-xs text-muted-foreground">
                    <li className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-yellow-500" /> Allow a <strong>minimum of 30 minutes</strong> for funds to reflect.
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-3.5 h-3.5 text-green-500" /> Ensure your bank details are updated in your Account Settings.
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Escrow Protection Info */}
            <div className="glass p-6 rounded-2xl border border-orange-500/20 bg-orange-500/5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-orange-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-foreground mb-1">Escrow Protection</h4>
                  <p className="text-sm text-muted-foreground mb-3">
                    Your earnings are held securely in escrow until the customer or admin confirms the delivery using the 4-digit code.
                  </p>
                  <ul className="space-y-2 text-xs text-muted-foreground">
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-3.5 h-3.5 text-green-500" /> Funds released instantly upon confirmation
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-3.5 h-3.5 text-green-500" /> 100% secure and transparent
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ✅ Withdrawal Request Modal */}
      <AnimatePresence>
        {showWithdrawModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => !isWithdrawing && setShowWithdrawModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl border border-border">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Banknote className="w-6 h-6 text-orange-500" /> Request Withdrawal
                  </h3>
                  <button onClick={() => setShowWithdrawModal(false)} disabled={isWithdrawing} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4 mb-6">
                  <div className="p-4 bg-green-500/10 rounded-xl border border-green-500/20">
                    <p className="text-sm text-muted-foreground mb-1">Available Balance</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-400">{formatNaira(walletBalance)}</p>
                  </div>

                  {/* ✅ 30-Minute Notice in Modal */}
                  <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-yellow-700 dark:text-yellow-400">
                      <strong>Manual Processing:</strong> Please allow a <strong>minimum of 30 minutes</strong> for the admin team to verify and transfer funds to your registered bank account.
                    </p>
                  </div>

                  <form onSubmit={handleWithdrawRequest} className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Withdrawal Amount (₦) <span className="text-red-500">*</span></label>
                      <input
                        type="number"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 text-lg font-bold"
                        placeholder="0.00"
                        required
                        disabled={isWithdrawing}
                      />
                    </div>
                  </form>
                </div>

                <div className="flex gap-3">
                  <button 
                    onClick={() => setShowWithdrawModal(false)}
                    disabled={isWithdrawing}
                    className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleWithdrawRequest}
                    disabled={isWithdrawing || !withdrawAmount}
                    className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isWithdrawing ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</>
                    ) : (
                      <><KeyRound className="w-4 h-4" /> Submit Request</>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}