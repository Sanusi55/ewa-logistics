"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Plus, Trash2, Edit2, Camera, X, CheckCircle, AlertCircle, 
  Loader2, Wrench, MapPin, DollarSign, FileText, Calendar, 
  Check, XCircle, AlertTriangle, Upload, FileImage, Truck, CalendarClock,
  Navigation, Wallet, Building2, KeyRound, Minus, Clock, CreditCard,
  RefreshCw
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/toast-provider";
import DashboardLayout from "@/components/dashboard-layout";
import MagneticButton from "@/components/magnetic-button";
import { 
  createEquipmentListing, 
  deleteEquipmentListing,
  updateEquipmentListing,
  acceptEquipmentBooking,
  rejectEquipmentBooking,
  confirmEquipmentReturn,
  raiseEquipmentDispute,
  requestDeliveryDriver,
  approveRentalExtension,
  rejectRentalExtension,
  runOverdueChecksForUser
} from "@/app/actions/equipment";
import { sendOtp, verifyOtp } from "@/app/actions/otp";

const CATEGORIES = [
  "Concrete Mixer", "Excavator", "Wheel Loader", "Grader", "Roller"
];

const STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT (Abuja)",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara",
  "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara"
];

const NIGERIAN_BANKS = [
  "Access Bank", "Citibank", "Ecobank", "Fidelity Bank", "First Bank",
  "First City Monument Bank (FCMB)", "Globus Bank", "Guaranty Trust Bank (GTBank)",
  "Heritage Bank", "Jaiz Bank", "Keystone Bank", "Kuda Bank", "Opay",
  "Palmpay", "Polaris Bank", "Providus Bank", "Stanbic IBTC Bank",
  "Standard Chartered Bank", "Sterling Bank", "SunTrust Bank",
  "Titan Trust Bank", "Union Bank", "United Bank for Africa (UBA)",
  "Unity Bank", "Wema Bank", "Zenith Bank"
];

export default function EquipmentOwnerDashboard() {
  const { addToast } = useToast();
  const supabase = createClient();
  
  const [activeTab, setActiveTab] = useState<"listings" | "bookings" | "earnings">("listings");
  
  // Listings State
  const [listings, setListings] = useState<any[]>([]);
  const [isLoadingListings, setIsLoadingListings] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmittingListing, setIsSubmittingListing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Edit Listing State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedListingForEdit, setSelectedListingForEdit] = useState<any>(null);
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(null);
  const [isEditingListing, setIsEditingListing] = useState(false);

  // Bookings State
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(true);

  // Dispute Modal State
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [selectedBookingForDispute, setSelectedBookingForDispute] = useState<any>(null);
  const [disputeDescription, setDisputeDescription] = useState("");
  const [disputeFile, setDisputeFile] = useState<File | null>(null);
  const [isDisputeSubmitting, setIsDisputeSubmitting] = useState(false);

  // Extension Modal States
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [selectedBookingForAction, setSelectedBookingForAction] = useState<any>(null);
  const [extraDays, setExtraDays] = useState(1);
  const [extraCost, setExtraCost] = useState(0);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  // ✅ Earnings & Withdrawal States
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

  // ✅ OTP Security States
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpAction, setOtpAction] = useState<"withdrawal" | "update_bank" | null>(null);
  const [otp, setOtp] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpSessionId, setOtpSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === "listings") fetchListings();
    else if (activeTab === "bookings") fetchBookings();
    else if (activeTab === "earnings") {
      loadOwnerEarnings();
      loadAccountDetails();
      loadWithdrawals();
    }
  }, [activeTab]);

  // ✅ FIXED: Added soft-delete filter
  async function fetchListings() {
    setIsLoadingListings(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("equipment_listings")
      .select(`id, name, daily_rate, caution_fee, location_state, location_lga, status, is_available, photos, equipment_categories (name), weekly_rate, monthly_rate, operator_fee, includes_operator, includes_fuel, delivery_charge, min_rental_days, terms_and_conditions`)
      .eq("owner_id", user.id)
      .is("deleted_at", null) // ✅ Only show non-deleted listings
      .order("created_at", { ascending: false });

    if (error) addToast({ type: "error", title: "Error", message: "Failed to load listings." });
    else setListings(data || []);
    setIsLoadingListings(false);
  }

  async function fetchBookings() {
    setIsLoadingBookings(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setIsLoadingBookings(false);
      return;
    }

    console.log("⏰ Running overdue status check for owner...");
    const overdueResult = await runOverdueChecksForUser();
    
    if (overdueResult.success && overdueResult.updatedCount > 0) {
      addToast({ 
        type: "warning", 
        title: "Overdue Rentals Detected", 
        message: `${overdueResult.updatedCount} rental(s) have been marked as overdue with extra charges applied.` 
      });
    }

    const { data: listingsData, error: listingsError } = await supabase
      .from("equipment_listings")
      .select("id, name, daily_rate")
      .eq("owner_id", user.id);
      
    if (listingsError) console.error("❌ Error fetching listings:", listingsError);
    
    const listingIds = listingsData?.map((l: any) => l.id) || [];
    const listingMap: Record<string, any> = {};
    listingsData?.forEach((l: any) => { listingMap[l.id] = l; });
    
    if (listingIds.length === 0) {
      setBookings([]);
      setIsLoadingBookings(false);
      return;
    }

    const { data: bookingsData, error: bookingsError } = await supabase
      .from("equipment_bookings")
      .select(`
        id, listing_id, customer_id, start_date, end_date, status, 
        total_rental_cost, caution_fee_paid, payment_reference, created_at, delivery_status,
        overdue_charges, extension_approved, extension_rejection_reason
      `)
      .in("listing_id", listingIds)
      .order("created_at", { ascending: false });

    if (bookingsError) {
      addToast({ type: "error", title: "Error", message: `Failed: ${bookingsError.message}` });
      setIsLoadingBookings(false);
      return;
    }

    let finalBookings = bookingsData || [];
    if (finalBookings.length > 0) {
      const customerIds = [...new Set(finalBookings.map((b: any) => b.customer_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, phone")
        .in("id", customerIds);
      
      const profileMap: Record<string, any> = {};
      profiles?.forEach((p: any) => { profileMap[p.id] = p; });

      finalBookings = finalBookings.map((b: any) => ({
        ...b,
        equipment_listings: { 
          name: listingMap[b.listing_id]?.name || "Unknown Equipment",
          daily_rate: listingMap[b.listing_id]?.daily_rate || 0
        },
        profiles: profileMap[b.customer_id] || { full_name: "Unknown", phone: "No Phone" }
      }));
    }

    setBookings(finalBookings);
    setIsLoadingBookings(false);
  }

  // ✅ FIXED: Correct earnings calculation
  async function loadOwnerEarnings() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    console.log("🔍 Loading equipment owner earnings for user:", user.id);

    const { data: listingsData } = await supabase
      .from("equipment_listings")
      .select("id")
      .eq("owner_id", user.id);

    if (!listingsData || listingsData.length === 0) {
      setAvailableBalance(0);
      setHeldBalance(0);
      return;
    }

    const listingIds = listingsData.map((l: any) => l.id);

    const { data: bookingsData, error } = await supabase
      .from("equipment_bookings")
      .select("id, total_rental_cost, owner_payout_amount, is_settled, status, caution_fee_paid")
      .in("listing_id", listingIds)
      .in("status", ["completed", "disputed", "overdue"]);

    if (error) {
      console.error("❌ Error loading owner earnings:", error);
      return;
    }

    if (bookingsData) {
      // HELD = bookings NOT yet settled by admin
      const heldTotal = bookingsData
        .filter((b: any) => !b.is_settled)
        .reduce((sum: number, b: any) => sum + (b.total_rental_cost || 0), 0);

      // SETTLED = admin already processed
      const settledTotal = bookingsData
        .filter((b: any) => b.is_settled)
        .reduce((sum: number, b: any) => sum + (b.owner_payout_amount || 0), 0);

      // Fetch total withdrawn amount
      const { data: withdrawalData } = await supabase
        .from("withdrawal_requests")
        .select("amount")
        .eq("user_id", user.id)
        .eq("role", "equipment_owner")
        .in("status", ["pending", "approved"]);

      const totalClaimed = withdrawalData?.reduce((sum: number, w: any) => sum + (w.amount || 0), 0) || 0;
      const availableTotal = Math.max(0, settledTotal - totalClaimed);

      console.log("✅ Calculated earnings - Held:", heldTotal, "Available:", availableTotal, "Claimed:", totalClaimed);
      setHeldBalance(heldTotal);
      setAvailableBalance(availableTotal);
    }
  }

  async function loadAccountDetails() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("equipment_owner_profiles")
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

  async function loadWithdrawals() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("withdrawal_requests")
      .select("*")
      .eq("user_id", user.id)
      .eq("role", "equipment_owner")
      .order("created_at", { ascending: false });

    if (data) setWithdrawals(data);
  }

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
        role: "equipment_owner",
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
        loadOwnerEarnings();
      }
      setIsRequestingWithdrawal(false);
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "OTP verification failed" });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleInitiateBankUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    setOtpAction("update_bank");
    setShowOtpModal(true);
    handleSendOtp();
  };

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
          .from("equipment_owner_profiles")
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        addToast({ type: "error", title: "File Too Large", message: "Image must be less than 5MB." });
        e.target.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setPhotoPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleEditFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        addToast({ type: "error", title: "File Too Large", message: "Image must be less than 5MB." });
        e.target.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setEditPhotoPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitListing = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmittingListing(true);
    const formData = new FormData(e.currentTarget);
    const photoInput = e.currentTarget.elements.namedItem("photo") as HTMLInputElement;
    if (photoInput?.files?.[0]) formData.append("photo", photoInput.files[0]);

    const result = await createEquipmentListing(formData);
    setIsSubmittingListing(false);

    if (result.error) addToast({ type: "error", title: "Error", message: result.error });
    else {
      addToast({ type: "success", title: "Success! 🎉", message: result.message });
      setIsModalOpen(false);
      setPhotoPreview(null);
      if (photoInput) photoInput.value = "";
      fetchListings();
    }
  };

  const handleSubmitEditListing = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedListingForEdit) return;
    
    setIsEditingListing(true);
    const formData = new FormData(e.currentTarget);
    const photoInput = e.currentTarget.elements.namedItem("editPhoto") as HTMLInputElement;
    if (photoInput?.files?.[0]) formData.append("photo", photoInput.files[0]);

    const result = await updateEquipmentListing(selectedListingForEdit.id, formData);
    setIsEditingListing(false);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Updated! ✏️", message: result.message });
      setIsEditModalOpen(false);
      setEditPhotoPreview(null);
      setSelectedListingForEdit(null);
      fetchListings();
    }
  };

  const handleOpenEditModal = (listing: any) => {
    setSelectedListingForEdit(listing);
    setEditPhotoPreview(listing.photos?.[0] || null);
    setIsEditModalOpen(true);
  };

  const handleDeleteListing = async (id: string) => {
    if (!confirm("Are you sure you want to delete this listing?")) return;
    const result = await deleteEquipmentListing(id);
    if (result.error) addToast({ type: "error", title: "Error", message: result.error });
    else {
      addToast({ type: "success", title: "Deleted", message: "Listing removed successfully." });
      fetchListings();
    }
  };

  // ✅ FIXED: TypeScript error - 'result' is possibly 'undefined'
  const handleBookingAction = async (action: "accept" | "reject" | "return", bookingId: string) => {
    let result: any = null;
    if (action === "accept") result = await acceptEquipmentBooking(bookingId);
    else if (action === "reject") result = await rejectEquipmentBooking(bookingId);
    else if (action === "return") result = await confirmEquipmentReturn(bookingId);

    if (result?.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else if (result) {
      addToast({ type: "success", title: "Success", message: result.message || "Action completed successfully." });
      fetchBookings();
    }
  };

  const handleRequestDelivery = async (bookingId: string) => {
    const result = await requestDeliveryDriver(bookingId);
    if (result?.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Driver Requested! 🚛", message: result.message });
      fetchBookings();
    }
  };

  const handleRaiseDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookingForDispute || !disputeDescription) {
      addToast({ type: "error", title: "Error", message: "Please provide a description of the dispute." });
      return;
    }
    setIsDisputeSubmitting(true);
    const formData = new FormData();
    formData.append("bookingId", selectedBookingForDispute.id);
    formData.append("description", disputeDescription);
    if (disputeFile) formData.append("evidence", disputeFile);

    const result = await raiseEquipmentDispute(formData);
    setIsDisputeSubmitting(false);

    if (result.error) addToast({ type: "error", title: "Error", message: result.error });
    else {
      addToast({ type: "success", title: "Dispute Raised", message: "Evidence submitted to EWA Admin for review." });
      setIsDisputeModalOpen(false);
      setDisputeDescription("");
      setDisputeFile(null);
      setSelectedBookingForDispute(null);
      fetchBookings();
    }
  };

  const handleApproveExtension = async () => {
    if (!selectedBookingForAction || extraDays <= 0 || extraCost < 0) {
      addToast({ type: "error", title: "Error", message: "Please enter valid extra days and cost." });
      return;
    }
    setIsActionSubmitting(true);
    const result = await approveRentalExtension(selectedBookingForAction.id, extraDays, extraCost);
    setIsActionSubmitting(false);
    
    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Extension Approved", message: result.message });
      setIsApproveModalOpen(false);
      setExtraDays(1);
      setExtraCost(0);
      setSelectedBookingForAction(null);
      fetchBookings();
    }
  };

  const handleRejectExtension = async () => {
    if (!selectedBookingForAction || !rejectionReason.trim()) {
      addToast({ type: "error", title: "Error", message: "Please provide a reason for rejection." });
      return;
    }
    setIsActionSubmitting(true);
    const result = await rejectRentalExtension(selectedBookingForAction.id, rejectionReason);
    setIsActionSubmitting(false);
    
    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Extension Rejected", message: result.message });
      setIsRejectModalOpen(false);
      setRejectionReason("");
      setSelectedBookingForAction(null);
      fetchBookings();
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending": return "bg-yellow-500/10 text-yellow-600 border-yellow-500/30";
      case "awaiting_verification": return "bg-blue-500/10 text-blue-600 border-blue-500/30";
      case "active": return "bg-green-500/10 text-green-600 border-green-500/30";
      case "completed": return "bg-slate-500/10 text-slate-600 border-slate-500/30";
      case "overdue": return "bg-red-500/10 text-red-600 border-red-500/30";
      case "disputed": return "bg-purple-500/10 text-purple-600 border-purple-500/30";
      case "extension_requested": return "bg-amber-500/10 text-amber-600 border-amber-500/30";
      default: return "bg-gray-500/10 text-gray-600 border-gray-500/30";
    }
  };

  const formatNaira = (amount: number) => 
    new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount || 0);

  return (
    <DashboardLayout>
      <div className="pt-24 pb-12 px-4 md:px-6 max-w-7xl mx-auto">
        
        {/* Tabs */}
        <div className="flex gap-4 mb-8 border-b border-border">
          <button
            onClick={() => setActiveTab("listings")}
            className={`pb-3 px-2 text-sm font-medium transition-colors border-b-2 ${
              activeTab === "listings" ? "border-orange-500 text-orange-500" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            My Equipment
          </button>
          <button
            onClick={() => setActiveTab("bookings")}
            className={`pb-3 px-2 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === "bookings" ? "border-orange-500 text-orange-500" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Booking Requests
            {bookings.filter(b => b.status === "pending" || b.status === "extension_requested").length > 0 && (
              <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
                {bookings.filter(b => b.status === "pending" || b.status === "extension_requested").length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("earnings")}
            className={`pb-3 px-2 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === "earnings" ? "border-orange-500 text-orange-500" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Wallet className="w-4 h-4" /> Earnings & Withdrawals
          </button>
        </div>

        {/* ==================== LISTINGS TAB ==================== */}
        {activeTab === "listings" && (
          <>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl font-bold flex items-center gap-3">
                  <Wrench className="w-8 h-8 text-orange-500" /> My Equipment
                </h1>
                <p className="text-muted-foreground mt-1">Manage your machinery listings and track their approval status.</p>
              </div>
              <MagneticButton onClick={() => setIsModalOpen(true)} className="px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add New Equipment
              </MagneticButton>
            </div>

            {isLoadingListings ? (
              <div className="flex items-center justify-center h-64"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
            ) : listings.length === 0 ? (
              <div className="glass p-12 rounded-2xl text-center border border-dashed border-border">
                <Wrench className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
                <h3 className="text-xl font-bold mb-2">No equipment listed yet</h3>
                <MagneticButton onClick={() => setIsModalOpen(true)} className="px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors mt-4">
                  Add Your First Equipment
                </MagneticButton>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {listings.map((listing) => (
                  <motion.div key={listing.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl border border-border overflow-hidden hover:border-orange-500/30 transition-all group flex flex-col">
                    <div className="relative h-48 bg-muted overflow-hidden">
                      {listing.photos?.[0] ? (
                        <img src={listing.photos[0]} alt={listing.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-muted"><Camera className="w-12 h-12 text-muted-foreground opacity-50" /></div>
                      )}
                      <div className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-md shadow-sm ${
                        listing.status === "approved" ? "bg-green-500/90 text-white" : listing.status === "pending" ? "bg-yellow-500/90 text-white" : "bg-red-500/90 text-white"
                      }`}>
                        {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                      </div>
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <h3 className="text-lg font-bold mb-1 line-clamp-1">{listing.name}</h3>
                      <p className="text-sm text-muted-foreground mb-1 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 flex-shrink-0" /> {listing.location_state}
                      </p>
                      {listing.location_lga && (
                        <p className="text-xs text-muted-foreground mb-3 flex items-center gap-1 pl-5">
                          <Navigation className="w-3 h-3 flex-shrink-0" /> {listing.location_lga}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mb-4 flex items-center gap-1">
                        {listing.equipment_categories?.name || "Unknown"}
                      </p>
                      <div className="space-y-2 mb-6 flex-1">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Daily Rate:</span>
                          <span className="font-bold text-orange-500">₦{listing.daily_rate?.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Caution Fee:</span>
                          <span className="font-semibold">₦{(listing.caution_fee || 0).toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="flex gap-2 mt-auto">
                        <button onClick={() => handleDeleteListing(listing.id)} className="flex-1 py-2.5 border border-red-500/30 text-red-500 rounded-xl font-medium hover:bg-red-500/10 transition-colors flex items-center justify-center gap-2 cursor-pointer">
                          <Trash2 className="w-4 h-4" /> Delete
                        </button>
                        <button 
                          onClick={() => handleOpenEditModal(listing)} 
                          className="flex-1 py-2.5 bg-orange-500/10 text-orange-600 border border-orange-500/30 rounded-xl font-medium hover:bg-orange-500/20 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          title="Edit listing details"
                        >
                          <Edit2 className="w-4 h-4" /> Edit
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ==================== BOOKINGS TAB ==================== */}
        {activeTab === "bookings" && (
          <>
            <div className="mb-8">
              <h1 className="text-3xl font-bold flex items-center gap-3">
                <Calendar className="w-8 h-8 text-orange-500" /> Booking Requests
              </h1>
              <p className="text-muted-foreground mt-1">Manage incoming requests, confirm returns, and raise disputes if needed.</p>
            </div>

            {isLoadingBookings ? (
              <div className="flex items-center justify-center h-64"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
            ) : bookings.length === 0 ? (
              <div className="glass p-12 rounded-2xl text-center border border-dashed border-border">
                <Calendar className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
                <h3 className="text-xl font-bold mb-2">No booking requests yet</h3>
                <p className="text-muted-foreground">When customers request your equipment, they will appear here.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {bookings.map((booking) => (
                  <motion.div key={booking.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass p-5 rounded-2xl border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-bold">{booking.equipment_listings?.name || "Equipment"}</h3>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusColor(booking.status)}`}>
                          {booking.status.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm text-muted-foreground">
                        <p><span className="font-semibold text-foreground">Customer:</span> {booking.profiles?.full_name || "Unknown"} ({booking.profiles?.phone || "No Phone"})</p>
                        <p><span className="font-semibold text-foreground">Dates:</span> {new Date(booking.start_date).toLocaleDateString()} - {new Date(booking.end_date).toLocaleDateString()}</p>
                        <p><span className="font-semibold text-foreground">Total Cost:</span> ₦{(booking.total_rental_cost || 0).toLocaleString()}</p>
                        {booking.payment_reference && <p><span className="font-semibold text-foreground">Ref:</span> {booking.payment_reference}</p>}
                      </div>

                      {booking.status === "overdue" && (
                        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/30 rounded-xl">
                          <p className="text-sm font-bold text-red-600 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4" /> Overdue by {Math.max(0, Math.ceil((new Date().getTime() - new Date(booking.end_date).getTime()) / (1000 * 60 * 60 * 24)))} days
                          </p>
                          <p className="text-sm text-red-600 mt-1">
                            Accumulated Overdue Charges: <span className="font-bold">₦{(booking.overdue_charges || 0).toLocaleString()}</span>
                          </p>
                        </div>
                      )}

                      {booking.status === "extension_requested" && (
                        <div className="mt-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex flex-wrap gap-2 items-center">
                          <span className="text-sm font-medium text-amber-700 flex items-center gap-1">
                            <CalendarClock className="w-4 h-4" /> Customer requested an extension
                          </span>
                          <div className="flex gap-2 ml-auto">
                            <button 
                              onClick={() => { setSelectedBookingForAction(booking); setIsApproveModalOpen(true); }} 
                              className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button 
                              onClick={() => { setSelectedBookingForAction(booking); setIsRejectModalOpen(true); }} 
                              className="px-3 py-1.5 border border-red-500/30 text-red-600 rounded-lg text-sm font-medium hover:bg-red-500/10 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 md:justify-end">
                      {booking.status === "pending" && (
                        <>
                          <button onClick={() => handleBookingAction("accept", booking.id)} className="px-4 py-2 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-colors flex items-center gap-2 cursor-pointer">
                            <Check className="w-4 h-4" /> Accept
                          </button>
                          <button onClick={() => handleBookingAction("reject", booking.id)} className="px-4 py-2 border border-red-500/30 text-red-500 rounded-xl font-medium hover:bg-red-500/10 transition-colors flex items-center gap-2 cursor-pointer">
                            <XCircle className="w-4 h-4" /> Reject
                          </button>
                        </>
                      )}
                      
                      {(booking.status === "awaiting_verification" || booking.status === "active") && booking.delivery_status !== "driver_assigned" && booking.delivery_status !== "delivered" && (
                        <button 
                          onClick={() => handleRequestDelivery(booking.id)} 
                          className="px-4 py-2 bg-purple-600 text-white rounded-xl font-medium hover:bg-purple-700 transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <Truck className="w-4 h-4" /> Request Delivery Driver
                        </button>
                      )}

                      {(booking.status === "awaiting_verification" || booking.status === "active") && (
                        <>
                          <button onClick={() => handleBookingAction("return", booking.id)} className="px-4 py-2 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors flex items-center gap-2 cursor-pointer">
                            <CheckCircle className="w-4 h-4" /> Confirm Return
                          </button>
                          <button onClick={() => { setSelectedBookingForDispute(booking); setIsDisputeModalOpen(true); }} className="px-4 py-2 border border-orange-500/30 text-orange-500 rounded-xl font-medium hover:bg-orange-500/10 transition-colors flex items-center gap-2 cursor-pointer">
                            <AlertTriangle className="w-4 h-4" /> Raise Dispute
                          </button>
                        </>
                      )}
                      {booking.status === "overdue" && (
                        <button onClick={() => { setSelectedBookingForDispute(booking); setIsDisputeModalOpen(true); }} className="px-4 py-2 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition-colors flex items-center gap-2 cursor-pointer">
                          <AlertTriangle className="w-4 h-4" /> Raise Dispute (Overdue)
                        </button>
                      )}
                      {booking.status === "disputed" && (
                        <span className="px-4 py-2 bg-purple-500/10 text-purple-600 rounded-xl font-medium border border-purple-500/30 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4" /> Under Admin Review
                        </span>
                      )}
                      
                      {booking.delivery_status === "searching_driver" && (
                        <span className="px-4 py-2 bg-blue-500/10 text-blue-600 rounded-xl font-medium border border-blue-500/30 flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" /> Finding Driver...
                        </span>
                      )}
                      {booking.delivery_status === "driver_assigned" && (
                        <span className="px-4 py-2 bg-green-500/10 text-green-600 rounded-xl font-medium border border-green-500/30 flex items-center gap-2">
                          <Truck className="w-4 h-4" /> Driver Assigned
                        </span>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ✅ EARNINGS & WITHDRAWALS TAB */}
        {activeTab === "earnings" && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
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
                  <div className="p-4 bg-yellow-500/10 rounded-xl flex justify-between items-center">
                    <div>
                      <span className="text-sm text-muted-foreground block">Held (Pending Settlement)</span>
                      <span className="text-xs text-muted-foreground">Released after admin settles</span>
                    </div>
                    <span className="text-2xl font-bold text-yellow-500">{formatNaira(heldBalance)}</span>
                  </div>
                  <div className="p-4 bg-green-500/10 rounded-xl flex justify-between items-center">
                    <div>
                      <span className="text-sm text-muted-foreground block">Available Balance</span>
                      <span className="text-xs text-muted-foreground">Ready for withdrawal</span>
                    </div>
                    <span className="text-2xl font-bold text-green-500">{formatNaira(availableBalance)}</span>
                  </div>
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
                  onClick={() => { loadOwnerEarnings(); loadWithdrawals(); addToast({ type: "success", title: "Refreshed", message: "Earnings updated." }); }}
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

        {/* ==================== ADD LISTING MODAL ==================== */}
        <AnimatePresence>
          {isModalOpen && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isSubmittingListing && setIsModalOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
              <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                <div className="glass rounded-2xl max-w-2xl w-full p-6 pointer-events-auto shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between mb-6 sticky top-0 bg-background/95 backdrop-blur z-10 pb-4 border-b border-border">
                    <h3 className="text-xl font-bold flex items-center gap-2"><Plus className="w-5 h-5 text-orange-500" /> Add New Equipment</h3>
                    <button onClick={() => setIsModalOpen(false)} disabled={isSubmittingListing} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
                  </div>
                  <form onSubmit={handleSubmitListing} className="space-y-5 mt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Equipment Name <span className="text-red-500">*</span></label>
                        <input name="name" required placeholder="e.g., CAT 320 Excavator" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Category <span className="text-red-500">*</span></label>
                        <select name="categoryId" required className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 appearance-none cursor-pointer">
                          <option value="">Select category...</option>
                          {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><label className="block text-sm font-medium mb-1.5">Daily Rate (₦) <span className="text-red-500">*</span></label><input name="dailyRate" type="number" required min="0" placeholder="50000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div><label className="block text-sm font-medium mb-1.5">Weekly Rate (₦)</label><input name="weeklyRate" type="number" min="0" placeholder="300000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div><label className="block text-sm font-medium mb-1.5">Monthly Rate (₦)</label><input name="monthlyRate" type="number" min="0" placeholder="1000000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><label className="block text-sm font-medium mb-1.5">Caution Fee (₦)</label><input name="cautionFee" type="number" min="0" placeholder="100000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div><label className="block text-sm font-medium mb-1.5">Operator Fee (₦/day)</label><input name="operatorFee" type="number" min="0" placeholder="15000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div>
                        <label className="block text-sm font-medium mb-1.5">State <span className="text-red-500">*</span></label>
                        <select name="locationState" required className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 appearance-none cursor-pointer">
                          <option value="">Select state...</option>
                          {STATES.map(state => <option key={state} value={state}>{state}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5 flex items-center gap-2">
                        <Navigation className="w-4 h-4 text-orange-500" />
                        LGA / Specific Address <span className="text-muted-foreground font-normal">(Optional but recommended)</span>
                      </label>
                      <input 
                        name="locationLga" 
                        placeholder="e.g., Umuahia North, Aba Road or Sagamu, Ogun" 
                        className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" 
                      />
                      <p className="text-xs text-muted-foreground mt-1">Helps customers know the exact location of your equipment.</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <label className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border cursor-pointer hover:bg-muted/50 transition-colors">
                        <input type="checkbox" name="includesOperator" className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500" />
                        <span className="text-sm font-medium">Includes Operator</span>
                      </label>
                      <label className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border cursor-pointer hover:bg-muted/50 transition-colors">
                        <input type="checkbox" name="includesFuel" className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500" />
                        <span className="text-sm font-medium">Includes Fuel</span>
                      </label>
                      <div><label className="block text-sm font-medium mb-1.5">Min. Rental (Days)</label><input name="minRentalDays" type="number" min="1" defaultValue={1} className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                    </div>
                    <div><label className="block text-sm font-medium mb-1.5">Delivery / Mobilisation Charge (₦)</label><input name="deliveryCharge" type="number" min="0" placeholder="0" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5 flex items-center gap-2"><FileText className="w-4 h-4" /> Terms & Conditions <span className="text-red-500">*</span></label>
                      <textarea name="terms" required rows={3} placeholder="Detail your policies on damage, breakdowns, cancellations, and responsibilities..." className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 resize-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Equipment Photo <span className="text-red-500">*</span></label>
                      <div className="relative border-2 border-dashed border-muted-foreground/20 rounded-xl p-6 text-center hover:bg-muted/30 transition-colors cursor-pointer">
                        <input name="photo" type="file" accept="image/*" required onChange={handleFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                        {photoPreview ? (<img src={photoPreview} alt="Preview" className="max-h-48 mx-auto rounded-lg object-cover" />) : (
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <Camera className="w-8 h-8" />
                            <p className="text-sm font-medium">Click to upload photo</p>
                            <p className="text-xs">JPG, PNG up to 5MB</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-3 pt-4 border-t border-border sticky bottom-0 bg-background/95 backdrop-blur z-10 pb-2">
                      <button type="button" onClick={() => setIsModalOpen(false)} disabled={isSubmittingListing} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
                      <MagneticButton type="submit" disabled={isSubmittingListing} className="flex-1 py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                        {isSubmittingListing ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</> : <><CheckCircle className="w-4 h-4" /> Submit for Approval</>}
                      </MagneticButton>
                    </div>
                  </form>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* EDIT LISTING MODAL */}
        <AnimatePresence>
          {isEditModalOpen && selectedListingForEdit && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isEditingListing && setIsEditModalOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
              <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                <div className="glass rounded-2xl max-w-2xl w-full p-6 pointer-events-auto shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between mb-6 sticky top-0 bg-background/95 backdrop-blur z-10 pb-4 border-b border-border">
                    <h3 className="text-xl font-bold flex items-center gap-2"><Edit2 className="w-5 h-5 text-orange-500" /> Edit Equipment</h3>
                    <button onClick={() => setIsEditModalOpen(false)} disabled={isEditingListing} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
                  </div>
                  <form onSubmit={handleSubmitEditListing} className="space-y-5 mt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Equipment Name <span className="text-red-500">*</span></label>
                        <input name="name" required defaultValue={selectedListingForEdit.name} placeholder="e.g., CAT 320 Excavator" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Category <span className="text-red-500">*</span></label>
                        <select name="categoryId" required defaultValue={selectedListingForEdit.equipment_categories?.name || ""} className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 appearance-none cursor-pointer">
                          <option value="">Select category...</option>
                          {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><label className="block text-sm font-medium mb-1.5">Daily Rate (₦) <span className="text-red-500">*</span></label><input name="dailyRate" type="number" required min="0" defaultValue={selectedListingForEdit.daily_rate || ""} placeholder="50000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div><label className="block text-sm font-medium mb-1.5">Weekly Rate (₦)</label><input name="weeklyRate" type="number" min="0" defaultValue={selectedListingForEdit.weekly_rate || ""} placeholder="300000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div><label className="block text-sm font-medium mb-1.5">Monthly Rate (₦)</label><input name="monthlyRate" type="number" min="0" defaultValue={selectedListingForEdit.monthly_rate || ""} placeholder="1000000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><label className="block text-sm font-medium mb-1.5">Caution Fee (₦)</label><input name="cautionFee" type="number" min="0" defaultValue={selectedListingForEdit.caution_fee || ""} placeholder="100000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div><label className="block text-sm font-medium mb-1.5">Operator Fee (₦/day)</label><input name="operatorFee" type="number" min="0" defaultValue={selectedListingForEdit.operator_fee || ""} placeholder="15000" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                      <div>
                        <label className="block text-sm font-medium mb-1.5">State <span className="text-red-500">*</span></label>
                        <select name="locationState" required defaultValue={selectedListingForEdit.location_state || ""} className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 appearance-none cursor-pointer">
                          <option value="">Select state...</option>
                          {STATES.map(state => <option key={state} value={state}>{state}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5 flex items-center gap-2">
                        <Navigation className="w-4 h-4 text-orange-500" />
                        LGA / Specific Address <span className="text-muted-foreground font-normal">(Optional)</span>
                      </label>
                      <input 
                        name="locationLga" 
                        defaultValue={selectedListingForEdit.location_lga || ""}
                        placeholder="e.g., Umuahia North, Aba Road or Sagamu, Ogun" 
                        className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" 
                      />
                      <p className="text-xs text-muted-foreground mt-1">Helps customers know the exact location of your equipment.</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <label className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border cursor-pointer hover:bg-muted/50 transition-colors">
                        <input type="checkbox" name="includesOperator" defaultChecked={selectedListingForEdit.includes_operator} className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500" />
                        <span className="text-sm font-medium">Includes Operator</span>
                      </label>
                      <label className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border cursor-pointer hover:bg-muted/50 transition-colors">
                        <input type="checkbox" name="includesFuel" defaultChecked={selectedListingForEdit.includes_fuel} className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500" />
                        <span className="text-sm font-medium">Includes Fuel</span>
                      </label>
                      <label className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border cursor-pointer hover:bg-muted/50 transition-colors">
                        <input type="checkbox" name="isAvailable" defaultChecked={selectedListingForEdit.is_available} className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500" />
                        <span className="text-sm font-medium">Available for Rent</span>
                      </label>
                    </div>
                    <div><label className="block text-sm font-medium mb-1.5">Min. Rental (Days)</label><input name="minRentalDays" type="number" min="1" defaultValue={selectedListingForEdit.min_rental_days || 1} className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                    <div><label className="block text-sm font-medium mb-1.5">Delivery / Mobilisation Charge (₦)</label><input name="deliveryCharge" type="number" min="0" defaultValue={selectedListingForEdit.delivery_charge || 0} placeholder="0" className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500" /></div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5 flex items-center gap-2"><FileText className="w-4 h-4" /> Terms & Conditions <span className="text-red-500">*</span></label>
                      <textarea name="terms" required rows={3} defaultValue={selectedListingForEdit.terms_and_conditions || ""} placeholder="Detail your policies on damage, breakdowns, cancellations, and responsibilities..." className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 resize-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Equipment Photo <span className="text-muted-foreground font-normal">(Optional - leave empty to keep current)</span></label>
                      <div className="relative border-2 border-dashed border-muted-foreground/20 rounded-xl p-6 text-center hover:bg-muted/30 transition-colors cursor-pointer">
                        <input name="editPhoto" type="file" accept="image/*" onChange={handleEditFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                        {editPhotoPreview ? (<img src={editPhotoPreview} alt="Preview" className="max-h-48 mx-auto rounded-lg object-cover" />) : (
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <Camera className="w-8 h-8" />
                            <p className="text-sm font-medium">Click to upload new photo (or keep current)</p>
                            <p className="text-xs">JPG, PNG up to 5MB</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-3 pt-4 border-t border-border sticky bottom-0 bg-background/95 backdrop-blur z-10 pb-2">
                      <button type="button" onClick={() => setIsEditModalOpen(false)} disabled={isEditingListing} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
                      <MagneticButton type="submit" disabled={isEditingListing} className="flex-1 py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                        {isEditingListing ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving Changes...</> : <><CheckCircle className="w-4 h-4" /> Save Changes</>}
                      </MagneticButton>
                    </div>
                  </form>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* APPROVE EXTENSION MODAL */}
        <AnimatePresence>
          {isApproveModalOpen && selectedBookingForAction && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isActionSubmitting && setIsApproveModalOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
              <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl border border-border">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold flex items-center gap-2 text-purple-500"><CalendarClock className="w-5 h-5" /> Approve Extension</h3>
                    <button onClick={() => setIsApproveModalOpen(false)} disabled={isActionSubmitting} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-4 bg-muted/30 rounded-xl mb-6">
                    <p className="font-semibold">{selectedBookingForAction.equipment_listings?.name}</p>
                    <p className="text-sm text-muted-foreground">Customer: {selectedBookingForAction.profiles?.full_name}</p>
                    <p className="text-sm text-muted-foreground">Current End Date: {new Date(selectedBookingForAction.end_date).toLocaleDateString()}</p>
                  </div>
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Extra Days <span className="text-red-500">*</span></label>
                        <input 
                          type="number" min="1" value={extraDays} 
                          onChange={(e) => setExtraDays(parseInt(e.target.value) || 1)} 
                          className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-purple-500/20 focus:border-purple-500" 
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Extra Cost (₦) <span className="text-red-500">*</span></label>
                        <input 
                          type="number" min="0" value={extraCost} 
                          onChange={(e) => setExtraCost(parseInt(e.target.value) || 0)} 
                          className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-purple-500/20 focus:border-purple-500" 
                        />
                      </div>
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button type="button" onClick={() => setIsApproveModalOpen(false)} disabled={isActionSubmitting} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
                      <MagneticButton onClick={handleApproveExtension} disabled={isActionSubmitting} className="flex-1 py-3 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                        {isActionSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Approve
                      </MagneticButton>
                    </div>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* REJECT EXTENSION MODAL */}
        <AnimatePresence>
          {isRejectModalOpen && selectedBookingForAction && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isActionSubmitting && setIsRejectModalOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
              <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl border border-border">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold flex items-center gap-2 text-red-500"><XCircle className="w-5 h-5" /> Reject Extension</h3>
                    <button onClick={() => setIsRejectModalOpen(false)} disabled={isActionSubmitting} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-4 bg-muted/30 rounded-xl mb-6">
                    <p className="font-semibold">{selectedBookingForAction.equipment_listings?.name}</p>
                    <p className="text-sm text-muted-foreground">Customer: {selectedBookingForAction.profiles?.full_name}</p>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Reason for Rejection <span className="text-red-500">*</span></label>
                      <textarea 
                        value={rejectionReason} 
                        onChange={(e) => setRejectionReason(e.target.value)} 
                        rows={3} 
                        placeholder="e.g., Equipment is already booked by another customer..." 
                        className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-red-500/20 focus:border-red-500 resize-none" 
                      />
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button type="button" onClick={() => setIsRejectModalOpen(false)} disabled={isActionSubmitting} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
                      <MagneticButton onClick={handleRejectExtension} disabled={isActionSubmitting} className="flex-1 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                        {isActionSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />} Reject
                      </MagneticButton>
                    </div>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* RAISE DISPUTE MODAL */}
        <AnimatePresence>
          {isDisputeModalOpen && selectedBookingForDispute && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isDisputeSubmitting && setIsDisputeModalOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
              <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                <div className="glass rounded-2xl max-w-lg w-full p-6 pointer-events-auto shadow-2xl border border-border">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold flex items-center gap-2 text-red-500"><AlertTriangle className="w-5 h-5" /> Raise Dispute</h3>
                    <button onClick={() => setIsDisputeModalOpen(false)} disabled={isDisputeSubmitting} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
                  </div>
                  <form onSubmit={handleRaiseDispute} className="space-y-4">
                    <div className="p-3 bg-muted/30 rounded-xl text-sm">
                      <p className="font-semibold">{selectedBookingForDispute.equipment_listings?.name}</p>
                      <p className="text-muted-foreground">Customer: {selectedBookingForDispute.profiles?.full_name}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Dispute Description <span className="text-red-500">*</span></label>
                      <textarea 
                        value={disputeDescription} 
                        onChange={(e) => setDisputeDescription(e.target.value)} 
                        required 
                        rows={4} 
                        placeholder="Describe the issue (e.g., equipment returned damaged, customer refused to return, etc.)..." 
                        className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-red-500/20 focus:border-red-500 resize-none" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Evidence (Picture/Video) <span className="text-muted-foreground font-normal">(Optional but recommended)</span></label>
                      <div className="relative border-2 border-dashed border-muted-foreground/20 rounded-xl p-4 text-center hover:bg-muted/50 transition-colors cursor-pointer">
                        <input 
                          type="file" 
                          accept="image/*,video/*" 
                          onChange={(e) => setDisputeFile(e.target.files?.[0] || null)} 
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                        />
                        {disputeFile ? (
                          <div className="flex items-center justify-center gap-2 text-green-600 font-medium">
                            <FileImage className="w-5 h-5" /> {disputeFile.name}
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <Upload className="w-6 h-6" />
                            <p className="text-sm font-medium">Click to upload before/after evidence</p>
                            <p className="text-xs">Max 10MB</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button type="button" onClick={() => setIsDisputeModalOpen(false)} disabled={isDisputeSubmitting} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
                      <MagneticButton type="submit" disabled={isDisputeSubmitting} className="flex-1 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                        {isDisputeSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</> : <><AlertTriangle className="w-4 h-4" /> Submit Dispute</>}
                      </MagneticButton>
                    </div>
                  </form>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* ✅ Withdrawal Request Modal with 30-Minute Warning */}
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

        {/* ✅ OTP Verification Modal */}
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
    </DashboardLayout>
  );
}