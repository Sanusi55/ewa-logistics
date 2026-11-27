"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Calendar, Truck, DollarSign, Clock, AlertCircle, 
  CheckCircle, ArrowRight, Loader2, Package, MapPin, Copy, Check, CalendarClock,
  X, CreditCard, Info, Plus, Equal, Bell
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/toast-provider";
import DashboardLayout from "@/components/dashboard-layout";
import MagneticButton from "@/components/magnetic-button";
import { 
  requestRentalExtension, 
  runOverdueChecksForUser,
  checkExpiringRentals
} from "@/app/actions/equipment";

export default function RentalCustomerDashboard() {
  const { addToast } = useToast();
  const supabase = createClient();
  
  const [isLoading, setIsLoading] = useState(true);
  const [rentals, setRentals] = useState<any[]>([]);
  const [truckBookings, setTruckBookings] = useState<any[]>([]);
  const [stats, setStats] = useState({ activeRentals: 0, activeTrucks: 0, totalSpent: 0 });
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedExtensionAmount, setCopiedExtensionAmount] = useState(false);
  const [isExtending, setIsExtending] = useState<string | null>(null);

  // Extension Payment Modal State
  const [showExtensionPaymentModal, setShowExtensionPaymentModal] = useState(false);
  const [selectedExtensionRental, setSelectedExtensionRental] = useState<any>(null);
  const [isConfirmingExtensionPayment, setIsConfirmingExtensionPayment] = useState(false);

  // Expiring Rentals State
  const [expiringRentals, setExpiringRentals] = useState<any[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setIsLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // STEP 1: Run the silent overdue check FIRST
      console.log("⏰ Running overdue status check...");
      const overdueResult = await runOverdueChecksForUser();
      
      if (overdueResult.success && overdueResult.updatedCount > 0) {
        addToast({ 
          type: "warning", 
          title: "Overdue Rentals Detected", 
          message: `${overdueResult.updatedCount} rental(s) have been marked as overdue with extra charges applied.` 
        });
      }

      // STEP 2: Run the day-before expiration check
      console.log("⏰ Checking for rentals expiring within 24 hours...");
      const expiringResult = await checkExpiringRentals();
      
      if (expiringResult.success && expiringResult.expiringCount > 0 && expiringResult.expiringBookings) {
        // Filter to only the current user's expiring rentals
        const userExpiringIds = expiringResult.expiringBookings
          .filter((b: any) => b.customer_id === user.id)
          .map((b: any) => b.id);
        
        if (userExpiringIds.length > 0) {
          // Fetch full details including listing names
          const { data: expiringData } = await supabase
            .from("equipment_bookings")
            .select(`
              id, end_date, extension_approved,
              equipment_listings (name)
            `)
            .in("id", userExpiringIds)
            .eq("customer_id", user.id);
          
          setExpiringRentals(expiringData || []);
          addToast({ 
            type: "warning", 
            title: "Rental Expiring Soon ⏰", 
            message: `${userExpiringIds.length} rental(s) will expire within 24 hours. Please return the equipment or request an extension.` 
          });
        } else {
          setExpiringRentals([]);
        }
      } else {
        setExpiringRentals([]);
      }

      // STEP 3: Fetch Equipment Rentals (with extension_extra_cost)
      const { data: rentalsData } = await supabase
        .from("equipment_bookings")
        .select(`
          id, start_date, end_date, total_rental_cost, caution_fee_paid, status, 
          overdue_charges, extension_approved, extension_rejection_reason, extension_extra_cost,
          equipment_listings (name, category_id, daily_rate)
        `)
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false });

      // STEP 4: Fetch Truck Bookings
      const { data: truckData } = await supabase
        .from("truck_bookings")
        .select(`
          id, material_type, quantity, unit, pickup_location, delivery_location, 
          status, delivery_fee, driver_name, created_at
        `)
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false });

      setRentals(rentalsData || []);
      setTruckBookings(truckData || []);

      // STEP 5: Calculate Stats
      const activeRentalsCount = rentalsData?.filter((r: any) => 
        ["active", "pending", "awaiting_verification", "extension_requested"].includes(r.status) || r.extension_approved
      ).length || 0;
      
      const activeTrucksCount = truckData?.filter((t: any) => !["delivered", "cancelled"].includes(t.status)).length || 0;
      
      const totalSpent = [...(rentalsData || []), ...(truckData || [])]
        .filter((item: any) => ["completed", "delivered"].includes(item.status))
        .reduce((sum: number, item: any) => sum + (item.total_rental_cost || item.delivery_fee || 0), 0);

      setStats({
        activeRentals: activeRentalsCount,
        activeTrucks: activeTrucksCount,
        totalSpent
      });

    } catch (error) {
      console.error("❌ Error fetching rental dashboard data:", error);
      addToast({ type: "error", title: "Error", message: "Failed to load dashboard data." });
    } finally {
      setIsLoading(false);
    }
  }

  const formatNaira = (amount: number) => 
    new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount || 0);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending": return "bg-yellow-500/10 text-yellow-600 border-yellow-500/30";
      case "awaiting_verification": return "bg-blue-500/10 text-blue-600 border-blue-500/30";
      case "active": return "bg-green-500/10 text-green-600 border-green-500/30";
      case "completed": case "delivered": return "bg-slate-500/10 text-slate-600 border-slate-500/30";
      case "cancelled": case "rejected": return "bg-red-500/10 text-red-600 border-red-500/30";
      case "overdue": return "bg-red-500/20 text-red-700 border-red-500/50 animate-pulse";
      case "extension_requested": return "bg-purple-500/10 text-purple-600 border-purple-500/30";
      case "disputed": return "bg-orange-500/10 text-orange-600 border-orange-500/30";
      case "driver_searching": return "bg-purple-500/10 text-purple-600 border-purple-500/30";
      case "pending_delivery_payment": return "bg-orange-500/10 text-orange-600 border-orange-500/30";
      default: return "bg-slate-500/10 text-slate-600 border-slate-500/30";
    }
  };

  const handleRequestExtension = async (bookingId: string) => {
    setIsExtending(bookingId);
    const result = await requestRentalExtension(bookingId);
    setIsExtending(null);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Extension Requested", message: "The owner and admin have been notified. Pending their approval." });
      fetchData();
    }
  };

  const handleOpenExtensionPayment = (rental: any) => {
    setSelectedExtensionRental(rental);
    setShowExtensionPaymentModal(true);
  };

  const handleCopyExtensionAmount = (amount: number) => {
    navigator.clipboard.writeText(amount.toString());
    setCopiedExtensionAmount(true);
    setTimeout(() => setCopiedExtensionAmount(false), 2000);
    addToast({ type: "success", title: "Copied!", message: "Extension amount copied to clipboard." });
  };

  const handleCopyAccountNumber = () => {
    navigator.clipboard.writeText("1312736500");
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2000);
    addToast({ type: "success", title: "Copied!", message: "Account number copied to clipboard." });
  };

  // ✅ NEW: Confirm extension payment was made
  const handleConfirmExtensionPayment = async () => {
    if (!selectedExtensionRental) return;
    setIsConfirmingExtensionPayment(true);
    
    try {
      const { error } = await supabase
        .from("equipment_bookings")
        .update({ 
          status: "awaiting_verification",
          extension_payment_confirmed: true,
          updated_at: new Date().toISOString()
        })
        .eq("id", selectedExtensionRental.id);

      if (error) throw error;

      // Notify admin about the extension payment
      const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin");
      if (admins) {
        for (const admin of admins) {
          await supabase.from("notifications").insert({
            user_id: admin.id,
            title: "Extension Payment Confirmed 💰",
            message: `Customer has confirmed payment for extension on booking ${selectedExtensionRental.id.slice(0, 8)}. Amount: ${formatNaira(selectedExtensionRental.extension_extra_cost || 0)}. Please verify.`,
            type: "info",
            is_read: false,
          });
        }
      }

      addToast({ 
        type: "success", 
        title: "Payment Confirmed! ✅", 
        message: "Admin has been notified. Your extension will be finalized once payment is verified." 
      });
      setShowExtensionPaymentModal(false);
      fetchData();
    } catch (error: any) {
      addToast({ type: "error", title: "Error", message: error.message || "Failed to confirm payment." });
    } finally {
      setIsConfirmingExtensionPayment(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="pt-24 pb-12 px-4 md:px-6 max-w-7xl mx-auto space-y-8">
        
        {/* Header & Quick Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Calendar className="w-8 h-8 text-amber-500" /> Rental Dashboard
            </h1>
            <p className="text-muted-foreground mt-1">Manage your equipment rentals and truck bookings.</p>
          </div>
          <div className="flex gap-3">
            <Link href="/equipment-rentals">
              <button className="flex items-center gap-2 px-4 py-2.5 bg-muted border border-border rounded-xl font-medium hover:bg-muted/80 transition-colors cursor-pointer">
                <Package className="w-4 h-4" /> Rent Equipment
              </button>
            </Link>
            <Link href="/truck-booking">
              <button className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-500 to-cyan-600 text-white rounded-xl font-medium hover:opacity-90 transition-opacity cursor-pointer shadow-lg shadow-blue-500/20">
                <Truck className="w-4 h-4" /> Book a Truck
              </button>
            </Link>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass p-5 rounded-2xl border border-border">
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10"><Calendar className="w-5 h-5 text-blue-500" /></div>
            </div>
            <div className="text-2xl font-bold text-foreground">{stats.activeRentals}</div>
            <div className="text-sm text-muted-foreground mt-1">Active Equipment Rentals</div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass p-5 rounded-2xl border border-border">
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-purple-500/10"><Truck className="w-5 h-5 text-purple-500" /></div>
            </div>
            <div className="text-2xl font-bold text-foreground">{stats.activeTrucks}</div>
            <div className="text-sm text-muted-foreground mt-1">Active Truck Bookings</div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass p-5 rounded-2xl border border-border">
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-green-500/10"><DollarSign className="w-5 h-5 text-green-500" /></div>
            </div>
            <div className="text-2xl font-bold text-foreground">{formatNaira(stats.totalSpent)}</div>
            <div className="text-sm text-muted-foreground mt-1">Total Completed Spend</div>
          </motion.div>
        </div>

        {/* Expiring Rentals Warning Banner */}
        <AnimatePresence>
          {expiringRentals.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={{ opacity: 0, y: -10 }}
              className="glass p-5 rounded-2xl border border-amber-500/40 bg-amber-500/10"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-xl bg-amber-500/20 text-amber-600 flex-shrink-0">
                  <Bell className="w-6 h-6 animate-pulse" />
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-lg text-amber-700 flex items-center gap-2">
                    ⏰ Rental Expiring Soon
                  </h3>
                  <p className="text-sm text-amber-700 mt-1 mb-3">
                    You have <strong>{expiringRentals.length} rental(s)</strong> expiring within the next 24 hours. Please return the equipment on time or request an extension to avoid overdue charges.
                  </p>
                  <div className="space-y-2">
                    {expiringRentals.map((rental: any) => (
                      <div key={rental.id} className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-3 bg-background/60 rounded-xl border border-amber-500/20">
                        <div>
                          <p className="font-semibold text-foreground text-sm">{rental.equipment_listings?.name || "Equipment"}</p>
                          <p className="text-xs text-muted-foreground">
                            Expires: <span className="font-bold text-amber-600">{new Date(rental.end_date).toLocaleString()}</span>
                          </p>
                        </div>
                        <button
                          onClick={() => handleRequestExtension(rental.id)}
                          disabled={isExtending === rental.id}
                          className="px-4 py-2 bg-amber-500 text-white rounded-lg text-sm font-bold hover:bg-amber-600 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {isExtending === rental.id ? (
                            <><Loader2 className="w-4 h-4 animate-spin" /> Requesting...</>
                          ) : (
                            <><CalendarClock className="w-4 h-4" /> Request Extension</>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Payment Instructions Card */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.3 }}
          className="glass p-5 rounded-2xl border border-amber-500/30 bg-amber-500/5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 flex-1">
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500 flex-shrink-0">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-foreground">Payment Instructions</h3>
                <p className="text-sm text-muted-foreground mt-1 max-w-md">
                  To confirm your equipment rental or truck booking, please make a bank transfer to the account below. After payment, your booking status will be updated by our admin team.
                </p>
              </div>
            </div>
            
            <div className="bg-background border border-border rounded-xl p-4 min-w-[280px] shadow-sm">
              <div className="space-y-3 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Bank:</span>
                  <span className="font-semibold text-foreground">Zenith Bank</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Account Name:</span>
                  <span className="font-semibold text-foreground">Ewa Logistics Limited</span>
                </div>
                <div className="flex justify-between items-center gap-4 pt-2 border-t border-border/50">
                  <span className="text-muted-foreground">Account No:</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-amber-500 text-lg tracking-wide">1312736500</span>
                    <button 
                      onClick={handleCopyAccountNumber}
                      className="p-1.5 hover:bg-muted rounded-lg transition-colors cursor-pointer text-muted-foreground hover:text-foreground"
                      title="Copy Account Number"
                    >
                      {copiedAccount ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Equipment Rentals Section */}
            <div className="glass rounded-2xl border border-border overflow-hidden">
              <div className="p-5 border-b border-border flex items-center justify-between">
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <Package className="w-5 h-5 text-amber-500" /> My Equipment Rentals
                </h3>
                <Link href="/equipment-rentals" className="text-sm text-amber-500 hover:underline flex items-center gap-1">
                  View All <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="p-5 space-y-4">
                {rentals.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>No equipment rentals yet.</p>
                  </div>
                ) : (
                  rentals.slice(0, 4).map((rental) => (
                    <div key={rental.id} className="p-4 bg-muted/30 rounded-xl border border-border flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{rental.equipment_listings?.name || "Equipment"}</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(rental.status)}`}>
                          {rental.status.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {new Date(rental.start_date).toLocaleDateString()} to {new Date(rental.end_date).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-1">
                        <span className="text-sm text-muted-foreground">Caution Fee: {formatNaira(rental.caution_fee_paid)}</span>
                        <span className="font-bold text-foreground">{formatNaira(rental.total_rental_cost)}</span>
                      </div>
                      
                      {/* Overdue Warning with Charges */}
                      {rental.status === "overdue" && (
                        <div className="mt-2 w-full py-2 bg-red-500/10 text-red-600 border border-red-500/30 rounded-lg text-sm font-medium flex flex-col items-center gap-1">
                          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" /> Overdue: Please return equipment immediately.</span>
                          <span className="font-bold">Accumulated Extra Charges: {formatNaira(rental.overdue_charges || 0)}</span>
                        </div>
                      )}

                      {/* Extension Requested Status */}
                      {rental.status === "extension_requested" && (
                        <div className="mt-2 w-full py-2 bg-purple-500/10 text-purple-600 border border-purple-500/30 rounded-lg text-sm font-medium flex items-center justify-center gap-2">
                          <Clock className="w-4 h-4" /> Extension Requested (Pending Owner Approval)
                        </div>
                      )}

                      {/* Extension Rejected Status */}
                      {rental.extension_rejection_reason && rental.status !== "extension_requested" && (
                        <div className="mt-2 w-full py-2 bg-red-500/10 text-red-600 border border-red-500/30 rounded-lg text-sm font-medium">
                          <span className="flex items-center gap-2 mb-1"><X className="w-4 h-4" /> Extension Rejected</span>
                          <span className="text-xs">Reason: {rental.extension_rejection_reason}</span>
                        </div>
                      )}

                      {/* Extension Approved Status with Payment Modal */}
                      {rental.extension_approved && rental.status !== "completed" && !rental.extension_payment_confirmed && (
                        <div className="mt-2 w-full py-3 bg-green-500/10 text-green-600 border border-green-500/30 rounded-lg text-sm font-medium flex flex-col items-center gap-2">
                          <span className="flex items-center gap-2 font-bold"><CheckCircle className="w-4 h-4" /> Extension Approved!</span>
                          <span className="text-xs text-center">
                            Extension fee: <strong>{formatNaira(rental.extension_extra_cost || 0)}</strong>. 
                            New total: <strong>{formatNaira(rental.total_rental_cost)}</strong>. 
                            Please proceed with payment to finalize.
                          </span>
                          <button
                            onClick={() => handleOpenExtensionPayment(rental)}
                            className="px-4 py-1.5 bg-green-600 text-white rounded-lg text-xs font-bold hover:bg-green-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" /> Pay for Extension
                          </button>
                        </div>
                      )}

                      {/* Extension Payment Confirmed */}
                      {rental.extension_payment_confirmed && (
                        <div className="mt-2 w-full py-2 bg-blue-500/10 text-blue-600 border border-blue-500/30 rounded-lg text-sm font-medium flex items-center justify-center gap-2">
                          <CheckCircle className="w-4 h-4" /> Extension Payment Confirmed - Awaiting Admin Verification
                        </div>
                      )}

                      {/* Request Extension Button */}
                      {rental.status === "active" && !rental.extension_approved && !rental.extension_rejection_reason && (
                        <button
                          onClick={() => handleRequestExtension(rental.id)}
                          disabled={isExtending === rental.id}
                          className="mt-2 w-full py-2 bg-purple-500/10 text-purple-600 border border-purple-500/30 rounded-lg text-sm font-medium hover:bg-purple-500/20 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {isExtending === rental.id ? (
                            <><Loader2 className="w-4 h-4 animate-spin" /> Requesting...</>
                          ) : (
                            <><CalendarClock className="w-4 h-4" /> Request Extension</>
                          )}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Truck Bookings Section */}
            <div className="glass rounded-2xl border border-border overflow-hidden">
              <div className="p-5 border-b border-border flex items-center justify-between">
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <Truck className="w-5 h-5 text-blue-500" /> My Truck Bookings
                </h3>
                <Link href="/dashboard/customer/truck-bookings" className="text-sm text-blue-500 hover:underline flex items-center gap-1">
                  View All <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="p-5 space-y-4">
                {truckBookings.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Truck className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>No truck bookings yet.</p>
                  </div>
                ) : (
                  truckBookings.slice(0, 4).map((booking) => (
                    <div key={booking.id} className="p-4 bg-muted/30 rounded-xl border border-border flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{booking.material_type} ({booking.quantity} {booking.unit})</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(booking.status)}`}>
                          {booking.status.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-muted-foreground">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                        <span>{booking.pickup_location} → {booking.delivery_location}</span>
                      </div>
                      {booking.driver_name && (
                        <div className="text-xs text-muted-foreground flex items-center gap-1">
                          <CheckCircle className="w-3 h-3 text-green-500" /> Assigned to: {booking.driver_name}
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-1">
                        <span className="text-sm text-muted-foreground">Delivery Fee</span>
                        <span className="font-bold text-foreground">{booking.delivery_fee ? formatNaira(booking.delivery_fee) : "Pending Bid"}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        )}
      </div>

      {/* Extension Payment Modal with Cost Breakdown */}
      <AnimatePresence>
        {showExtensionPaymentModal && selectedExtensionRental && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={() => !isConfirmingExtensionPayment && setShowExtensionPaymentModal(false)} 
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" 
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-green-600">
                    <CreditCard className="w-6 h-6" /> Extension Payment
                  </h3>
                  <button 
                    onClick={() => setShowExtensionPaymentModal(false)} 
                    disabled={isConfirmingExtensionPayment}
                    className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4 mb-6">
                  {/* Equipment Info */}
                  <div className="p-4 bg-muted/30 rounded-xl border border-border">
                    <p className="text-xs text-muted-foreground mb-1">Equipment</p>
                    <p className="font-semibold text-foreground">{selectedExtensionRental.equipment_listings?.name || "Equipment"}</p>
                  </div>

                  {/* New Rental Period */}
                  <div className="p-4 bg-blue-500/10 rounded-xl border border-blue-500/30">
                    <p className="text-xs text-blue-600 mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> New Rental Period
                    </p>
                    <p className="font-semibold text-blue-700">
                      {new Date(selectedExtensionRental.start_date).toLocaleDateString()} — {new Date(selectedExtensionRental.end_date).toLocaleDateString()}
                    </p>
                  </div>

                  {/* Cost Breakdown */}
                  <div className="p-4 bg-background rounded-xl border border-border space-y-3">
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Payment Breakdown</p>
                    
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Original Rental Total</span>
                      <span className="font-semibold text-foreground">
                        {formatNaira((selectedExtensionRental.total_rental_cost || 0) - (selectedExtensionRental.extension_extra_cost || 0))}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Plus className="w-3 h-3 text-green-600" /> Extension Fee
                      </span>
                      <span className="font-semibold text-green-600">
                        {formatNaira(selectedExtensionRental.extension_extra_cost || 0)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center pt-3 border-t border-border">
                      <span className="font-bold text-foreground flex items-center gap-1">
                        <Equal className="w-4 h-4" /> New Total
                      </span>
                      <span className="text-xl font-bold text-green-600">
                        {formatNaira(selectedExtensionRental.total_rental_cost || 0)}
                      </span>
                    </div>
                  </div>

                  {/* Amount to Transfer Now */}
                  <div className="p-4 bg-green-500/10 rounded-xl border border-green-500/30">
                    <p className="text-xs text-green-700 mb-1 font-medium">Amount to Transfer Now</p>
                    <div className="flex items-center justify-between">
                      <p className="text-2xl font-bold text-green-700">
                        {formatNaira(selectedExtensionRental.extension_extra_cost || 0)}
                      </p>
                      <button
                        onClick={() => handleCopyExtensionAmount(selectedExtensionRental.extension_extra_cost || 0)}
                        className="p-2 hover:bg-green-500/20 rounded-lg transition-colors cursor-pointer text-green-700"
                        title="Copy amount"
                      >
                        {copiedExtensionAmount ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Bank Details */}
                  <div className="p-4 bg-background rounded-xl border border-border">
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Transfer To</p>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Bank:</span>
                        <span className="font-semibold text-foreground">Zenith Bank</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Account Name:</span>
                        <span className="font-semibold text-foreground">Ewa Logistics Limited</span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-muted-foreground">Account No:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-amber-500">1312736500</span>
                          <button
                            onClick={handleCopyAccountNumber}
                            className="p-1 hover:bg-muted rounded transition-colors cursor-pointer text-muted-foreground"
                          >
                            {copiedAccount ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-border/50">
                        <span className="text-muted-foreground">Payment Reference:</span>
                        <span className="font-mono text-xs text-foreground">EXT-{selectedExtensionRental.id.slice(0, 8).toUpperCase()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Info Note */}
                  <div className="p-3 bg-amber-500/10 rounded-lg border border-amber-500/30 flex items-start gap-2">
                    <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-700">
                      Transfer the <strong>Amount to Transfer Now</strong> to the account above. Use the payment reference shown so our admin team can match your payment and finalize your extension quickly.
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button 
                    onClick={() => setShowExtensionPaymentModal(false)} 
                    disabled={isConfirmingExtensionPayment}
                    className="flex-1 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Close
                  </button>
                  <MagneticButton 
                    onClick={handleConfirmExtensionPayment}
                    disabled={isConfirmingExtensionPayment}
                    className="flex-1 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isConfirmingExtensionPayment ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Confirming...</>
                    ) : (
                      <><CheckCircle className="w-4 h-4" /> I've Made the Transfer</>
                    )}
                  </MagneticButton>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}