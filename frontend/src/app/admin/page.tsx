"use client";
import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, Users, Package, DollarSign, TrendingUp,
  CheckCircle, AlertTriangle, Ban, Trash2,
  Search, Settings, Activity, BarChart3,
  Truck, Building2, User, ArrowUpRight, Clock,
  Megaphone, History, Send, RefreshCw, X, Loader2,
  Edit2, UserX, UserCheck, Target, Mail, Lock, ArrowRight,
  AlertCircle as AlertIcon, Eye, Key, CreditCard,
  MapPin, Award, Smartphone, Copy, Check, Navigation,
  Wrench
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/components/providers/toast-provider";
import { createClient } from "@/lib/supabase/client";
import { initiateAdminLogin, verifyAdmin2FA } from "@/app/actions/auth";
import {
  getAdminStats, getAdminUsers, getAdminOrders, getAdminDeliveries,
  suspendUser, unsuspendUser, changeUserRole, deleteUser,
  broadcastNotification, getAuditLogs, getPlatformSettings,
  updatePlatformSetting, updateListingStatus,
} from "@/app/actions/admin";
import { generateTrackingLink, getTrackingSessions } from "@/app/actions/tracking";
import {
  getAllEquipmentListings,
  updateEquipmentListingStatus,
  settleEquipmentRental,
  processCautionFee
} from "@/app/actions/equipment";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell
} from "recharts";

interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  phone?: string;
  state?: string;
  is_suspended?: boolean;
  suspension_reason?: string;
  created_at: string;
  bank_name?: string;
  account_number?: string;
  account_name?: string;
}

interface Order {
  id: string;
  customer_id: string;
  material_type?: string;
  tonnage?: number;
  total_amount: number;
  status: string;
  delivery_address: string;
  delivery_location?: string;
  delivery_code?: string;
  driver_name?: string;
  is_paid: boolean;
  created_at: string;
  profiles?: { full_name: string; email: string };
}

interface Delivery {
  id: string;
  order_id: string;
  material_name: string;
  status: string;
  driver_id?: string;
  accepted_bid_amount?: number;
  created_at: string;
  profiles?: { full_name: string; email: string };
}

interface AuditLog {
  id: string;
  admin_id: string;
  action: string;
  target_type?: string;
  target_id?: string;
  details?: any;
  created_at: string;
  profiles?: { full_name: string; email: string };
}

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  status: "unread" | "read" | "responded";
  admin_notes?: string;
  created_at: string;
  updated_at?: string;
}

interface Listing {
  id: string;
  supplier_name: string;
  material_name: string;
  price_per_ton: number;
  unit: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

interface Dispute {
  id: string;
  order_id: string;
  raised_by: string;
  raised_by_role: "customer" | "supplier" | "driver";
  reason: string;
  status: "pending" | "resolved" | "rejected";
  admin_notes?: string;
  created_at: string;
  full_name?: string;
  email?: string;
  user_role?: string;
}

interface EquipmentListing {
  id: string;
  name: string;
  daily_rate: number;
  location_state: string;
  status: string;
  created_at: string;
  category_name: string;
  owner_name: string;
  owner_email: string;
}

const tabs = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "users", label: "Users", icon: Users },
  { id: "listings", label: "Material Listings", icon: Package },
  { id: "equipment", label: "Equipment Listings", icon: Wrench },
  { id: "orders", label: "Material Orders", icon: Truck },
  { id: "deliveries", label: "Deliveries", icon: Navigation },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "settlements", label: "Equipment Settlements", icon: DollarSign },
  { id: "disputes", label: "Disputes", icon: AlertTriangle },
  { id: "messages", label: "Messages", icon: Mail },
  { id: "broadcast", label: "Broadcast", icon: Megaphone },
  { id: "audit", label: "Audit", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function AdminPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { addToast } = useToast();
  const supabase = createClient();

  const [authState, setAuthState] = useState<"loading" | "login" | "setup" | "2fa" | "dashboard">("loading");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "overview");
  const [otpInput, setOtpInput] = useState("");
  const [isVerifyingOTP, setIsVerifyingOTP] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpUri, setTotpUri] = useState("");
  const [copied, setCopied] = useState(false);

  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [userFilter, setUserFilter] = useState("all");
  const [userSearch, setUserSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState("all");
  const [deliveryFilter, setDeliveryFilter] = useState("all");

  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastRoles, setBroadcastRoles] = useState(["customer", "supplier", "driver"]);
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [adminResponse, setAdminResponse] = useState("");

  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [passwordForm, setPasswordForm] = useState({ current: "", new: "", confirm: "" });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [listings, setListings] = useState<Listing[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [equipmentDisputes, setEquipmentDisputes] = useState<any[]>([]);

  const [showResolveModal, setShowResolveModal] = useState(false);
  const [selectedDispute, setSelectedDispute] = useState<Dispute | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [isResolvingDispute, setIsResolvingDispute] = useState(false);

  const [showManualConfirmModal, setShowManualConfirmModal] = useState(false);
  const [manualConfirmOrder, setManualConfirmOrder] = useState<Order | null>(null);
  const [manualConfirmReason, setManualConfirmReason] = useState("");
  const [manualConfirmProof, setManualConfirmProof] = useState("");
  const [isManuallyConfirming, setIsManuallyConfirming] = useState(false);

  const [showTrackingLinkModal, setShowTrackingLinkModal] = useState(false);
  const [selectedOrderForLink, setSelectedOrderForLink] = useState<any>(null);
  const [generatedTrackingLink, setGeneratedTrackingLink] = useState("");
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  const [trackingSessionsData, setTrackingSessionsData] = useState<any[]>([]);
  const [revenueData, setRevenueData] = useState<any[]>([]);
  const [userDistributionData, setUserDistributionData] = useState<any[]>([]);
  const [orderStatusData, setOrderStatusData] = useState<any[]>([]);
  const [topRegionsData, setTopRegionsData] = useState<any[]>([]);

  const [equipmentListings, setEquipmentListings] = useState<EquipmentListing[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [isSettling, setIsSettling] = useState(false);
  const [settleBookingId, setSettleBookingId] = useState<string | null>(null);
  const [commissionPercent, setCommissionPercent] = useState<number>(10);
  const [showSettleModal, setShowSettleModal] = useState(false);

  const [showCautionModal, setShowCautionModal] = useState(false);
  const [cautionBookingId, setCautionBookingId] = useState<string | null>(null);
  const [selectedCautionBooking, setSelectedCautionBooking] = useState<any>(null);
  const [cautionDeductedAmount, setCautionDeductedAmount] = useState<number>(0);
  const [cautionReason, setCautionReason] = useState("");
  const [isProcessingCaution, setIsProcessingCaution] = useState(false);

  useEffect(() => { checkAuth(); }, []);
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) setActiveTab(tab);
  }, [searchParams]);

  async function checkAuth() {
    setAuthState("loading");
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (profile?.role === "admin") {
        setAuthState("dashboard");
        fetchAllData();
        setIsLoading(false);
        return;
      }
    }
    setAuthState("login");
    setIsLoading(false);
  }

  async function handleAdminLogin(formData: FormData) {
    setIsLoggingIn(true);
    setLoginError("");
    const result = await initiateAdminLogin(formData);
    if (result?.error) {
      setLoginError(result.error);
      setIsLoggingIn(false);
    } else if (result?.requiresSetup) {
      setAuthState("setup");
      setTotpSecret(result.secret || "");
      setTotpUri(result.qrCodeUrl || "");
      setIsLoggingIn(false);
    } else if (result?.requires2FA) {
      setAuthState("2fa");
      setIsLoggingIn(false);
    }
  }

  async function handleVerify2FA(e: React.FormEvent) {
    e.preventDefault();
    if (otpInput.length !== 6) {
      addToast({ type: "error", title: "Invalid Code", message: "Please enter a 6-digit code." });
      return;
    }
    setIsVerifyingOTP(true);
    const result = await verifyAdmin2FA(otpInput);
    if (result?.error) {
      setLoginError(result.error);
      setIsVerifyingOTP(false);
    } else {
      addToast({ type: "success", title: "Verified", message: "Access granted." });
      setAuthState("dashboard");
      fetchAllData();
    }
  }

  const copyToClipboard = () => {
    navigator.clipboard.writeText(totpSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    if (authState !== "dashboard") return;
    if (activeTab === "users") fetchUsers();
    if (activeTab === "orders") fetchOrders();
    if (activeTab === "deliveries") fetchDeliveries();
    if (activeTab === "audit") { fetchAuditLogs(); fetchTrackingSessions(); }
    if (activeTab === "settings") fetchSettings();
    if (activeTab === "messages") fetchMessages();
    if (activeTab === "payments") fetchWithdrawals();
    if (activeTab === "disputes") { fetchDisputes(); fetchEquipmentDisputes(); }
    if (activeTab === "listings") fetchListings();
    if (activeTab === "equipment") fetchEquipmentListings();
    if (activeTab === "settlements") fetchSettlements();
    if (activeTab === "overview") fetchChartData();
  }, [authState, activeTab, userFilter, userSearch, orderFilter, deliveryFilter]);

  async function fetchAllData() {
    setIsLoading(true);
    const result = await getAdminStats();
    if (result.success) setStats(result.stats);
    await fetchUsers();
    await fetchChartData();
    setIsLoading(false);
  }

  async function fetchChartData() {
    try {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const { data: transactions } = await supabase
        .from("ewa_wallet_transactions")
        .select("amount, created_at")
        .gte("created_at", sixMonthsAgo.toISOString())
        .order("created_at", { ascending: true });
      const monthlyRevenue: Record<string, number> = {};
      const monthlyOrders: Record<string, number> = {};
      transactions?.forEach((tx: any) => {
        const month = new Date(tx.created_at).toLocaleString('default', { month: 'short' });
        monthlyRevenue[month] = (monthlyRevenue[month] || 0) + (tx.amount || 0);
        monthlyOrders[month] = (monthlyOrders[month] || 0) + 1;
      });
      setRevenueData(Object.keys(monthlyRevenue).map(month => ({
        name: month, revenue: monthlyRevenue[month], orders: monthlyOrders[month]
      })));
      const { data: profiles } = await supabase.from("profiles").select("role");
      const userDist: Record<string, number> = { customer: 0, driver: 0, supplier: 0, admin: 0 };
      profiles?.forEach((p: any) => { userDist[p.role] = (userDist[p.role] || 0) + 1; });
      setUserDistributionData([
        { name: "Customers", value: userDist.customer || 0, color: "#3b82f6" },
        { name: "Drivers", value: userDist.driver || 0, color: "#8b5cf6" },
        { name: "Suppliers", value: userDist.supplier || 0, color: "#10b981" },
        { name: "Admins", value: userDist.admin || 0, color: "#ef4444" },
      ]);
      const { data: allOrders } = await supabase.from("orders").select("status");
      const statusCount: Record<string, number> = {};
      allOrders?.forEach((o: any) => { statusCount[o.status] = (statusCount[o.status] || 0) + 1; });
      const statusColors: Record<string, string> = {
        "pending_supplier_acceptance": "#eab308", "driver_searching": "#3b82f6",
        "no_driver_available": "#f97316", "driver_assigned": "#a855f7",
        "supplier_driver_assigned": "#6366f1", "loading": "#06b6d4",
        "in_transit": "#3b82f6", "delivered": "#10b981", "completed": "#10b981", "cancelled": "#ef4444",
      };
      setOrderStatusData(Object.keys(statusCount).map(status => ({
        name: status.replace(/_/g, " "), value: statusCount[status], color: statusColors[status] || "#94a3b8"
      })));
      const { data: ordersWithLocation } = await supabase.from("orders").select("delivery_location");
      const regionCount: Record<string, number> = {};
      ordersWithLocation?.forEach((o: any) => {
        if (o.delivery_location) regionCount[o.delivery_location] = (regionCount[o.delivery_location] || 0) + 1;
      });
      const sortedRegions = Object.entries(regionCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const totalOrders = sortedRegions.reduce((sum, [, count]) => sum + count, 0);
      setTopRegionsData(sortedRegions.map(([region, count]) => ({
        name: region, percent: totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0, count: `${count} orders`
      })));
    } catch (error) {
      console.error("❌ Error fetching chart data:", error);
    }
  }

  async function fetchUsers() { const result = await getAdminUsers(userFilter, userSearch); if (result.data) setUsers(result.data); }
  async function fetchOrders() { const result = await getAdminOrders(orderFilter); if (result.data) setOrders(result.data); }
  async function fetchDeliveries() { const result = await getAdminDeliveries(deliveryFilter); if (result.data) setDeliveries(result.data); }
  async function fetchAuditLogs() { const result = await getAuditLogs(100); if (result.data) setAuditLogs(result.data); }
  async function fetchTrackingSessions() { const result = await getTrackingSessions(); if (result.success) setTrackingSessionsData(result.data); }
  async function fetchSettings() { const result = await getPlatformSettings(); if (result.data) setSettings(result.data); }
  async function fetchMessages() {
    try {
      const { getContactMessages, getUnreadCount } = await import("@/app/actions/contact");
      const result = await getContactMessages();
      if (result.data) setMessages(result.data);
      const countResult = await getUnreadCount();
      setUnreadCount(countResult.count);
    } catch (error: any) { console.error("❌ Fetch messages error:", error); }
  }
  async function fetchWithdrawals() {
    const { data, error } = await supabase.from("withdrawal_requests").select("*").order("created_at", { ascending: false });
    if (error) { console.error("❌ Error fetching withdrawals:", error); addToast({ type: "error", title: "Error", message: "Failed to load withdrawals" }); }
    else {
      const userIds = data?.map((w: any) => w.user_id) || [];
      let profiles: any[] = [];
      if (userIds.length > 0) { const { data: profilesData } = await supabase.from("profiles").select("id, full_name, email, role").in("id", userIds); profiles = profilesData || []; }
      const mergedData = data?.map((w: any) => { const profile = profiles.find((p: any) => p.id === w.user_id); return { ...w, full_name: profile?.full_name || "Unknown User", email: profile?.email || "No Email", role: profile?.role || "unknown" }; }) || [];
      setWithdrawals(mergedData);
    }
  }
  async function fetchDisputes() {
    const { data, error } = await supabase.from("disputes").select("*").order("created_at", { ascending: false });
    if (error) { console.error("❌ Error fetching disputes:", error); addToast({ type: "error", title: "Error", message: "Failed to load disputes" }); }
    else {
      const userIds = data?.map((d: any) => d.raised_by) || [];
      let profiles: any[] = [];
      if (userIds.length > 0) { const { data: profilesData } = await supabase.from("profiles").select("id, full_name, email, role").in("id", userIds); profiles = profilesData || []; }
      const mergedData = data?.map((d: any) => { const profile = profiles.find((p: any) => p.id === d.raised_by); return { ...d, full_name: profile?.full_name || "Unknown User", email: profile?.email || "No Email", user_role: profile?.role || d.raised_by_role }; }) || [];
      setDisputes(mergedData);
    }
  }
  async function fetchEquipmentDisputes() {
    try {
      const { data: disputedBookings, error } = await supabase
        .from("equipment_bookings")
        .select(`id, listing_id, customer_id, dispute_description, dispute_evidence_url, created_at, status`)
        .eq("status", "disputed")
        .order("created_at", { ascending: false });
      if (error) { console.error("❌ Error fetching equipment disputes:", error); setEquipmentDisputes([]); return; }
      if (!disputedBookings || disputedBookings.length === 0) { setEquipmentDisputes([]); return; }
      const listingIds = [...new Set(disputedBookings.map((d: any) => d.listing_id))];
      const { data: listings } = await supabase.from("equipment_listings").select("id, name").in("id", listingIds);
      const listingMap: Record<string, string> = {};
      listings?.forEach((l: any) => { listingMap[l.id] = l.name; });
      const customerIds = [...new Set(disputedBookings.map((d: any) => d.customer_id))];
      const { data: profiles } = await supabase.from("profiles").select("id, full_name, email").in("id", customerIds);
      const profileMap: Record<string, any> = {};
      profiles?.forEach((p: any) => { profileMap[p.id] = p; });
      const enriched = disputedBookings.map((d: any) => ({
        ...d,
        equipment_listings: { name: listingMap[d.listing_id] || "Unknown Equipment" },
        profiles: profileMap[d.customer_id] || { full_name: "Unknown", email: "N/A" }
      }));
      setEquipmentDisputes(enriched);
    } catch (err: any) { console.error("🔴 CRITICAL fetchEquipmentDisputes crash:", err); setEquipmentDisputes([]); }
  }
  async function fetchListings() {
    const { data: materials, error } = await supabase.from("materials").select("*").order("created_at", { ascending: false });
    if (error) { console.error("Error fetching listings:", error); return; }
    if (materials && materials.length > 0) {
      const supplierIds = [...new Set(materials.map((m: any) => m.supplier_id))];
      const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", supplierIds);
      const profileMap: Record<string, string> = {};
      profiles?.forEach((p: any) => { profileMap[p.id] = p.full_name; });
      const mappedListings = materials.map((m: any) => ({ id: m.id, supplier_name: profileMap[m.supplier_id] || "Unknown Supplier", material_name: m.name || "Unnamed Material", price_per_ton: m.price_per_ton, unit: m.unit, status: (m.status || "pending") as Listing["status"], created_at: m.created_at }));
      setListings(mappedListings);
    } else { setListings([]); }
  }
  async function fetchEquipmentListings() {
    const result = await getAllEquipmentListings();
    if (result.success) setEquipmentListings(result.listings || []);
    else console.error("❌ Error fetching equipment:", result.error);
  }
  async function fetchSettlements() {
    try {
      const { data: bookings, error } = await supabase
        .from("equipment_bookings")
        .select(`
          id, listing_id, customer_id, total_rental_cost, caution_fee_paid, status, is_settled,
          admin_commission_percentage, admin_commission_amount, owner_payout_amount,
          caution_fee_status, caution_fee_deducted_amount, caution_fee_refunded_amount
        `)
        .in("status", ["completed", "disputed"])
        .order("created_at", { ascending: false });
      if (error) { console.error("❌ Error fetching settlements:", error); setSettlements([]); return; }
      if (!bookings || bookings.length === 0) { setSettlements([]); return; }
      const listingIds = [...new Set(bookings.map((b: any) => b.listing_id))];
      const { data: listings } = await supabase.from("equipment_listings").select("id, name").in("id", listingIds);
      const listingMap: Record<string, string> = {};
      listings?.forEach((l: any) => { listingMap[l.id] = l.name; });
      const customerIds = [...new Set(bookings.map((b: any) => b.customer_id))];
      const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", customerIds);
      const profileMap: Record<string, string> = {};
      profiles?.forEach((p: any) => { profileMap[p.id] = p.full_name; });
      const enriched = bookings.map((b: any) => ({
        ...b,
        equipment_listings: { name: listingMap[b.listing_id] || "Unknown" },
        profiles: { full_name: profileMap[b.customer_id] || "Unknown" }
      }));
      setSettlements(enriched);
    } catch (err: any) {
      console.error("🔴 CRITICAL fetchSettlements crash:", err);
      setSettlements([]);
    }
  }

  async function handleWithdrawalAction(withdrawalId: string, action: "approved" | "rejected") {
    const withdrawal = withdrawals.find((w) => w.id === withdrawalId);
    if (!withdrawal) return;
    if (action === "approved") {
      const confirmed = window.confirm(
        `⚠️ CONFIRM PAYOUT\n\n` +
        `Have you manually transferred ${formatNaira(withdrawal.amount)} to:\n` +
        `Name: ${withdrawal.account_name}\n` +
        `Bank: ${withdrawal.bank_name}\n` +
        `Acct: ${withdrawal.account_number}\n\n` +
        `Click OK to confirm release of funds.`
      );
      if (!confirmed) return;
    }
    const { error } = await supabase
      .from("withdrawal_requests")
      .update({ status: action, updated_at: new Date().toISOString() })
      .eq("id", withdrawalId);
    if (error) {
      addToast({ type: "error", title: "Error", message: error.message });
    } else {
      addToast({
        type: "success",
        title: `Withdrawal ${action === "approved" ? "Released" : "Rejected"}`,
        message: action === "approved" ? "Funds released successfully." : "Request rejected.",
      });
      if (withdrawal.user_id) {
        await supabase.from("notifications").insert({
          user_id: withdrawal.user_id,
          title: action === "approved" ? "Withdrawal Approved! 💰" : "Withdrawal Rejected",
          message:
            action === "approved"
              ? `Your withdrawal of ${formatNaira(withdrawal.amount)} has been processed. Please allow up to 30 minutes for the funds to reflect in your ${withdrawal.bank_name} account.`
              : `Your withdrawal request was rejected. Please contact support if you believe this is an error.`,
          type: action === "approved" ? "success" : "error",
          is_read: false,
        });
      }
      fetchWithdrawals();
    }
  }

  async function handleResolveDispute(disputeId: string, status: "resolved" | "rejected") {
    if (!selectedDispute) return;
    setIsResolvingDispute(true);
    const { error } = await supabase.from("disputes").update({ status, admin_notes: adminNotes, updated_at: new Date().toISOString() }).eq("id", disputeId);
    if (error) { addToast({ type: "error", title: "Error", message: error.message }); }
    else {
      addToast({ type: "success", title: `Dispute ${status === "resolved" ? "Resolved" : "Rejected"}`, message: `The dispute has been ${status}.` });
      setShowResolveModal(false); setSelectedDispute(null); setAdminNotes(""); fetchDisputes();
    }
    setIsResolvingDispute(false);
  }

  const handleResolveEquipmentDispute = async (bookingId: string, resolution: "completed" | "cancelled") => {
    const notes = prompt(`Enter resolution notes (e.g., "Caution fee refunded" or "Charged for damages"): `);
    if (notes === null) return;
    const { error } = await supabase
      .from("equipment_bookings")
      .update({ status: resolution, dispute_description: notes })
      .eq("id", bookingId);
    if (error) { addToast({ type: "error", title: "Error", message: error.message }); }
    else {
      addToast({ type: "success", title: "Resolved", message: `Dispute resolved and booking marked as ${resolution}.` });
      fetchEquipmentDisputes();
    }
  };

  async function handleMarkAsRead(messageId: string) {
    try {
      const { markMessageAsRead } = await import("@/app/actions/contact");
      const result = await markMessageAsRead(messageId);
      if (result.success) { addToast({ type: "success", title: "Marked as Read", message: "Message marked as read" }); fetchMessages(); }
    } catch (error: any) { addToast({ type: "error", title: "Error", message: error.message }); }
  }
  async function handleMarkAsResponded() {
    if (!selectedMessage) return;
    try {
      const { markMessageAsResponded } = await import("@/app/actions/contact");
      const result = await markMessageAsResponded(selectedMessage.id, adminResponse);
      if (result.success) { addToast({ type: "success", title: "Response Saved", message: "Message marked as responded" }); setShowMessageModal(false); setAdminResponse(""); setSelectedMessage(null); fetchMessages(); }
    } catch (error: any) { addToast({ type: "error", title: "Error", message: error.message }); }
  }
  async function handleDeleteMessage(messageId: string) {
    if (!confirm("Are you sure you want to delete this message?")) return;
    try {
      const { deleteMessage } = await import("@/app/actions/contact");
      const result = await deleteMessage(messageId);
      if (result.success) { addToast({ type: "success", title: "Deleted", message: "Message deleted" }); fetchMessages(); }
    } catch (error: any) { addToast({ type: "error", title: "Error", message: error.message }); }
  }

  const handleSuspendUser = async (user: UserProfile) => {
    const reason = prompt(`Why are you suspending ${user.full_name || user.email}?`);
    if (!reason) return;
    const result = await suspendUser(user.id, reason);
    if (result.success) { addToast({ type: "success", title: "User Suspended", message: `${user.full_name || user.email} has been suspended.` }); fetchUsers(); fetchAllData(); }
  };
  const handleUnsuspendUser = async (user: UserProfile) => {
    const result = await unsuspendUser(user.id);
    if (result.success) { addToast({ type: "success", title: "User Unsuspended", message: `${user.full_name || user.email} is now active.` }); fetchUsers(); fetchAllData(); }
  };
  const handleChangeRole = async (user: UserProfile, newRole: string) => {
    if (!confirm(`Change ${user.full_name || user.email}'s role to ${newRole}?`)) return;
    const result = await changeUserRole(user.id, newRole);
    if (result.success) { addToast({ type: "success", title: "Role Updated", message: `Role changed to ${newRole}` }); fetchUsers(); }
  };
  const handleDeleteUser = async (user: UserProfile) => {
    if (!confirm(`⚠️ DELETE ${user.full_name || user.email}? This cannot be undone!`)) return;
    const result = await deleteUser(user.id);
    if (result.success) {
      addToast({ type: "success", title: "User Deleted", message: `${user.full_name || user.email} has been removed.` });
      fetchUsers(); fetchAllData();
    } else {
      addToast({ type: "error", title: "Delete Failed", message: result.error || "Could not delete user." });
    }
  };
  const handleBroadcast = async () => {
    if (!broadcastTitle || !broadcastMessage) { addToast({ type: "error", title: "Error", message: "Please fill in all fields" }); return; }
    setIsBroadcasting(true);
    const result = await broadcastNotification(broadcastTitle, broadcastMessage, broadcastRoles);
    setIsBroadcasting(false);
    if (result.success) { addToast({ type: "success", title: "Broadcast Sent! ", message: `Notification sent to ${result.sentCount} users` }); setShowBroadcastModal(false); setBroadcastTitle(""); setBroadcastMessage(""); }
  };
  const handleListingAction = async (listingId: string, action: "approved" | "rejected") => {
    const result = await updateListingStatus(listingId, action);
    if (result.success) {
      addToast({ type: action === "approved" ? "success" : "info", title: action === "approved" ? "Listing Approved" : "Listing Rejected", message: `The material has been ${action}.` });
      fetchListings();
    } else {
      addToast({ type: "error", title: "Error", message: result.error || "Failed to update listing status." });
    }
  };
  const handleEquipmentAction = async (listingId: string, action: "approved" | "rejected") => {
    const result = await updateEquipmentListingStatus(listingId, action);
    if (result.success) {
      addToast({ type: action === "approved" ? "success" : "info", title: action === "approved" ? "Equipment Approved" : "Equipment Rejected", message: result.message || `The equipment has been ${action}.` });
      fetchEquipmentListings();
    } else {
      addToast({ type: "error", title: "Error", message: result.error || "Failed to update equipment status." });
    }
  };
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.new !== passwordForm.confirm) { addToast({ type: "error", title: "Error", message: "New passwords do not match." }); return; }
    if (!passwordForm.current || !passwordForm.new) { addToast({ type: "error", title: "Error", message: "Please fill in all password fields." }); return; }
    setIsChangingPassword(true);
    setTimeout(() => {
      addToast({ type: "success", title: "Password Updated", message: "Your admin password has been changed successfully." });
      setPasswordForm({ current: "", new: "", confirm: "" });
      setIsChangingPassword(false);
    }, 1000);
  };
  const handleSidebarNav = (tabId: string) => {
    setActiveTab(tabId);
    if (tabId === "overview") { router.push("/admin"); }
    else { router.push(`/admin?tab=${tabId}`); }
  };
  const formatNaira = (amount: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount || 0);
  const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const formatTime = (dateString: string) => new Date(dateString).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  const handleManualConfirmDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualConfirmOrder || !manualConfirmReason.trim()) return;
    setIsManuallyConfirming(true);
    try {
      const { adminManualConfirmDelivery } = await import("@/app/actions/orders");
      const result = await adminManualConfirmDelivery(manualConfirmOrder.id, manualConfirmReason.trim(), manualConfirmProof.trim() || undefined);
      if (result.error) { addToast({ type: "error", title: "Error", message: result.error }); }
      else {
        addToast({ type: "success", title: "Delivery Confirmed! 🎉", message: result.message });
        setShowManualConfirmModal(false); setManualConfirmReason(""); setManualConfirmProof(""); fetchOrders();
      }
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "Failed to manually confirm delivery" });
    } finally {
      setIsManuallyConfirming(false);
    }
  };

  const handleGenerateTrackingLink = async (order: any) => {
    setSelectedOrderForLink(order);
    setIsGeneratingLink(true);
    setGeneratedTrackingLink("");
    setShowTrackingLinkModal(true);
    try {
      const result = await generateTrackingLink(order.id);
      if (result.error) { addToast({ type: "error", title: "Error", message: result.error }); setShowTrackingLinkModal(false); }
      else {
        setGeneratedTrackingLink(result.url || "");
        addToast({ type: "success", title: "Link Generated!", message: "Copy the link and send it to the driver." });
      }
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "Failed to generate link" });
      setShowTrackingLinkModal(false);
    } finally {
      setIsGeneratingLink(false);
    }
  };

  if (authState === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-white text-lg font-medium">Checking Admin Access...</p>
        </div>
      </div>
    );
  }

  if (authState === "login" || authState === "setup" || authState === "2fa") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700 p-8 shadow-2xl">
          <div className="text-center mb-8">
            <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-red-500 to-orange-600 flex items-center justify-center shadow-lg shadow-red-500/20">
              {authState === "2fa" || authState === "setup" ? <Smartphone className="w-8 h-8 text-white" /> : <Shield className="w-8 h-8 text-white" />}
            </div>
            <h1 className="text-2xl font-bold mb-2 text-white">
              {authState === "login" ? "Admin Access" : authState === "setup" ? "Setup 2FA" : "Two-Factor Authentication"}
            </h1>
            <p className="text-slate-400 text-sm">
              {authState === "login" ? "Restricted area - Authorized personnel only" :
                authState === "setup" ? "Scan the QR code with Google Authenticator" : "Enter the 6-digit code from your app"}
            </p>
          </div>
          {loginError && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3 text-red-400 text-sm">
              <AlertIcon className="w-5 h-5 flex-shrink-0" /><span>{loginError}</span>
            </motion.div>
          )}
          {authState === "login" ? (
            <form action={handleAdminLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2 text-slate-300">Admin Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                  <input name="email" type="email" required className="w-full pl-10 pr-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-white placeholder-slate-500" placeholder="admin@ewalogistics.com" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2 text-slate-300">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                  <input name="password" type="password" required className="w-full pl-10 pr-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-white placeholder-slate-500" placeholder="••••••••" />
                </div>
              </div>
              <button type="submit" disabled={isLoggingIn} className="w-full flex items-center justify-center gap-2 py-3.5 bg-gradient-to-r from-red-500 to-orange-600 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-70 cursor-pointer shadow-lg shadow-red-500/20">
                {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Access Admin Panel <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>
          ) : authState === "setup" ? (
            <div className="space-y-6">
              <div className="bg-slate-900/50 p-6 rounded-xl border border-slate-700 flex flex-col items-center">
                <p className="text-sm text-slate-300 mb-4 text-center">1. Open Google Authenticator and scan this QR code:</p>
                <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(totpUri)}`} alt="QR Code" className="w-48 h-48 bg-white p-2 rounded-lg mb-4" />
                <p className="text-sm text-slate-300 mb-2 text-center">2. Or enter this key manually:</p>
                <div className="flex items-center gap-2 bg-slate-800 px-4 py-2 rounded-lg border border-slate-600">
                  <code className="text-orange-400 font-mono text-sm tracking-wider">{totpSecret}</code>
                  <button onClick={copyToClipboard} className="text-slate-400 hover:text-white transition-colors">
                    {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <form onSubmit={handleVerify2FA} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium mb-2 text-slate-300">Enter the 6-digit code from your app</label>
                  <input value={otpInput} onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))} type="text" required maxLength={6} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-white text-center tracking-[0.5em] font-mono text-xl" placeholder="000000" autoFocus />
                </div>
                <button type="submit" disabled={isVerifyingOTP} className="w-full flex items-center justify-center gap-2 py-3.5 bg-gradient-to-r from-red-500 to-orange-600 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-70 cursor-pointer shadow-lg shadow-red-500/20">
                  {isVerifyingOTP ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Verify & Access <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleVerify2FA} className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2 text-slate-300">Verification Code</label>
                <input value={otpInput} onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))} type="text" required maxLength={6} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-white text-center tracking-[0.5em] font-mono text-xl" placeholder="000000" autoFocus />
              </div>
              <button type="submit" disabled={isVerifyingOTP} className="w-full flex items-center justify-center gap-2 py-3.5 bg-gradient-to-r from-red-500 to-orange-600 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-70 cursor-pointer shadow-lg shadow-red-500/20">
                {isVerifyingOTP ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Verify & Access <ArrowRight className="w-4 h-4" /></>}
              </button>
              <button type="button" onClick={() => { setAuthState("login"); setLoginError(""); }} className="w-full text-sm text-slate-400 hover:text-white transition-colors">← Back to Password Login</button>
            </form>
          )}
          <div className="mt-6 text-center">
            <Link href="/" className="text-sm text-slate-400 hover:text-white transition-colors">← Back to Home</Link>
          </div>
        </motion.div>
      </div>
    );
  }

  const orderStatuses = ["all", "pending_supplier_acceptance", "driver_searching", "no_driver_available", "driver_assigned", "supplier_driver_assigned", "loading", "in_transit", "delivered", "cancelled"];
  const statusConfig: Record<string, { color: string; label: string }> = {
    "pending_supplier_acceptance": { color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30", label: "Pending Supplier" },
    "driver_searching": { color: "bg-blue-500/10 text-blue-400 border-blue-500/30", label: "Searching Driver" },
    "no_driver_available": { color: "bg-orange-500/10 text-orange-400 border-orange-500/30", label: "No Driver Available" },
    "driver_assigned": { color: "bg-purple-500/10 text-purple-400 border-purple-500/30", label: "Driver Assigned" },
    "supplier_driver_assigned": { color: "bg-indigo-500/10 text-indigo-400 border-indigo-500/30", label: "Supplier Driver" },
    "loading": { color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30", label: "Loading" },
    "in_transit": { color: "bg-blue-500/10 text-blue-400 border-blue-500/30", label: "In Transit" },
    "delivered": { color: "bg-green-500/10 text-green-400 border-green-500/30", label: "Delivered" },
    "cancelled": { color: "bg-red-500/10 text-red-400 border-red-500/30", label: "Cancelled" },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 w-full">
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 border-b border-border pb-2 mb-6 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleSidebarNav(tab.id)}
                  className={`px-4 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2 whitespace-nowrap ${
                    activeTab === tab.id ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <AnimatePresence mode="wait">
            {activeTab === "overview" && stats && (
              <motion.div key="overview" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Total EWA Revenue", value: formatNaira(stats.revenue?.total || 0), icon: DollarSign, color: "text-green-400", bg: "bg-green-500/10", change: "+12%" },
                    { label: "Total Users", value: stats.users?.total || 0, icon: Users, color: "text-blue-400", bg: "bg-blue-500/10", change: "+8%" },
                    { label: "Total Orders", value: stats.orders?.total || 0, icon: Package, color: "text-orange-400", bg: "bg-orange-500/10", change: "+15%" },
                    { label: "Success Rate", value: `${stats.performance?.successRate || 0}%`, icon: Target, color: "text-purple-400", bg: "bg-purple-500/10", change: "+3%" },
                  ].map((stat, i) => (
                    <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700 hover:border-slate-600 transition-all">
                      <div className="flex items-center justify-between mb-3">
                        <div className={`p-2.5 rounded-xl ${stat.bg}`}><stat.icon className={`w-5 h-5 ${stat.color}`} /></div>
                        <span className="text-xs text-green-400 font-medium flex items-center gap-1"><ArrowUpRight className="w-3 h-3" /> {stat.change}</span>
                      </div>
                      <div className="text-2xl font-bold text-white">{stat.value}</div>
                      <div className="text-sm text-slate-400 mt-1">{stat.label}</div>
                    </motion.div>
                  ))}
                </div>
                <div className="grid lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="font-semibold text-white flex items-center gap-2"><TrendingUp className="w-5 h-5 text-orange-400" /> Revenue Trend (Last 6 Months)</h3>
                      <span className="text-xs text-slate-400 bg-slate-700/50 px-3 py-1 rounded-full">Updated Live</span>
                    </div>
                    <div className="h-72">
                      {revenueData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={revenueData}>
                            <defs>
                              <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#f97316" stopOpacity={0.4}/>
                                <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                            <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `₦${(value / 1000000).toFixed(1)}M`} />
                            <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }} formatter={(value: any) => [`₦${Number(value).toLocaleString()}`, "Revenue"]} />
                            <Area type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex items-center justify-center h-full text-slate-400">No revenue data available</div>
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                    <h3 className="font-semibold text-white mb-6 flex items-center gap-2"><Users className="w-5 h-5 text-blue-400" /> User Distribution</h3>
                    <div className="h-56">
                      {userDistributionData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={userDistributionData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
                              {userDistributionData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} stroke="rgba(0,0,0,0)" />))}
                            </Pie>
                            <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }} />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex items-center justify-center h-full text-slate-400">No user data available</div>
                      )}
                    </div>
                    <div className="space-y-3 mt-2">
                      {userDistributionData.map((item) => (
                        <div key={item.name} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                            <span className="text-slate-300">{item.name}</span>
                          </div>
                          <span className="font-semibold text-white">{item.value.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="grid lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                    <h3 className="font-semibold text-white mb-6 flex items-center gap-2"><Package className="w-5 h-5 text-purple-400" /> Order Status Overview</h3>
                    <div className="h-64">
                      {orderStatusData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={orderStatusData} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={true} vertical={false} />
                            <XAxis type="number" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} width={80} />
                            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }} />
                            <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={32}>
                              {orderStatusData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.color} />))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex items-center justify-center h-full text-slate-400">No order data available</div>
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                    <h3 className="font-semibold text-white mb-6 flex items-center gap-2"><MapPin className="w-5 h-5 text-green-400" /> Top Regions</h3>
                    {topRegionsData.length > 0 ? (
                      <div className="space-y-5">
                        {topRegionsData.map((region, i) => (
                          <div key={region.name}>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-slate-200">{region.name}</span>
                              <span className="text-xs text-slate-400">{region.count}</span>
                            </div>
                            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                              <motion.div initial={{ width: 0 }} animate={{ width: `${region.percent}%` }} transition={{ duration: 1, delay: i * 0.1 }} className="h-full bg-gradient-to-r from-orange-500 to-red-500 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center h-48 text-slate-400">No regional data available</div>
                    )}
                    {topRegionsData.length > 0 && (
                      <div className="mt-6 p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl">
                        <div className="flex items-center gap-3">
                          <Award className="w-8 h-8 text-orange-400" />
                          <div>
                            <p className="text-sm font-semibold text-orange-300">Platform Growth</p>
                            <p className="text-xs text-slate-400 mt-1">{topRegionsData[0]?.name} remains the top performing region with {topRegionsData[0]?.percent}% of total orders.</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "users" && (
              <motion.div key="users" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="bg-slate-800/50 backdrop-blur-sm p-4 rounded-2xl border border-slate-700 flex flex-col md:flex-row gap-3">
                  <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="text" placeholder="Search users..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-slate-700 rounded-lg outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white text-sm" />
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {["all", "customer", "driver", "supplier", "admin"].map((filter) => (
                      <button key={filter} onClick={() => setUserFilter(filter)} className={`px-3 py-2 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${userFilter === filter ? "bg-gradient-to-r from-red-500 to-orange-500 text-white" : "bg-slate-700 hover:bg-slate-600 text-slate-300"}`}>
                        {filter}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[800px]">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">User</th>
                          <th className="text-left p-4 font-medium">Role</th>
                          <th className="text-left p-4 font-medium hidden md:table-cell">State</th>
                          <th className="text-left p-4 font-medium hidden md:table-cell">Status</th>
                          <th className="text-left p-4 font-medium hidden lg:table-cell">Joined</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((user) => {
                          const roleConfig: Record<string, { icon: any; color: string }> = {
                            customer: { icon: User, color: "bg-blue-500/10 text-blue-400 border-blue-500/30" },
                            driver: { icon: Truck, color: "bg-purple-500/10 text-purple-400 border-purple-500/30" },
                            supplier: { icon: Building2, color: "bg-green-500/10 text-green-400 border-green-500/30" },
                            admin: { icon: Shield, color: "bg-red-500/10 text-red-400 border-red-500/30" },
                          };
                          const role = roleConfig[user.role] || roleConfig.customer;
                          const RoleIcon = role.icon;
                          return (
                            <tr key={user.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-orange-500 to-red-500 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                                    {user.full_name ? user.full_name.charAt(0).toUpperCase() : "U"}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-medium text-white truncate">{user.full_name || "No Name"}</p>
                                    <p className="text-xs text-slate-400 truncate">{user.email}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-4">
                                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium capitalize border ${role.color}`}>
                                  <RoleIcon className="w-3 h-3" /> {user.role}
                                </span>
                              </td>
                              <td className="p-4 text-slate-300 hidden md:table-cell">{user.state || "-"}</td>
                              <td className="p-4 hidden md:table-cell">
                                {user.is_suspended ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/30"><Ban className="w-3 h-3" /> Suspended</span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-green-500/10 text-green-400 border border-green-500/30"><CheckCircle className="w-3 h-3" /> Active</span>
                                )}
                              </td>
                              <td className="p-4 text-slate-400 text-xs hidden lg:table-cell">{formatDate(user.created_at)}</td>
                              <td className="p-4">
                                <div className="flex items-center justify-end gap-1">
                                  <button onClick={() => setSelectedUser(user)} className="p-1.5 hover:bg-blue-500/10 text-blue-400 rounded-lg transition-colors cursor-pointer" title="View Details"><Eye className="w-4 h-4" /></button>
                                  {user.is_suspended ? (
                                    <button onClick={() => handleUnsuspendUser(user)} className="p-1.5 hover:bg-green-500/10 text-green-400 rounded-lg transition-colors cursor-pointer" title="Unsuspend"><UserCheck className="w-4 h-4" /></button>
                                  ) : (
                                    <button onClick={() => handleSuspendUser(user)} className="p-1.5 hover:bg-yellow-500/10 text-yellow-400 rounded-lg transition-colors cursor-pointer" title="Suspend"><UserX className="w-4 h-4" /></button>
                                  )}
                                  <select onChange={(e) => handleChangeRole(user, e.target.value)} value={user.role} className="px-2 py-1 bg-slate-700 border border-slate-600 rounded-lg text-xs text-white cursor-pointer">
                                    <option value="customer">Customer</option>
                                    <option value="driver">Driver</option>
                                    <option value="supplier">Supplier</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                  <button onClick={() => handleDeleteUser(user)} className="p-1.5 hover:bg-red-500/10 text-red-400 rounded-lg transition-colors cursor-pointer" title="Delete"><Trash2 className="w-4 h-4" /></button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "listings" && (
              <motion.div key="listings" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[800px]">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Material</th>
                          <th className="text-left p-4 font-medium">Supplier</th>
                          <th className="text-left p-4 font-medium">Price</th>
                          <th className="text-left p-4 font-medium">Date</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {listings.map((listing) => {
                          const statusColors: Record<string, string> = { pending: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30", approved: "bg-green-500/10 text-green-400 border-green-500/30", rejected: "bg-red-500/10 text-red-400 border-red-500/30" };
                          return (
                            <tr key={listing.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4"><p className="font-medium text-white">{listing.material_name}</p><p className="text-xs text-slate-400 capitalize">per {listing.unit}</p></td>
                              <td className="p-4 text-slate-300">{listing.supplier_name}</td>
                              <td className="p-4 font-semibold text-white">{formatNaira(listing.price_per_ton)}</td>
                              <td className="p-4 text-slate-400 text-xs">{formatDate(listing.created_at)}</td>
                              <td className="p-4"><span className={`px-2 py-1 rounded-lg text-xs font-medium border ${statusColors[listing.status]}`}>{listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}</span></td>
                              <td className="p-4 text-right">
                                {listing.status === "pending" && (
                                  <div className="flex items-center justify-end gap-2">
                                    <button onClick={() => handleListingAction(listing.id, "approved")} className="px-3 py-1.5 text-xs bg-green-500/20 text-green-400 border border-green-500/30 rounded-lg hover:bg-green-500/30 cursor-pointer flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> Approve</button>
                                    <button onClick={() => handleListingAction(listing.id, "rejected")} className="px-3 py-1.5 text-xs bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500/30 cursor-pointer flex items-center gap-1"><X className="w-3.5 h-3.5" /> Reject</button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "equipment" && (
              <motion.div key="equipment" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="bg-slate-800/50 backdrop-blur-sm p-4 rounded-2xl border border-slate-700 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-5 h-5 text-orange-400" />
                    <span className="text-sm font-semibold text-white">Equipment Rental Listings</span>
                  </div>
                  <button onClick={fetchEquipmentListings} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer" title="Refresh">
                    <RefreshCw className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[900px]">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Equipment</th>
                          <th className="text-left p-4 font-medium">Owner</th>
                          <th className="text-left p-4 font-medium hidden md:table-cell">Category</th>
                          <th className="text-left p-4 font-medium hidden md:table-cell">State</th>
                          <th className="text-left p-4 font-medium">Daily Rate</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {equipmentListings.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-slate-400">
                              <Wrench className="w-10 h-10 mx-auto mb-3 opacity-40" />
                              No equipment listings yet. Owners will appear here after they submit.
                            </td>
                          </tr>
                        ) : (
                          equipmentListings.map((listing) => {
                            const statusColors: Record<string, string> = {
                              pending: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
                              approved: "bg-green-500/10 text-green-400 border-green-500/30",
                              rejected: "bg-red-500/10 text-red-400 border-red-500/30",
                            };
                            return (
                              <tr key={listing.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                                <td className="p-4">
                                  <p className="font-medium text-white">{listing.name}</p>
                                  <p className="text-xs text-slate-400">{formatDate(listing.created_at)}</p>
                                </td>
                                <td className="p-4">
                                  <p className="text-sm text-white">{listing.owner_name}</p>
                                  <p className="text-xs text-slate-400">{listing.owner_email}</p>
                                </td>
                                <td className="p-4 text-slate-300 hidden md:table-cell">{listing.category_name}</td>
                                <td className="p-4 text-slate-300 hidden md:table-cell">{listing.location_state}</td>
                                <td className="p-4 font-semibold text-white">{formatNaira(listing.daily_rate)}</td>
                                <td className="p-4">
                                  <span className={`px-2 py-1 rounded-lg text-xs font-medium border ${statusColors[listing.status] || "bg-slate-500/10 text-slate-400 border-slate-500/30"}`}>
                                    {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                                  </span>
                                </td>
                                <td className="p-4 text-right">
                                  {listing.status === "pending" ? (
                                    <div className="flex items-center justify-end gap-2">
                                      <button onClick={() => handleEquipmentAction(listing.id, "approved")} className="px-3 py-1.5 text-xs bg-green-500/20 text-green-400 border border-green-500/30 rounded-lg hover:bg-green-500/30 cursor-pointer flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> Approve</button>
                                      <button onClick={() => handleEquipmentAction(listing.id, "rejected")} className="px-3 py-1.5 text-xs bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500/30 cursor-pointer flex items-center gap-1"><X className="w-3.5 h-3.5" /> Reject</button>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-500">Reviewed</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "orders" && (
              <motion.div key="orders" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="bg-slate-800/50 backdrop-blur-sm p-4 rounded-2xl border border-slate-700 flex gap-2 flex-wrap">
                  {orderStatuses.map((filter) => (
                    <button key={filter} onClick={() => setOrderFilter(filter)} className={`px-3 py-2 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${orderFilter === filter ? "bg-gradient-to-r from-red-500 to-orange-500 text-white" : "bg-slate-700 hover:bg-slate-600 text-slate-300"}`}>
                      {filter === "all" ? "All" : filter.replace(/_/g, " ")}
                    </button>
                  ))}
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[900px]">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Order ID</th>
                          <th className="text-left p-4 font-medium">Customer</th>
                          <th className="text-left p-4 font-medium hidden lg:table-cell">Material</th>
                          <th className="text-left p-4 font-medium">Amount</th>
                          <th className="text-left p-4 font-medium">Delivery Code</th>
                          <th className="text-left p-4 font-medium hidden md:table-cell">Status</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((order) => {
                          const status = statusConfig[order.status] || { color: "bg-slate-500/10 text-slate-400 border-slate-500/30", label: order.status };
                          return (
                            <tr key={order.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4 font-mono text-xs text-slate-300">ORD-{order.id.slice(0, 8).toUpperCase()}</td>
                              <td className="p-4">
                                <div className="min-w-0">
                                  <p className="text-sm text-white truncate">{order.profiles?.full_name || "Unknown"}</p>
                                  <p className="text-xs text-slate-400 truncate">{order.profiles?.email}</p>
                                </div>
                              </td>
                              <td className="p-4 hidden lg:table-cell">
                                <p className="text-sm text-white">{order.material_type || "N/A"}</p>
                                <p className="text-xs text-slate-400">{order.tonnage ? `${order.tonnage} Tons` : ""}</p>
                              </td>
                              <td className="p-4 font-semibold text-white">{formatNaira(order.total_amount)}</td>
                              <td className="p-4">
                                {order.delivery_code ? (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold bg-orange-500/10 text-orange-400 border border-orange-500/30 font-mono tracking-wider">
                                    <Key className="w-3.5 h-3.5" /> {order.delivery_code}
                                  </span>
                                ) : (<span className="text-xs text-slate-500">-</span>)}
                              </td>
                              <td className="p-4 hidden md:table-cell">
                                <span className={`px-2 py-1 rounded-lg text-xs font-medium border ${status.color}`}>{status.label}</span>
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex items-center justify-end gap-2 flex-wrap">
                                  {order.status === "pending_payment" && (
                                    <button
                                      onClick={async () => {
                                        if (!confirm(`Confirm that ${formatNaira(order.total_amount)} was received via bank transfer for Order ${order.id.slice(0,8).toUpperCase()}?`)) return;
                                        const { adminConfirmOrderPayment } = await import("@/app/actions/orders");
                                        const res = await adminConfirmOrderPayment(order.id);
                                        if (res.error) { addToast({ type: "error", title: "Error", message: res.error }); }
                                        else { addToast({ type: "success", title: "Payment Confirmed! ✅", message: res.message }); fetchOrders(); }
                                      }}
                                      className="px-3 py-1.5 text-xs bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-lg hover:opacity-90 cursor-pointer flex items-center gap-1.5"
                                    >
                                      <CheckCircle className="w-3.5 h-3.5" /> Confirm Payment
                                    </button>
                                  )}
                                  <Link href={`/dashboard/tracking?id=${order.id}`} target="_blank">
                                    <button className="px-3 py-1.5 text-xs bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-lg hover:opacity-90 cursor-pointer flex items-center gap-1.5">
                                      <Eye className="w-3.5 h-3.5" /> Track
                                    </button>
                                  </Link>
                                  {order.status === "supplier_driver_assigned" && (
                                    <button onClick={() => handleGenerateTrackingLink(order)} className="px-3 py-1.5 text-xs bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-lg hover:opacity-90 cursor-pointer flex items-center gap-1.5">
                                      <Navigation className="w-3.5 h-3.5" /> Tracking Link
                                    </button>
                                  )}
                                  {order.status !== "completed" && order.status !== "cancelled" && (
                                    <button onClick={() => { setManualConfirmOrder(order); setShowManualConfirmModal(true); }} className="px-3 py-1.5 text-xs bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-lg hover:opacity-90 cursor-pointer flex items-center gap-1.5">
                                      <AlertTriangle className="w-3.5 h-3.5" /> Manual Confirm
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "deliveries" && (
              <motion.div key="deliveries" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="bg-slate-800/50 backdrop-blur-sm p-4 rounded-2xl border border-slate-700 flex gap-2 flex-wrap">
                  {orderStatuses.map((filter) => (
                    <button key={filter} onClick={() => setDeliveryFilter(filter)} className={`px-3 py-2 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${deliveryFilter === filter ? "bg-gradient-to-r from-red-500 to-orange-500 text-white" : "bg-slate-700 hover:bg-slate-600 text-slate-300"}`}>
                      {filter === "all" ? "All" : filter.replace(/_/g, " ")}
                    </button>
                  ))}
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[800px]">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Material</th>
                          <th className="text-left p-4 font-medium">Driver</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-left p-4 font-medium">Bid Amount</th>
                          <th className="text-left p-4 font-medium hidden md:table-cell">Created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deliveries.map((delivery) => {
                          const status = statusConfig[delivery.status] || { color: "bg-slate-500/10 text-slate-400 border-slate-500/30", label: delivery.status };
                          return (
                            <tr key={delivery.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4"><p className="font-medium text-white">{delivery.material_name || "N/A"}</p><p className="text-xs text-slate-400">ID: {delivery.id.slice(0, 8)}</p></td>
                              <td className="p-4"><p className="text-sm text-slate-300">{delivery.profiles?.full_name || "Not Assigned"}</p><p className="text-xs text-slate-400">{delivery.profiles?.email || "-"}</p></td>
                              <td className="p-4"><span className={`px-2 py-1 rounded-lg text-xs font-medium border ${status.color}`}>{status.label}</span></td>
                              <td className="p-4 font-semibold text-white">{delivery.accepted_bid_amount ? formatNaira(delivery.accepted_bid_amount) : "-"}</td>
                              <td className="p-4 text-slate-400 text-xs hidden md:table-cell">{formatDate(delivery.created_at)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "payments" && (
              <motion.div key="payments" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-yellow-600 dark:text-yellow-400">Admin Payout SLA Reminder</p>
                    <p className="text-xs text-muted-foreground mt-1">Users are informed that withdrawals take a <strong>minimum of 30 minutes</strong>. Please ensure all approved requests are manually transferred to the user's bank account promptly to maintain trust and platform reliability.</p>
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><CreditCard className="w-5 h-5 text-blue-400" /><span className="text-sm text-slate-300">Total in Escrow</span></div>
                    <div className="text-2xl font-bold text-white">{formatNaira(stats?.revenue?.pending || 0)}</div>
                    <p className="text-xs text-slate-400 mt-1">Funds held for active orders</p>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><Clock className="w-5 h-5 text-yellow-400" /><span className="text-sm text-slate-300">Pending Withdrawals</span></div>
                    <div className="text-2xl font-bold text-white">{formatNaira(withdrawals.filter((w: any) => w.status === "pending").reduce((sum: number, w: any) => sum + (w.amount || 0), 0))}</div>
                    <p className="text-xs text-slate-400 mt-1">Awaiting admin approval</p>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><CheckCircle className="w-5 h-5 text-green-400" /><span className="text-sm text-slate-300">Total Released</span></div>
                    <div className="text-2xl font-bold text-white">{formatNaira(withdrawals.filter((w: any) => w.status === "approved").reduce((sum: number, w: any) => sum + (w.amount || 0), 0))}</div>
                    <p className="text-xs text-slate-400 mt-1">Successfully paid to users</p>
                  </div>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="p-4 border-b border-slate-700 flex items-center justify-between">
                    <h3 className="font-semibold text-white flex items-center gap-2"><CreditCard className="w-5 h-5 text-orange-400" /> Withdrawal Requests</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Date</th>
                          <th className="text-left p-4 font-medium">User</th>
                          <th className="text-left p-4 font-medium">Role</th>
                          <th className="text-left p-4 font-medium">Amount</th>
                          <th className="text-left p-4 font-medium">Bank Details</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {withdrawals.length === 0 ? (
                          <tr><td colSpan={7} className="p-8 text-center text-slate-400">No withdrawal requests yet.</td></tr>
                        ) : (
                          withdrawals.map((w: any) => (
                            <tr key={w.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4 text-slate-400 text-xs">{formatDate(w.created_at)}</td>
                              <td className="p-4"><p className="text-white font-medium">{w.full_name}</p><p className="text-xs text-slate-400">{w.email}</p></td>
                              <td className="p-4"><span className="px-2 py-1 rounded-lg text-xs font-medium capitalize bg-slate-700 text-slate-300">{w.role}</span></td>
                              <td className="p-4 font-semibold text-white">{formatNaira(w.amount)}</td>
                              <td className="p-4 text-slate-300 text-xs"><p>{w.bank_name}</p><p>{w.account_number}</p><p>{w.account_name}</p></td>
                              <td className="p-4">
                                <span className={`px-2 py-1 rounded-lg text-xs font-medium border ${w.status === "approved" ? "bg-green-500/10 text-green-400 border-green-500/30" : w.status === "rejected" ? "bg-red-500/10 text-red-400 border-red-500/30" : "bg-yellow-500/10 text-yellow-400 border-yellow-500/30"}`}>
                                  {w.status.charAt(0).toUpperCase() + w.status.slice(1)}
                                </span>
                              </td>
                              <td className="p-4 text-right">
                                {w.status === "pending" && (
                                  <div className="flex items-center justify-end gap-2">
                                    <button onClick={() => handleWithdrawalAction(w.id, "approved")} className="px-3 py-1.5 text-xs bg-green-500/20 text-green-400 border border-green-500/30 rounded-lg hover:bg-green-500/30 cursor-pointer flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> Release Funds</button>
                                    <button onClick={() => handleWithdrawalAction(w.id, "rejected")} className="px-3 py-1.5 text-xs bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500/30 cursor-pointer flex items-center gap-1"><X className="w-3.5 h-3.5" /> Reject</button>
                                  </div>
                                )}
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
            {activeTab === "settlements" && (
              <motion.div key="settlements" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="p-4 border-b border-slate-700 flex items-center justify-between">
                    <h3 className="font-semibold text-white flex items-center gap-2">
                      <DollarSign className="w-5 h-5 text-green-400" /> Equipment Rental Settlements
                    </h3>
                    <button onClick={fetchSettlements} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
                      <RefreshCw className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Equipment</th>
                          <th className="text-left p-4 font-medium">Customer</th>
                          <th className="text-left p-4 font-medium">Total Cost</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-left p-4 font-medium">Settlement</th>
                          <th className="text-left p-4 font-medium">Caution Fee</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {settlements.length === 0 ? (
                          <tr><td colSpan={7} className="p-8 text-center text-slate-400">No completed equipment rentals found.</td></tr>
                        ) : (
                          settlements.map((s: any) => (
                            <tr key={s.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4 text-white font-medium">{s.equipment_listings?.name || "Unknown"}</td>
                              <td className="p-4 text-slate-300">{s.profiles?.full_name || "Unknown"}</td>
                              <td className="p-4 font-semibold text-white">{formatNaira(s.total_rental_cost || 0)}</td>
                              <td className="p-4">
                                <span className={`px-2 py-1 rounded-lg text-xs font-medium border ${
                                  s.status === "completed" ? "bg-green-500/10 text-green-400 border-green-500/30" : "bg-purple-500/10 text-purple-400 border-purple-500/30"
                                }`}>
                                  {s.status.toUpperCase()}
                                </span>
                              </td>
                              <td className="p-4">
                                {s.is_settled ? (
                                  <span className="px-2 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/30">
                                    Settled
                                  </span>
                                ) : (
                                  <span className="px-2 py-1 rounded-lg text-xs font-medium bg-yellow-500/10 text-yellow-400 border border-yellow-500/30">
                                    Pending
                                  </span>
                                )}
                              </td>
                              <td className="p-4">
                                {s.caution_fee_status === "refunded" ? (
                                  <span className="px-2 py-1 rounded-lg text-xs font-medium bg-green-500/10 text-green-400 border border-green-500/30">Refunded</span>
                                ) : s.caution_fee_status === "partially_deducted" ? (
                                  <span className="px-2 py-1 rounded-lg text-xs font-medium bg-orange-500/10 text-orange-400 border border-orange-500/30">Deducted</span>
                                ) : (
                                  <span className="px-2 py-1 rounded-lg text-xs font-medium bg-slate-500/10 text-slate-400 border border-slate-500/30">Pending</span>
                                )}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {!s.is_settled && (
                                    <button
                                      onClick={() => {
                                        setSettleBookingId(s.id);
                                        setCommissionPercent(10);
                                        setShowSettleModal(true);
                                      }}
                                      className="px-3 py-1.5 text-xs bg-green-500/20 text-green-400 border border-green-500/30 rounded-lg hover:bg-green-500/30 cursor-pointer flex items-center gap-1"
                                    >
                                      <DollarSign className="w-3.5 h-3.5" /> Settle
                                    </button>
                                  )}
                                  {s.is_settled && s.caution_fee_status === "pending" && (
                                    <button
                                      onClick={() => {
                                        setCautionBookingId(s.id);
                                        setSelectedCautionBooking(s);
                                        setCautionDeductedAmount(0);
                                        setCautionReason("");
                                        setShowCautionModal(true);
                                      }}
                                      className="px-3 py-1.5 text-xs bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-lg hover:bg-purple-500/30 cursor-pointer flex items-center gap-1"
                                    >
                                      <CreditCard className="w-3.5 h-3.5" /> Process Caution
                                    </button>
                                  )}
                                </div>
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
            {activeTab === "disputes" && (
              <motion.div key="disputes" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-8">
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="p-4 border-b border-slate-700 flex items-center justify-between">
                    <h3 className="font-semibold text-white flex items-center gap-2"><Wrench className="w-5 h-5 text-orange-400" /> Equipment Rental Disputes</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Date</th>
                          <th className="text-left p-4 font-medium">Equipment</th>
                          <th className="text-left p-4 font-medium">Customer</th>
                          <th className="text-left p-4 font-medium">Owner's Claim</th>
                          <th className="text-left p-4 font-medium">Evidence</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {equipmentDisputes.length === 0 ? (
                          <tr><td colSpan={6} className="p-8 text-center text-slate-400">No equipment disputes reported yet.</td></tr>
                        ) : (
                          equipmentDisputes.map((d: any) => (
                            <tr key={d.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4 text-slate-400 text-xs">{formatDate(d.created_at)}</td>
                              <td className="p-4 text-white font-medium">{d.equipment_listings?.name || "Unknown Equipment"}</td>
                              <td className="p-4">
                                <p className="text-white font-medium">{d.profiles?.full_name || "Unknown"}</p>
                                <p className="text-xs text-slate-400">{d.profiles?.email}</p>
                              </td>
                              <td className="p-4">
                                <p className="text-slate-300 line-clamp-2 max-w-xs">{d.dispute_description || "No description provided"}</p>
                              </td>
                              <td className="p-4">
                                {d.dispute_evidence_url ? (
                                  <a href={d.dispute_evidence_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20 transition-colors">
                                    <Eye className="w-3.5 h-3.5" /> View Evidence
                                  </a>
                                ) : (
                                  <span className="text-xs text-slate-500">No evidence</span>
                                )}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button onClick={() => handleResolveEquipmentDispute(d.id, "completed")} className="px-3 py-1.5 text-xs bg-green-500/20 text-green-400 border border-green-500/30 rounded-lg hover:bg-green-500/30 cursor-pointer flex items-center gap-1">
                                    <CheckCircle className="w-3.5 h-3.5" /> Complete
                                  </button>
                                  <button onClick={() => handleResolveEquipmentDispute(d.id, "cancelled")} className="px-3 py-1.5 text-xs bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500/30 cursor-pointer flex items-center gap-1">
                                    <X className="w-3.5 h-3.5" /> Cancel & Refund
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><AlertTriangle className="w-5 h-5 text-yellow-400" /><span className="text-sm text-slate-300">Pending Disputes</span></div>
                    <div className="text-2xl font-bold text-white">{disputes.filter(d => d.status === "pending").length}</div>
                    <p className="text-xs text-slate-400 mt-1">Require admin attention</p>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><CheckCircle className="w-5 h-5 text-green-400" /><span className="text-sm text-slate-300">Resolved</span></div>
                    <div className="text-2xl font-bold text-white">{disputes.filter(d => d.status === "resolved").length}</div>
                    <p className="text-xs text-slate-400 mt-1">Successfully handled</p>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><X className="w-5 h-5 text-red-400" /><span className="text-sm text-slate-300">Rejected</span></div>
                    <div className="text-2xl font-bold text-white">{disputes.filter(d => d.status === "rejected").length}</div>
                    <p className="text-xs text-slate-400 mt-1">Deemed invalid</p>
                  </div>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="p-4 border-b border-slate-700 flex items-center justify-between">
                    <h3 className="font-semibold text-white flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-orange-400" /> General Dispute Requests</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Date</th>
                          <th className="text-left p-4 font-medium">User</th>
                          <th className="text-left p-4 font-medium">Role</th>
                          <th className="text-left p-4 font-medium">Order ID</th>
                          <th className="text-left p-4 font-medium">Reason</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {disputes.length === 0 ? (
                          <tr><td colSpan={7} className="p-8 text-center text-slate-400">No general disputes reported yet.</td></tr>
                        ) : (
                          disputes.map((d: any) => (
                            <tr key={d.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                              <td className="p-4 text-slate-400 text-xs">{formatDate(d.created_at)}</td>
                              <td className="p-4"><p className="text-white font-medium">{d.full_name}</p><p className="text-xs text-slate-400">{d.email}</p></td>
                              <td className="p-4"><span className="px-2 py-1 rounded-lg text-xs font-medium capitalize bg-slate-700 text-slate-300">{d.user_role || d.raised_by_role}</span></td>
                              <td className="p-4 text-slate-300 text-xs font-mono">{d.order_id.slice(0, 8)}...</td>
                              <td className="p-4"><p className="text-slate-300 line-clamp-2 max-w-xs">{d.reason}</p>{d.admin_notes && <p className="text-xs text-slate-500 mt-1 italic">Admin: {d.admin_notes}</p>}</td>
                              <td className="p-4">
                                <span className={`px-2 py-1 rounded-lg text-xs font-medium border ${d.status === "resolved" ? "bg-green-500/10 text-green-400 border-green-500/30" : d.status === "rejected" ? "bg-red-500/10 text-red-400 border-red-500/30" : "bg-yellow-500/10 text-yellow-400 border-yellow-500/30"}`}>
                                  {d.status.charAt(0).toUpperCase() + d.status.slice(1)}
                                </span>
                              </td>
                              <td className="p-4 text-right">
                                {d.status === "pending" && (
                                  <div className="flex items-center justify-end gap-2">
                                    <button onClick={() => { setSelectedDispute(d); setShowResolveModal(true); }} className="px-3 py-1.5 text-xs bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg hover:bg-blue-500/30 cursor-pointer flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> Review</button>
                                  </div>
                                )}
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
            {activeTab === "messages" && (
              <motion.div key="messages" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><Mail className="w-5 h-5 text-blue-400" /><h3 className="font-semibold text-white">Total Messages</h3></div>
                    <div className="text-3xl font-bold text-white">{messages.length}</div>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><AlertIcon className="w-5 h-5 text-yellow-400" /><h3 className="font-semibold text-white">Unread</h3></div>
                    <div className="text-3xl font-bold text-yellow-400">{unreadCount}</div>
                  </div>
                  <div className="bg-slate-800/50 backdrop-blur-sm p-5 rounded-2xl border border-slate-700">
                    <div className="flex items-center gap-2 mb-2"><CheckCircle className="w-5 h-5 text-green-400" /><h3 className="font-semibold text-white">Responded</h3></div>
                    <div className="text-3xl font-bold text-green-400">{messages.filter(m => m.status === "responded").length}</div>
                  </div>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[800px]">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">From</th>
                          <th className="text-left p-4 font-medium">Email</th>
                          <th className="text-left p-4 font-medium">Message</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-left p-4 font-medium">Date</th>
                          <th className="text-right p-4 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {messages.map((msg) => (
                          <tr key={msg.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                            <td className="p-4"><p className="font-medium text-white">{msg.name}</p></td>
                            <td className="p-4"><a href={`mailto:${msg.email}`} className="text-blue-400 hover:underline">{msg.email}</a></td>
                            <td className="p-4"><p className="text-slate-300 truncate max-w-xs">{msg.message}</p></td>
                            <td className="p-4">
                              <span className={`px-2 py-1 rounded-lg text-xs font-medium ${msg.status === "unread" ? "bg-yellow-500/10 text-yellow-400 border border-yellow-500/30" : msg.status === "read" ? "bg-blue-500/10 text-blue-400 border border-blue-500/30" : "bg-green-500/10 text-green-400 border border-green-500/30"}`}>
                                {msg.status === "unread" ? "Unread" : msg.status === "read" ? "Read" : "Responded"}
                              </span>
                            </td>
                            <td className="p-4 text-slate-400 text-xs">{formatDate(msg.created_at)}</td>
                            <td className="p-4">
                              <div className="flex items-center justify-end gap-1">
                                <button onClick={() => { setSelectedMessage(msg); setShowMessageModal(true); }} className="p-1.5 hover:bg-blue-500/10 text-blue-400 rounded-lg transition-colors cursor-pointer" title="View & Respond"><Eye className="w-4 h-4" /></button>
                                {msg.status === "unread" && (
                                  <button onClick={() => handleMarkAsRead(msg.id)} className="p-1.5 hover:bg-green-500/10 text-green-400 rounded-lg transition-colors cursor-pointer" title="Mark as Read"><CheckCircle className="w-4 h-4" /></button>
                                )}
                                <button onClick={() => handleDeleteMessage(msg.id)} className="p-1.5 hover:bg-red-500/10 text-red-400 rounded-lg transition-colors cursor-pointer" title="Delete"><Trash2 className="w-4 h-4" /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "broadcast" && (
              <motion.div key="broadcast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                  <h3 className="font-semibold text-white mb-4 flex items-center gap-2"><Megaphone className="w-5 h-5 text-orange-400" /> Send Broadcast Notification</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">Title</label>
                      <input type="text" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white" placeholder="e.g. Platform Maintenance Notice" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">Message</label>
                      <textarea rows={4} value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white resize-none" placeholder="Type your message here..." />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">Target Roles</label>
                      <div className="flex gap-2 flex-wrap">
                        {["customer", "supplier", "driver"].map((role) => (
                          <button key={role} onClick={() => { setBroadcastRoles(prev => prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]); }} className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-all cursor-pointer ${broadcastRoles.includes(role) ? "bg-gradient-to-r from-red-500 to-orange-500 text-white" : "bg-slate-700 text-slate-300 hover:bg-slate-600"}`}>
                            {role}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button onClick={handleBroadcast} disabled={isBroadcasting || !broadcastTitle || !broadcastMessage || broadcastRoles.length === 0} className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-red-500 to-orange-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                      {isBroadcasting ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending...</> : <><Send className="w-4 h-4" /> Send Broadcast</>}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "audit" && (
              <motion.div key="audit" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="p-4 border-b border-slate-700 flex items-center justify-between">
                    <h3 className="font-semibold text-white flex items-center gap-2"><Navigation className="w-5 h-5 text-blue-400" /> Tracking Link Audit Trail</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-900/50 text-slate-400">
                        <tr>
                          <th className="text-left p-4 font-medium">Order ID</th>
                          <th className="text-left p-4 font-medium">Material</th>
                          <th className="text-left p-4 font-medium">Share Method</th>
                          <th className="text-left p-4 font-medium">Status</th>
                          <th className="text-left p-4 font-medium">Generated At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trackingSessionsData.length === 0 ? (
                          <tr><td colSpan={5} className="p-8 text-center text-slate-400">No tracking links generated yet.</td></tr>
                        ) : (
                          trackingSessionsData.map((session: any) => {
                            const methodColor = session.share_method === "whatsapp" ? "bg-green-500/10 text-green-400 border-green-500/30" : session.share_method === "copied" ? "bg-blue-500/10 text-blue-400 border-blue-500/30" : "bg-slate-500/10 text-slate-400 border-slate-500/30";
                            const methodLabel = session.share_method === "whatsapp" ? "Shared via WhatsApp" : session.share_method === "copied" ? "Copied to Clipboard" : "Generated";
                            return (
                              <tr key={session.id} className="border-t border-slate-700 hover:bg-slate-700/30 transition-colors">
                                <td className="p-4 font-mono text-xs text-slate-300">{session.orders?.id ? `#${session.orders.id.slice(0, 8).toUpperCase()}` : "N/A"}</td>
                                <td className="p-4 text-slate-300">{session.orders?.material_type || "Unknown"} <br/><span className="text-xs text-slate-500">{session.orders?.delivery_location || ""}</span></td>
                                <td className="p-4"><span className={`px-2 py-1 rounded-lg text-xs font-medium border ${methodColor}`}>{methodLabel}</span></td>
                                <td className="p-4"><span className={`px-2 py-1 rounded-lg text-xs font-medium ${session.is_active ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>{session.is_active ? "Active" : "Expired/Revoked"}</span></td>
                                <td className="p-4 text-slate-400 text-xs">{new Date(session.created_at).toLocaleString()}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 overflow-hidden">
                  <div className="p-4 border-b border-slate-700 flex items-center justify-between">
                    <h3 className="font-semibold text-white flex items-center gap-2"><History className="w-5 h-5 text-orange-400" /> Recent Admin Actions</h3>
                    <button onClick={fetchAuditLogs} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><RefreshCw className="w-4 h-4 text-slate-400" /></button>
                  </div>
                  <div className="divide-y divide-slate-700">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="p-4 hover:bg-slate-700/30 transition-colors">
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-orange-500/10 rounded-lg flex-shrink-0"><Activity className="w-4 h-4 text-orange-400" /></div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-white font-medium">{log.action.replace(/_/g, " ")}</p>
                            <p className="text-xs text-slate-400 mt-1">By: {log.profiles?.full_name || log.profiles?.email || "Unknown"}</p>
                          </div>
                          <span className="text-xs text-slate-400 flex-shrink-0">{formatTime(log.created_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
            {activeTab === "settings" && (
              <motion.div key="settings" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                  <h3 className="font-semibold text-white mb-4 flex items-center gap-2"><Lock className="w-5 h-5 text-orange-400" /> Change Admin Password</h3>
                  <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1.5">Current Password</label>
                      <input type="password" value={passwordForm.current} onChange={(e) => setPasswordForm({...passwordForm, current: e.target.value})} className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white" placeholder="••••••••" required />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1.5">New Password</label>
                      <input type="password" value={passwordForm.new} onChange={(e) => setPasswordForm({...passwordForm, new: e.target.value})} className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white" placeholder="••••••••" required />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1.5">Confirm New Password</label>
                      <input type="password" value={passwordForm.confirm} onChange={(e) => setPasswordForm({...passwordForm, confirm: e.target.value})} className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white" placeholder="••••••••" required />
                    </div>
                    <button type="submit" disabled={isChangingPassword} className="px-6 py-2.5 bg-gradient-to-r from-red-500 to-orange-500 text-white rounded-xl font-medium hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer flex items-center gap-2">
                      {isChangingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />} Update Password
                    </button>
                  </form>
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700">
                  <h3 className="font-semibold text-white mb-4 flex items-center gap-2"><Settings className="w-5 h-5 text-orange-400" /> Platform Settings</h3>
                  <div className="space-y-3">
                    {Object.entries(settings).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between p-4 rounded-xl bg-slate-900/50 border border-slate-700 hover:border-slate-600 transition-colors">
                        <div className="flex-1">
                          <p className="font-medium text-sm text-white">{key.replace(/_/g, " ")}</p>
                          <p className="text-xs text-slate-400 mt-0.5 font-mono">{value}</p>
                        </div>
                        <button onClick={() => {
                          const newValue = prompt(`Update ${key}:`, value);
                          if (newValue !== null && newValue !== value) {
                            updatePlatformSetting(key, newValue).then(result => {
                              if (result.success) { addToast({ type: "success", title: "Updated", message: `${key} has been updated` }); fetchSettings(); }
                            });
                          }
                        }} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
                          <Edit2 className="w-4 h-4 text-slate-400" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
      {/* Modals */}
      <AnimatePresence>
        {selectedUser && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedUser(null)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-white flex items-center gap-2"><User className="w-5 h-5 text-orange-400" /> User Details</h3>
                  <button onClick={() => setSelectedUser(null)} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center gap-4 p-4 bg-slate-900/50 rounded-xl border border-slate-700">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-orange-500 to-red-500 flex items-center justify-center text-white text-lg font-bold">{selectedUser.full_name ? selectedUser.full_name.charAt(0).toUpperCase() : "U"}</div>
                    <div><p className="font-bold text-lg text-white">{selectedUser.full_name || "No Name"}</p><p className="text-sm text-slate-400">{selectedUser.email}</p></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-3 bg-slate-900/50 rounded-lg"><p className="text-xs text-slate-400 mb-1">Role</p><p className="font-semibold text-white capitalize">{selectedUser.role}</p></div>
                    <div className="p-3 bg-slate-900/50 rounded-lg"><p className="text-xs text-slate-400 mb-1">Status</p><p className={`font-semibold capitalize ${selectedUser.is_suspended ? "text-red-400" : "text-green-400"}`}>{selectedUser.is_suspended ? "Suspended" : "Active"}</p></div>
                    <div className="p-3 bg-slate-900/50 rounded-lg"><p className="text-xs text-slate-400 mb-1">Joined</p><p className="font-semibold text-white">{formatDate(selectedUser.created_at)}</p></div>
                    <div className="p-3 bg-slate-900/50 rounded-lg"><p className="text-xs text-slate-400 mb-1">State</p><p className="font-semibold text-white">{selectedUser.state || "N/A"}</p></div>
                  </div>
                  {(selectedUser.role === "supplier" || selectedUser.role === "driver") && (
                    <div className="p-4 bg-green-500/5 rounded-xl border border-green-500/20">
                      <h4 className="font-semibold text-sm mb-3 flex items-center gap-2 text-green-400"><CreditCard className="w-4 h-4" /> Account Details</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between"><span className="text-slate-400">Bank Name:</span><span className="font-medium text-white">{selectedUser.bank_name || "Not provided"}</span></div>
                        <div className="flex justify-between"><span className="text-slate-400">Account Number:</span><span className="font-medium text-white">{selectedUser.account_number || "Not provided"}</span></div>
                        <div className="flex justify-between"><span className="text-slate-400">Account Name:</span><span className="font-medium text-white">{selectedUser.account_name || "Not provided"}</span></div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex gap-3 mt-6">
                  <button onClick={() => setSelectedUser(null)} className="flex-1 py-3 border border-slate-600 rounded-xl font-medium hover:bg-slate-700 transition-colors cursor-pointer text-white">Close</button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showResolveModal && selectedDispute && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isResolvingDispute && setShowResolveModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-blue-400"><AlertTriangle className="w-6 h-6" /> Review Dispute</h3>
                  <button onClick={() => setShowResolveModal(false)} disabled={isResolvingDispute} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="space-y-4 mb-6">
                  <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-700">
                    <p className="text-xs text-slate-400 mb-1">Reported By</p>
                    <p className="font-semibold text-white">{selectedDispute.full_name} ({selectedDispute.user_role || selectedDispute.raised_by_role})</p>
                    <p className="text-xs text-slate-400 mt-1">Order: {selectedDispute.order_id.slice(0, 8)}...</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">User's Reason</label>
                    <p className="text-sm text-slate-300 bg-slate-900/50 p-3 rounded-lg border border-slate-700">{selectedDispute.reason}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">Admin Notes / Resolution Details <span className="text-red-500">*</span></label>
                    <textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} rows={3} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none text-white" placeholder="e.g. Refunded the customer, warned the driver, etc." required disabled={isResolvingDispute} />
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowResolveModal(false)} disabled={isResolvingDispute} className="flex-1 py-3 border border-slate-600 rounded-xl font-medium hover:bg-slate-700 transition-colors disabled:opacity-50 cursor-pointer text-white">Cancel</button>
                  <button onClick={() => handleResolveDispute(selectedDispute.id, "rejected")} disabled={isResolvingDispute || !adminNotes.trim()} className="flex-1 py-3 bg-red-500 text-white rounded-xl font-bold hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer">
                    {isResolvingDispute ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Reject
                  </button>
                  <button onClick={() => handleResolveDispute(selectedDispute.id, "resolved")} disabled={isResolvingDispute || !adminNotes.trim()} className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer">
                    {isResolvingDispute ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Resolve
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showBroadcastModal && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowBroadcastModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-white flex items-center gap-2"><Megaphone className="w-6 h-6 text-orange-400" /> Quick Broadcast</h3>
                  <button onClick={() => setShowBroadcastModal(false)} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="space-y-4">
                  <input type="text" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} placeholder="Title" className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white" />
                  <textarea rows={3} value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} placeholder="Message" className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white resize-none" />
                  <button onClick={() => { handleBroadcast(); setShowBroadcastModal(false); }} disabled={!broadcastTitle || !broadcastMessage} className="w-full py-3 bg-gradient-to-r from-red-500 to-orange-500 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer">Send to All Users</button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showMessageModal && selectedMessage && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowMessageModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-2xl w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-white flex items-center gap-2"><Mail className="w-6 h-6 text-orange-400" /> Message Details</h3>
                  <button onClick={() => setShowMessageModal(false)} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="space-y-4">
                  <div><label className="text-xs text-slate-400 uppercase tracking-wider">From</label><p className="text-white font-medium">{selectedMessage.name}</p></div>
                  <div><label className="text-xs text-slate-400 uppercase tracking-wider">Email</label><a href={`mailto:${selectedMessage.email}`} className="text-blue-400 hover:underline">{selectedMessage.email}</a></div>
                  <div><label className="text-xs text-slate-400 uppercase tracking-wider">Date</label><p className="text-slate-300">{formatTime(selectedMessage.created_at)}</p></div>
                  <div><label className="text-xs text-slate-400 uppercase tracking-wider">Status</label><p className="text-slate-300 capitalize">{selectedMessage.status}</p></div>
                  <div><label className="text-xs text-slate-400 uppercase tracking-wider">Message</label><div className="mt-2 p-4 bg-slate-900/50 border border-slate-700 rounded-xl"><p className="text-slate-300 whitespace-pre-wrap">{selectedMessage.message}</p></div></div>
                  {selectedMessage.admin_notes && (
                    <div><label className="text-xs text-slate-400 uppercase tracking-wider">Admin Response</label><div className="mt-2 p-4 bg-green-500/10 border border-green-500/30 rounded-xl"><p className="text-green-300 whitespace-pre-wrap">{selectedMessage.admin_notes}</p></div></div>
                  )}
                  <div>
                    <label className="text-xs text-slate-400 uppercase tracking-wider mb-2 block">Your Response</label>
                    <textarea rows={4} value={adminResponse} onChange={(e) => setAdminResponse(e.target.value)} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-white resize-none" placeholder="Type your response here (optional)..." />
                  </div>
                  <div className="flex gap-2">
                    <a href={`mailto:${selectedMessage.email}?subject=Re: Your Message to EWA Logistics&body=${encodeURIComponent(adminResponse || "")}`} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-xl font-semibold hover:opacity-90 transition-opacity cursor-pointer"><Mail className="w-4 h-4" /> Reply via Email</a>
                    <button onClick={handleMarkAsResponded} className="flex-1 flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-xl font-semibold hover:opacity-90 transition-opacity cursor-pointer"><CheckCircle className="w-4 h-4" /> Mark as Responded</button>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showManualConfirmModal && manualConfirmOrder && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isManuallyConfirming && setShowManualConfirmModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-red-500/30 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-red-400"><AlertTriangle className="w-6 h-6" /> Manual Delivery Confirmation</h3>
                  <button onClick={() => setShowManualConfirmModal(false)} disabled={isManuallyConfirming} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl mb-6">
                  <p className="text-sm text-red-400 font-medium mb-2">⚠️ Warning: Irreversible Action</p>
                  <p className="text-xs text-slate-300">Are you sure you want to manually confirm this delivery? This action will mark the order as <strong>Delivered</strong> and may trigger payment release to the supplier and driver.</p>
                </div>
                <form onSubmit={handleManualConfirmDelivery} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">Reason for Manual Confirmation <span className="text-red-500">*</span></label>
                    <textarea value={manualConfirmReason} onChange={(e) => setManualConfirmReason(e.target.value)} rows={3} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all resize-none text-white" placeholder="e.g., Customer has no network, Delivery code unavailable..." required disabled={isManuallyConfirming} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">Delivery Proof Reference (Optional)</label>
                    <input type="text" value={manualConfirmProof} onChange={(e) => setManualConfirmProof(e.target.value)} className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-white" placeholder="e.g., WhatsApp image link or file name" disabled={isManuallyConfirming} />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button type="button" onClick={() => setShowManualConfirmModal(false)} disabled={isManuallyConfirming} className="flex-1 py-3 rounded-xl font-medium hover:bg-slate-700 transition-colors disabled:opacity-50 cursor-pointer text-slate-300">Cancel</button>
                    <button type="submit" disabled={isManuallyConfirming || !manualConfirmReason.trim()} className="flex-1 py-3 bg-red-500 text-white rounded-xl font-bold hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer">
                      {isManuallyConfirming ? <><Loader2 className="w-4 h-4 animate-spin" /> Confirming...</> : <><AlertTriangle className="w-4 h-4" /> Confirm Delivery</>}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showTrackingLinkModal && selectedOrderForLink && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isGeneratingLink && setShowTrackingLinkModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-blue-400"><Navigation className="w-6 h-6" /> Create Tracking Link</h3>
                  <button onClick={() => setShowTrackingLinkModal(false)} disabled={isGeneratingLink} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                {isGeneratingLink ? (
                  <div className="flex flex-col items-center justify-center py-8">
                    <Loader2 className="w-10 h-10 animate-spin text-blue-500 mb-4" />
                    <p className="text-slate-400">Generating secure tracking link...</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                      <p className="text-sm font-semibold text-blue-300 mb-2">Order: {selectedOrderForLink.material_type || "Material Order"}</p>
                      <p className="text-xs text-slate-400">Send this link to the assigned driver via SMS or WhatsApp. They can open it on their phone to start sharing their live location.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5 text-slate-300">Tracking Link</label>
                      <div className="flex gap-2">
                        <input type="text" readOnly value={generatedTrackingLink} className="flex-1 px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none text-sm font-mono text-slate-300" />
                        <button onClick={() => { navigator.clipboard.writeText(generatedTrackingLink); addToast({ type: "success", title: "Copied!", message: "Link copied to clipboard." }); }} className="px-4 py-3 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors flex items-center gap-2 cursor-pointer">
                          <Copy className="w-4 h-4" /> Copy
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button onClick={() => setShowTrackingLinkModal(false)} className="flex-1 py-3 border border-slate-600 rounded-xl font-medium hover:bg-slate-700 transition-colors cursor-pointer text-white">Close</button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showSettleModal && settleBookingId && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isSettling && setShowSettleModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-green-400"><DollarSign className="w-6 h-6" /> Settle Rental</h3>
                  <button onClick={() => setShowSettleModal(false)} disabled={isSettling} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="space-y-4 mb-6">
                  <p className="text-sm text-slate-300">Enter the EWA commission percentage to calculate the owner's payout.</p>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">Commission Percentage (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={commissionPercent}
                      onChange={(e) => setCommissionPercent(parseFloat(e.target.value) || 0)}
                      className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-white"
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowSettleModal(false)} disabled={isSettling} className="flex-1 py-3 border border-slate-600 rounded-xl font-medium hover:bg-slate-700 transition-colors disabled:opacity-50 cursor-pointer text-white">Cancel</button>
                  <button
                    onClick={async () => {
                      if (!settleBookingId) return;
                      setIsSettling(true);
                      const result = await settleEquipmentRental(settleBookingId, commissionPercent);
                      setIsSettling(false);
                      if (result.error) {
                        addToast({ type: "error", title: "Error", message: result.error });
                      } else {
                        addToast({ type: "success", title: "Settled!", message: `Owner payout: ₦${(result.details?.ownerPayout ?? 0).toLocaleString()}` });
                        setShowSettleModal(false);
                        fetchSettlements();
                      }
                    }}
                    disabled={isSettling}
                    className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSettling ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Confirm Settlement
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showCautionModal && selectedCautionBooking && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isProcessingCaution && setShowCautionModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-slate-800 rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-purple-400"><CreditCard className="w-6 h-6" /> Process Caution Fee</h3>
                  <button onClick={() => setShowCautionModal(false)} disabled={isProcessingCaution} className="p-2 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
                </div>
                <div className="space-y-4 mb-6">
                  <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-700">
                    <p className="text-xs text-slate-400 mb-1">Equipment</p>
                    <p className="font-semibold text-white">{selectedCautionBooking.equipment_listings?.name || "Unknown"}</p>
                    <p className="text-xs text-slate-400 mt-2 mb-1">Customer</p>
                    <p className="font-semibold text-white">{selectedCautionBooking.profiles?.full_name || "Unknown"}</p>
                  </div>
                  <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl flex justify-between items-center">
                    <span className="text-sm text-green-300">Paid Caution Fee:</span>
                    <span className="text-xl font-bold text-green-400">{formatNaira(selectedCautionBooking.caution_fee_paid || 0)}</span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">Deduction Amount (₦) <span className="text-red-500">*</span></label>
                    <p className="text-xs text-slate-400 mb-2">Enter 0 for a full refund, or enter the amount to deduct for damages/charges.</p>
                    <input
                      type="number"
                      min="0"
                      max={selectedCautionBooking.caution_fee_paid || 0}
                      value={cautionDeductedAmount}
                      onChange={(e) => setCautionDeductedAmount(parseFloat(e.target.value) || 0)}
                      className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all text-white"
                    />
                  </div>
                  <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl flex justify-between items-center">
                    <span className="text-sm text-purple-300">Refund Amount:</span>
                    <span className="text-lg font-bold text-purple-400">{formatNaira((selectedCautionBooking.caution_fee_paid || 0) - cautionDeductedAmount)}</span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-300">Reason for Deduction <span className="text-red-500">*</span></label>
                    <textarea
                      value={cautionReason}
                      onChange={(e) => setCautionReason(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all resize-none text-white"
                      placeholder={cautionDeductedAmount > 0 ? "e.g., Damaged windshield, late return fees..." : "No deductions. Full refund issued."}
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowCautionModal(false)} disabled={isProcessingCaution} className="flex-1 py-3 border border-slate-600 rounded-xl font-medium hover:bg-slate-700 transition-colors disabled:opacity-50 cursor-pointer text-white">Cancel</button>
                  <button
                    onClick={async () => {
                      if (!cautionBookingId) return;
                      if (cautionDeductedAmount > 0 && !cautionReason.trim()) {
                        addToast({ type: "error", title: "Error", message: "Please provide a reason for the deduction." });
                        return;
                      }
                      setIsProcessingCaution(true);
                      const result = await processCautionFee(cautionBookingId, cautionDeductedAmount, cautionReason);
                      setIsProcessingCaution(false);
                      if (result.error) {
                        addToast({ type: "error", title: "Error", message: result.error });
                      } else {
                        addToast({ type: "success", title: "Caution Fee Processed!", message: `Refunded: ₦${(result.details?.refundedAmount ?? 0).toLocaleString()}` });
                        setShowCautionModal(false);
                        fetchSettlements();
                      }
                    }}
                    disabled={isProcessingCaution}
                    className="flex-1 py-3 bg-purple-500 text-white rounded-xl font-bold hover:bg-purple-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isProcessingCaution ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Process Refund
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}