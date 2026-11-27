"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams, useRouter } from "next/navigation";
import { 
  Truck, MapPin, Wallet, Star, Navigation, Phone, 
  CheckCircle, Clock, AlertCircle, Calendar, TrendingUp, Power,
  Package, Settings, Loader2, DollarSign, X, Key, Wrench, LogOut,
  Building2, KeyRound, AlertTriangle, RefreshCw, Plus
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/components/providers/toast-provider";
import { createClient } from "@/lib/supabase/client";
import { logout } from "@/app/actions/auth";
import { sendOtp, verifyOtp } from "@/app/actions/otp";
import { 
  getAvailableEquipmentDeliveries, 
  requestEquipmentDelivery, 
  updateEquipmentDeliveryStatus,
  getMyEquipmentDeliveries
} from "@/app/actions/equipment-driver";
import MagneticButton from "@/components/magnetic-button";
import NotificationBell from "@/components/notification-bell";

interface EquipmentJob {
  id: string;
  start_date: string;
  end_date: string;
  total_rental_cost: number;
  caution_fee_paid: number;
  delivery_status: string;
  delivery_driver_bid: number | null;
  created_at: string;
  equipment_listings: { name: string; location_state: string; category_name: string } | null;
  profiles: { full_name: string; phone: string } | null;
}

const NIGERIAN_BANKS = [
  "Access Bank", "Citibank", "Ecobank", "Fidelity Bank", "First Bank",
  "First City Monument Bank (FCMB)", "Globus Bank", "Guaranty Trust Bank (GTBank)",
  "Heritage Bank", "Jaiz Bank", "Keystone Bank", "Kuda Bank", "Opay",
  "Palmpay", "Polaris Bank", "Providus Bank", "Stanbic IBTC Bank",
  "Standard Chartered Bank", "Sterling Bank", "SunTrust Bank",
  "Titan Trust Bank", "Union Bank", "United Bank for Africa (UBA)",
  "Unity Bank", "Wema Bank", "Zenith Bank"
];

export default function EquipmentDriverDashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addToast } = useToast();
  const supabase = createClient();
  
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [availableJobs, setAvailableJobs] = useState<EquipmentJob[]>([]);
  const [activeDeliveries, setActiveDeliveries] = useState<EquipmentJob[]>([]);
  
  const [driverName, setDriverName] = useState("Driver");
  const [driverState, setDriverState] = useState("");
  
  const urlTab = searchParams.get("tab") as "jobs" | "deliveries" | "earnings" | "settings" | null;
  const [activeTab, setActiveTab] = useState<"jobs" | "deliveries" | "earnings" | "settings">(
    urlTab && ["jobs", "deliveries", "earnings", "settings"].includes(urlTab) ? urlTab : "jobs"
  );

  const handleTabChange = (tab: "jobs" | "deliveries" | "earnings" | "settings") => {
    setActiveTab(tab);
    router.push(`/dashboard/equipment-driver?tab=${tab}`, { scroll: false });
  };
  
  const [showBidModal, setShowBidModal] = useState(false);
  const [selectedJob, setSelectedJob] = useState<EquipmentJob | null>(null);
  const [bidAmount, setBidAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ✅ NEW: Earnings & Withdrawal States
  const [availableBalance, setAvailableBalance] = useState(0);
  const [heldBalance, setHeldBalance] = useState(0);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [accountDetails, setAccountDetails] = useState({
    bankName: "",
    accountNumber: "",
    accountName: "",
  });
  const [isSavingAccount, setIsSavingAccount] = useState(false);
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [isRequestingWithdrawal, setIsRequestingWithdrawal] = useState(false);

  // ✅ NEW: OTP Security States
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpAction, setOtpAction] = useState<"withdrawal" | "update_bank" | null>(null);
  const [otp, setOtp] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpSessionId, setOtpSessionId] = useState<string | null>(null);

  useEffect(() => {
    fetchDriverData();
  }, []);

  // ✅ Auto-refresh earnings when on earnings tab
  useEffect(() => {
    if (activeTab === "earnings") {
      loadEarnings();
      loadAccountDetails();
      loadWithdrawals();

      const interval = setInterval(() => {
        loadEarnings();
        loadWithdrawals();
      }, 20000);

      return () => clearInterval(interval);
    }
  }, [activeTab]);

  async function fetchDriverData() {
    setIsLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setIsLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, state")
      .eq("id", user.id)
      .single();

    setDriverName(profile?.full_name || user.email?.split('@')[0] || "Equipment Driver");
    if (profile?.state) setDriverState(profile.state);

    const jobsResult = await getAvailableEquipmentDeliveries();
    if (!jobsResult.error) setAvailableJobs(jobsResult.jobs || []);

    const deliveriesResult = await getMyEquipmentDeliveries();
    if (!deliveriesResult.error) setActiveDeliveries(deliveriesResult.jobs || []);
    
    setIsLoading(false);
  }

  // ✅ NEW: Load Earnings
  async function loadEarnings() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    console.log("🔍 Loading equipment driver earnings for user:", user.id);

    // Fetch all equipment bookings where this driver is assigned
    const { data: bookingsData, error } = await supabase
      .from("equipment_bookings")
      .select("id, delivery_driver_bid, delivery_status, is_settled")
      .eq("delivery_driver_id", user.id);

    if (error) {
      console.error("❌ Error loading equipment driver earnings:", error);
      return;
    }

    if (bookingsData) {
      // HELD = deliveries completed but not yet settled by admin
      const heldTotal = bookingsData
        .filter((b: any) => b.delivery_status === "delivered" && !b.is_settled)
        .reduce((sum: number, b: any) => sum + (b.delivery_driver_bid || 0), 0);

      // SETTLED = admin has processed the settlement
      const settledTotal = bookingsData
        .filter((b: any) => b.delivery_status === "delivered" && b.is_settled)
        .reduce((sum: number, b: any) => sum + (b.delivery_driver_bid || 0), 0);

      // Fetch total withdrawn amount
      const { data: withdrawalData } = await supabase
        .from("withdrawal_requests")
        .select("amount")
        .eq("user_id", user.id)
        .eq("role", "equipment_driver")
        .in("status", ["pending", "approved"]);

      const totalClaimed = withdrawalData?.reduce((sum: number, w: any) => sum + (w.amount || 0), 0) || 0;
      const availableTotal = Math.max(0, settledTotal - totalClaimed);

      console.log("✅ Calculated earnings - Held:", heldTotal, "Available:", availableTotal, "Claimed:", totalClaimed);
      setHeldBalance(heldTotal);
      setAvailableBalance(availableTotal);
    }
  }

  // ✅ NEW: Load Account Details
  async function loadAccountDetails() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("equipment_driver_profiles")
      .select("bank_name, account_number, account_name")
      .eq("user_id", user.id)
      .single();

    if (data && !error) {
      setAccountDetails({
        bankName: data.bank_name || "",
        accountNumber: data.account_number || "",
        accountName: data.account_name || "",
      });
    }
  }

  // ✅ NEW: Load Withdrawals
  async function loadWithdrawals() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("withdrawal_requests")
      .select("*")
      .eq("user_id", user.id)
      .eq("role", "equipment_driver")
      .order("created_at", { ascending: false });

    if (data) setWithdrawals(data);
  }

  const handleOpenBidModal = (job: EquipmentJob) => {
    setSelectedJob(job);
    setBidAmount(job.delivery_driver_bid ? job.delivery_driver_bid.toString() : "");
    setShowBidModal(true);
  };

  const handleSubmitRequest = async () => {
    if (!selectedJob || !bidAmount || parseFloat(bidAmount) <= 0) {
      addToast({ type: "error", title: "Invalid Amount", message: "Please enter a valid delivery fee." });
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await requestEquipmentDelivery(selectedJob.id, parseFloat(bidAmount));
      if (result.error) {
        addToast({ type: "error", title: "Error", message: result.error });
        return;
      }
      addToast({ type: "success", title: "Request Submitted! 🎉", message: "You have been assigned to this delivery." });
      setShowBidModal(false);
      await fetchDriverData();
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "Failed to submit request" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (jobId: string, newStatus: string) => {
    const result = await updateEquipmentDeliveryStatus(jobId, newStatus);
    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Status Updated! ✅", message: `Delivery marked as ${newStatus.replace(/_/g, " ")}.` });
      await fetchDriverData();
    }
  };

  const formatNaira = (amount: number) => {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount || 0);
  };

  const toggleOnlineStatus = () => {
    setIsOnline(!isOnline);
    addToast({ 
      type: !isOnline ? "success" : "info", 
      title: !isOnline ? "You are now Online" : "You are now Offline", 
      message: !isOnline ? "You will start receiving equipment delivery requests." : "You will no longer receive new requests." 
    });
  };

  // ✅ NEW: OTP Sending Logic
  const handleSendOtp = async () => {
    setIsSendingOtp(true);
    try {
      const result = await sendOtp(otpAction || "withdrawal");
      if (result.error) {
        addToast({ type: "error", title: "OTP Failed", message: result.error });
        setShowOtpModal(false);
      } else {
        setOtpSessionId(result.sessionId || null);
        addToast({ type: "success", title: "OTP Sent", message: "A 6-digit code has been sent to your registered email/phone." });
      }
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "Failed to send OTP" });
      setShowOtpModal(false);
    } finally {
      setIsSendingOtp(false);
    }
  };

  // ✅ NEW: Initiate Withdrawal (Triggers OTP)
  const handleInitiateWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(withdrawalAmount);
    if (isNaN(amount) || amount <= 0) {
      addToast({ type: "error", title: "Error", message: "Please enter a valid amount." });
      return;
    }
    if (amount > availableBalance) {
      addToast({ type: "error", title: "Error", message: "Insufficient available balance." });
      return;
    }
    if (!accountDetails.bankName) {
      addToast({ type: "error", title: "Error", message: "Please set up your account details first." });
      return;
    }
    setOtpAction("withdrawal");
    setShowOtpModal(true);
    handleSendOtp();
  };

  // ✅ NEW: Verify OTP and Process Withdrawal
  const handleConfirmWithdrawal = async () => {
    if (otp.length !== 6) {
      addToast({ type: "error", title: "Invalid OTP", message: "Please enter a valid 6-digit OTP." });
      return;
    }
    setIsVerifyingOtp(true);
    
    try {
      const result = await verifyOtp(otp, otpSessionId, "withdrawal");
      
      if (result.error) {
        addToast({ type: "error", title: "Verification Failed", message: result.error });
        setIsVerifyingOtp(false);
        return;
      }

      setShowOtpModal(false);
      setOtp("");
      setOtpSessionId(null);
      
      setIsRequestingWithdrawal(true);
      const amount = parseFloat(withdrawalAmount);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setIsRequestingWithdrawal(false); return; }

      const { error } = await supabase.from("withdrawal_requests").insert({
        user_id: user.id,
        role: "equipment_driver",
        amount: amount,
        status: "pending",
        bank_name: accountDetails.bankName,
        account_number: accountDetails.accountNumber,
        account_name: accountDetails.accountName,
      });

      if (error) {
        addToast({ type: "error", title: "Error", message: error.message || "Failed to request withdrawal." });
      } else {
        addToast({ type: "success", title: "Success! 🎉", message: "Withdrawal request submitted. Admin will process it within 30 minutes." });
        setShowWithdrawalModal(false);
        setWithdrawalAmount("");
        loadWithdrawals();
        loadEarnings();
      }
      setIsRequestingWithdrawal(false);
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "OTP verification failed" });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // ✅ NEW: Initiate Bank Update (Triggers OTP)
  const handleInitiateBankUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    setOtpAction("update_bank");
    setShowOtpModal(true);
    handleSendOtp();
  };

  // ✅ NEW: Verify OTP and Save Bank Details
  const handleConfirmBankUpdate = async () => {
    if (otp.length !== 6) {
      addToast({ type: "error", title: "Invalid OTP", message: "Please enter a valid 6-digit OTP." });
      return;
    }
    setIsVerifyingOtp(true);
    
    try {
      const result = await verifyOtp(otp, otpSessionId, "update_bank");
      
      if (result.error) {
        addToast({ type: "error", title: "Verification Failed", message: result.error });
        setIsVerifyingOtp(false);
        return;
      }

      setShowOtpModal(false);
      setOtp("");
      setOtpSessionId(null);
      
      setIsSavingAccount(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { error } = await supabase
          .from("equipment_driver_profiles")
          .upsert({
            user_id: user.id,
            bank_name: accountDetails.bankName,
            account_number: accountDetails.accountNumber,
            account_name: accountDetails.accountName,
            updated_at: new Date().toISOString(),
          });

        if (error) throw error;

        addToast({ 
          type: "success", 
          title: "Details Saved! ✅", 
          message: "Your bank account details have been updated successfully." 
        });
      } catch (error: any) {
        addToast({ type: "error", title: "Error", message: error.message || "Failed to save details" });
      } finally {
        setIsSavingAccount(false);
      }
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "OTP verification failed" });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  if (isLoading) {
    return (
      <div className="pt-24 px-4 md:px-6 max-w-7xl mx-auto flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="pt-24 pb-12 px-4 md:px-6 max-w-7xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-background/50 backdrop-blur-sm p-4 rounded-2xl border border-border">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Equipment Driver Dashboard</h1>
            <p className="text-muted-foreground mt-1">
              Welcome back, <span className="text-foreground font-bold text-lg">{driverName}</span>. 
              {driverState && <span className="text-orange-500 font-medium"> Operating in: {driverState}</span>}
            </p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <button 
              onClick={toggleOnlineStatus}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-all cursor-pointer shadow-lg text-sm ${
                isOnline ? "bg-green-500 text-white shadow-green-500/20 hover:bg-green-600" : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              <Power className={`w-4 h-4 ${isOnline ? "animate-pulse" : ""}`} />
              {isOnline ? "Online" : "Offline"}
            </button>

            <NotificationBell />

            <form action={logout} className="inline">
              <button 
                type="submit"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-all cursor-pointer shadow-lg text-sm"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </form>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-2">
          <button
            onClick={() => handleTabChange("jobs")}
            className={`px-4 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2 ${
              activeTab === "jobs" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <Wrench className="w-4 h-4" /> Available Deliveries
          </button>
          <button
            onClick={() => handleTabChange("deliveries")}
            className={`px-4 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2 ${
              activeTab === "deliveries" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <Truck className="w-4 h-4" /> My Deliveries
          </button>
          <button
            onClick={() => handleTabChange("earnings")}
            className={`px-4 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2 ${
              activeTab === "earnings" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <Wallet className="w-4 h-4" /> Earnings & Withdrawals
          </button>
        </div>

        <AnimatePresence mode="wait">
          {/* Available Jobs Tab */}
          {activeTab === "jobs" && (
            <motion.div key="jobs" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-4">
              {availableJobs.length > 0 ? availableJobs.map((job) => (
                <motion.div key={job.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-xl p-6 bg-orange-500/5 hover:bg-orange-500/10 transition-all">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-bold">{job.equipment_listings?.name || "Equipment"}</h3>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">Needs Driver</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{job.equipment_listings?.category_name} • {job.equipment_listings?.location_state}</p>
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4 mb-4">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Pickup Location</p>
                        <p className="text-sm font-medium">{job.equipment_listings?.location_state}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Rental Period</p>
                        <p className="text-sm font-medium">{new Date(job.start_date).toLocaleDateString()} - {new Date(job.end_date).toLocaleDateString()}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-4 mt-4 border-t border-border">
                    <div className="flex flex-col">
                      <span className="text-xs text-muted-foreground">Customer</span>
                      <span className="text-sm font-bold text-foreground">{job.profiles?.full_name || "Unknown"}</span>
                    </div>
                    <MagneticButton onClick={() => handleOpenBidModal(job)} className="px-6 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-bold hover:bg-orange-600 transition-colors shadow-lg shadow-orange-500/20 flex items-center gap-2">
                      <DollarSign className="w-4 h-4" /> Request Delivery
                    </MagneticButton>
                  </div>
                </motion.div>
              )) : (
                <div className="glass p-12 rounded-2xl text-center bg-muted/20">
                  <Wrench className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-bold mb-2">No Available Deliveries</h3>
                  <p className="text-muted-foreground">Check back later or ensure you are Online to receive requests.</p>
                </div>
              )}
            </motion.div>
          )}

          {/* My Deliveries Tab */}
          {activeTab === "deliveries" && (
            <motion.div key="deliveries" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-8">
              {activeDeliveries.length > 0 ? activeDeliveries.map((job) => (
                <div key={job.id} className="glass p-6 rounded-2xl bg-orange-500/5 relative overflow-hidden border border-orange-500/20">
                  <div className="relative z-10">
                    <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                            job.delivery_status === "in_transit" ? "bg-blue-500 text-white" : 
                            job.delivery_status === "delivered" ? "bg-green-500 text-white" : "bg-orange-500 text-white"
                          }`}>
                            {job.delivery_status.replace(/_/g, " ").toUpperCase()}
                          </span>
                        </div>
                        <h2 className="text-xl font-bold">{job.equipment_listings?.name}</h2>
                        <p className="text-sm text-muted-foreground">{job.equipment_listings?.category_name}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground mb-1">Delivery Fee</p>
                        <p className="text-2xl font-bold text-green-600 dark:text-green-400">{formatNaira(job.delivery_driver_bid || 0)}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-4 mb-6 p-4 bg-background/50 rounded-xl">
                      <div className="flex flex-col items-center pt-1">
                        <div className="w-3 h-3 rounded-full bg-orange-500 ring-4 ring-orange-500/20" />
                        <div className="w-0.5 h-12 bg-muted my-1" />
                        <div className="w-3 h-3 rounded-full bg-green-500 ring-4 ring-green-500/20" />
                      </div>
                      <div className="flex-1 space-y-6">
                        <div>
                          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-0.5">Pickup</p>
                          <p className="text-sm font-semibold text-foreground">{job.equipment_listings?.location_state}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-0.5">Customer</p>
                          <p className="text-sm font-semibold text-foreground">{job.profiles?.full_name}</p>
                          <p className="text-xs text-muted-foreground">{job.profiles?.phone}</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6">
                      <a href={`tel:${job.profiles?.phone}`} className="flex items-center justify-center gap-2 py-3 bg-muted hover:bg-muted/80 rounded-xl font-medium transition-colors cursor-pointer">
                        <Phone className="w-4 h-4" /> Contact Customer
                      </a>
                      
                      {job.delivery_status === "driver_assigned" && (
                        <MagneticButton onClick={() => handleUpdateStatus(job.id, "in_transit")} className="flex items-center justify-center gap-2 py-3 bg-blue-500 text-white rounded-xl font-semibold hover:bg-blue-600 transition-colors shadow-lg shadow-blue-500/20">
                          <Navigation className="w-4 h-4" /> Start Trip
                        </MagneticButton>
                      )}
                      
                      {job.delivery_status === "in_transit" && (
                        <MagneticButton onClick={() => handleUpdateStatus(job.id, "delivered")} className="flex items-center justify-center gap-2 py-3 bg-green-500 text-white rounded-xl font-semibold hover:bg-green-600 transition-colors shadow-lg shadow-green-500/20">
                          <CheckCircle className="w-4 h-4" /> Mark Delivered
                        </MagneticButton>
                      )}

                      {job.delivery_status === "delivered" && (
                        <div className="flex items-center justify-center gap-2 py-3 bg-green-500/10 text-green-600 rounded-xl font-semibold border border-green-500/20">
                          <CheckCircle className="w-4 h-4" /> Completed
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )) : (
                <div className="glass p-8 rounded-2xl text-center bg-muted/20">
                  <Truck className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
                  <h3 className="text-lg font-bold mb-1">No Active Deliveries</h3>
                  <p className="text-sm text-muted-foreground">You don't have any active equipment deliveries right now.</p>
                </div>
              )}
            </motion.div>
          )}

          {/* ✅ UPDATED: Earnings & Withdrawals Tab */}
          {activeTab === "earnings" && (
            <motion.div key="earnings" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                {/* Account Details Card */}
                <div className="glass p-6 rounded-2xl">
                  <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-orange-500" /> Bank Account Details
                  </h3>
                  <form onSubmit={handleInitiateBankUpdate} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Bank Name <span className="text-red-500">*</span></label>
                      <select 
                        value={accountDetails.bankName} 
                        onChange={(e) => setAccountDetails({...accountDetails, bankName: e.target.value})} 
                        className="w-full px-3 py-2.5 bg-muted/50 rounded-lg outline-none focus:ring-2 focus:ring-orange-500/20 appearance-none cursor-pointer text-sm" 
                        required
                      >
                        <option value="" disabled>Select your bank</option>
                        {NIGERIAN_BANKS.map((bank) => (<option key={bank} value={bank}>{bank}</option>))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Account Number <span className="text-red-500">*</span></label>
                      <input 
                        type="text" 
                        value={accountDetails.accountNumber} 
                        onChange={(e) => setAccountDetails({...accountDetails, accountNumber: e.target.value})} 
                        className="w-full px-3 py-2.5 bg-muted/50 rounded-lg outline-none focus:ring-2 focus:ring-orange-500/20 text-sm" 
                        placeholder="0123456789" 
                        maxLength={10} 
                        required 
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Account Name <span className="text-red-500">*</span></label>
                      <input 
                        type="text" 
                        value={accountDetails.accountName} 
                        onChange={(e) => setAccountDetails({...accountDetails, accountName: e.target.value})} 
                        className="w-full px-3 py-2.5 bg-muted/50 rounded-lg outline-none focus:ring-2 focus:ring-orange-500/20 text-sm" 
                        placeholder="Account Name" 
                        required 
                      />
                    </div>
                    <button 
                      type="submit" 
                      disabled={isSavingAccount} 
                      className="w-full py-3 bg-orange-500 text-white rounded-lg font-bold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20"
                    >
                      {isSavingAccount ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                      ) : (
                        <><KeyRound className="w-4 h-4" /> Verify OTP & Save Details</>
                      )}
                    </button>
                    <p className="text-xs text-muted-foreground text-center">
                      🔒 A 6-digit OTP will be sent to your registered contact for security verification.
                    </p>
                  </form>
                </div>

                {/* Withdrawals Card */}
                <div className="glass p-6 rounded-2xl">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                      <Wallet className="w-5 h-5 text-green-500" /> Withdrawals
                    </h3>
                    <button 
                      onClick={() => setShowWithdrawalModal(true)} 
                      className="px-4 py-2 bg-green-500 text-white rounded-lg font-bold hover:bg-green-600 transition-colors flex items-center gap-2 cursor-pointer shadow-lg shadow-green-500/20 text-sm"
                    >
                      <Plus className="w-4 h-4" /> Request
                    </button>
                  </div>
                  <div className="space-y-3 mb-6">
                    {/* Held Balance */}
                    <div className="p-4 bg-yellow-500/10 rounded-xl flex justify-between items-center">
                      <div>
                        <span className="text-sm text-muted-foreground block">Held (Pending Settlement)</span>
                        <span className="text-xs text-muted-foreground">Released after admin settles</span>
                      </div>
                      <span className="text-2xl font-bold text-yellow-500">{formatNaira(heldBalance)}</span>
                    </div>
                    {/* Available Balance */}
                    <div className="p-4 bg-green-500/10 rounded-xl flex justify-between items-center">
                      <div>
                        <span className="text-sm text-muted-foreground block">Available Balance</span>
                        <span className="text-xs text-muted-foreground">Ready for withdrawal</span>
                      </div>
                      <span className="text-2xl font-bold text-green-500">{formatNaira(availableBalance)}</span>
                    </div>
                    {/* Pending Withdrawals */}
                    <div className="p-4 bg-blue-500/10 rounded-xl flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Pending Withdrawals</span>
                      <span className="text-xl font-bold text-blue-500">
                        {formatNaira(withdrawals.filter(w => w.status === "pending").reduce((sum: number, w: any) => sum + (w.amount || 0), 0))}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ✅ 30-Minute Manual Payout Notice */}
              <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-yellow-700 dark:text-yellow-300">Manual Payout Notice</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Withdrawals are processed manually by our admin team via direct bank transfer. Please allow a <strong>minimum of 30 minutes</strong> for the funds to reflect in your account after approval. You can only withdraw funds that have been settled by admin after delivery confirmation.
                  </p>
                </div>
              </div>

              {/* Manual Refresh Button + Recent Withdrawal Requests */}
              <div className="glass rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold">Recent Requests</h3>
                  <button 
                    onClick={() => { loadEarnings(); loadWithdrawals(); addToast({ type: "success", title: "Refreshed", message: "Earnings updated." }); }}
                    className="flex items-center gap-2 px-3 py-1.5 bg-muted hover:bg-muted/80 rounded-lg text-sm font-medium transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" /> Refresh
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground border-b border-border">
                      <tr>
                        <th className="text-left p-3 font-medium">Date</th>
                        <th className="text-left p-3 font-medium">Amount</th>
                        <th className="text-left p-3 font-medium">Bank Account</th>
                        <th className="text-left p-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {withdrawals.length === 0 ? (
                        <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">No withdrawal requests yet.</td></tr>
                      ) : (
                        withdrawals.map((w: any) => (
                          <tr key={w.id} className="border-b border-muted/30 hover:bg-muted/20 transition-colors">
                            <td className="p-3">{new Date(w.created_at).toLocaleDateString()}</td>
                            <td className="p-3 font-semibold">{formatNaira(w.amount)}</td>
                            <td className="p-3 text-muted-foreground">{w.account_number} ({w.bank_name})</td>
                            <td className="p-3">
                              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                                w.status === "approved" ? "bg-green-500/10 text-green-600" :
                                w.status === "rejected" ? "bg-red-500/10 text-red-600" : "bg-yellow-500/10 text-yellow-600"
                              }`}>
                                {w.status.charAt(0).toUpperCase() + w.status.slice(1)}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Bid / Request Modal */}
      <AnimatePresence>
        {showBidModal && selectedJob && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isSubmitting && setShowBidModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2"><DollarSign className="w-6 h-6 text-orange-500" /> Request Delivery</h3>
                  <button onClick={() => setShowBidModal(false)} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
                </div>
                <div className="space-y-4 mb-6">
                  <div className="p-4 bg-muted/50 rounded-xl">
                    <p className="text-xs text-muted-foreground mb-1">Equipment</p>
                    <p className="font-bold">{selectedJob.equipment_listings?.name}</p>
                    <p className="text-sm text-muted-foreground">{selectedJob.equipment_listings?.category_name}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Your Delivery Fee (₦) <span className="text-red-500">*</span></label>
                    <input type="number" value={bidAmount} onChange={(e) => setBidAmount(e.target.value)} className="w-full px-4 py-3 bg-muted/50 rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 transition-all text-lg font-bold" placeholder="e.g. 25000" disabled={isSubmitting} />
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowBidModal(false)} disabled={isSubmitting} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
                  <MagneticButton onClick={handleSubmitRequest} disabled={isSubmitting || !bidAmount} className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                    {isSubmitting ? (<><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</>) : (<><CheckCircle className="w-4 h-4" /> Submit Request</>)}
                  </MagneticButton>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ✅ NEW: Withdrawal Request Modal with 30-Minute Warning */}
      <AnimatePresence>
        {showWithdrawalModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => !isRequestingWithdrawal && setShowWithdrawalModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Wallet className="w-6 h-6 text-green-500" /> Request Withdrawal
                  </h3>
                  <button 
                    onClick={() => setShowWithdrawalModal(false)}
                    disabled={isRequestingWithdrawal}
                    className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* 30-Minute Warning */}
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl mb-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-yellow-700 dark:text-yellow-300">Manual Payout Notice</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Please allow a <strong>minimum of 30 minutes</strong> for the funds to reflect in your bank account. Withdrawals are processed manually by our admin team.
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-green-500/10 rounded-xl mb-6">
                  <p className="text-sm text-muted-foreground">Available Balance</p>
                  <p className="text-2xl font-bold text-green-500">{formatNaira(availableBalance)}</p>
                </div>

                <form onSubmit={handleInitiateWithdrawal} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Withdrawal Amount (₦) <span className="text-red-500">*</span></label>
                    <input
                      type="number"
                      value={withdrawalAmount}
                      onChange={(e) => setWithdrawalAmount(e.target.value)}
                      className="w-full px-4 py-3 bg-muted/50 rounded-xl outline-none focus:ring-2 focus:ring-green-500/20 text-lg font-bold"
                      placeholder="0.00"
                      required
                      disabled={isRequestingWithdrawal}
                    />
                  </div>

                  <div className="p-4 bg-muted/30 rounded-xl text-sm text-muted-foreground">
                    <p className="font-semibold text-foreground mb-2">Funds will be sent to:</p>
                    <p>{accountDetails.bankName || "No bank account set"}</p>
                    <p>{accountDetails.accountNumber || "****"}</p>
                    <p>{accountDetails.accountName || "****"}</p>
                    {!accountDetails.bankName && (
                      <button 
                        type="button"
                        onClick={() => { setShowWithdrawalModal(false); setActiveTab("earnings"); }}
                        className="mt-2 text-orange-500 hover:underline font-medium"
                      >
                        Update Account Details
                      </button>
                    )}
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button 
                      type="button"
                      onClick={() => setShowWithdrawalModal(false)}
                      disabled={isRequestingWithdrawal}
                      className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      disabled={isRequestingWithdrawal || !accountDetails.bankName}
                      className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" /> Verify OTP & Submit
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ✅ NEW: OTP Verification Modal */}
      <AnimatePresence>
        {showOtpModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => !isVerifyingOtp && setShowOtpModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-[60] flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl border border-orange-500/30">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <KeyRound className="w-6 h-6 text-orange-500" /> Security Verification
                  </h3>
                  <button 
                    onClick={() => setShowOtpModal(false)}
                    disabled={isVerifyingOtp}
                    className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-4 bg-orange-500/10 rounded-xl mb-6 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-muted-foreground">
                    {otpAction === "withdrawal" 
                      ? "For your security, please enter the 6-digit OTP to authorize this withdrawal request." 
                      : "For your security, please enter the 6-digit OTP to update your bank account details."}
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Enter OTP <span className="text-red-500">*</span></label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="flex-1 px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 text-center tracking-widest font-mono text-xl font-bold"
                        placeholder="000000"
                        maxLength={6}
                        autoFocus
                        disabled={isVerifyingOtp}
                      />
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={isSendingOtp || isVerifyingOtp}
                        className="px-4 py-3 bg-muted hover:bg-muted/80 border border-border rounded-xl text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isSendingOtp ? <Loader2 className="w-4 h-4 animate-spin" /> : "Resend"}
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button 
                      type="button"
                      onClick={() => setShowOtpModal(false)}
                      disabled={isVerifyingOtp}
                      className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={otpAction === "withdrawal" ? handleConfirmWithdrawal : handleConfirmBankUpdate}
                      disabled={isVerifyingOtp || otp.length !== 6}
                      className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isVerifyingOtp ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> Verifying...</>
                      ) : (
                        <><CheckCircle className="w-4 h-4" /> Verify & Proceed</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}