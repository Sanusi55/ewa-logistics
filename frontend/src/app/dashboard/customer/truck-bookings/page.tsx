"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Truck, MapPin, Package, Clock, DollarSign, CheckCircle, 
  Loader2, AlertCircle, ChevronDown, ChevronUp, ArrowRight 
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/providers/toast-provider";
import DashboardLayout from "@/components/dashboard-layout";
import MagneticButton from "@/components/magnetic-button";
import { getCustomerTruckBookings, acceptTruckBid } from "@/app/actions/truckBooking";

export default function CustomerTruckBookingsPage() {
  const { addToast } = useToast();
  const router = useRouter();
  
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedBooking, setExpandedBooking] = useState<string | null>(null);
  const [isAccepting, setIsAccepting] = useState(false);

  useEffect(() => {
    fetchBookings();
  }, []);

  async function fetchBookings() {
    setIsLoading(true);
    const result = await getCustomerTruckBookings();
    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      setBookings(result.bookings || []);
    }
    setIsLoading(false);
  }

  const handleAcceptBid = async (bookingId: string, bidId: string) => {
    if (!confirm("Are you sure you want to select this driver? You will be prompted to pay the delivery fee to confirm the booking.")) return;
    
    setIsAccepting(true);
    const result = await acceptTruckBid(bookingId, bidId);
    setIsAccepting(false);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Driver Selected! 🎉", message: result.message });
      fetchBookings(); // Refresh to show updated status
    }
  };

  const formatNaira = (amount: number) => 
    new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);

  const toggleExpand = (id: string) => {
    setExpandedBooking(expandedBooking === id ? null : id);
  };

  return (
    <DashboardLayout>
      <div className="pt-24 pb-12 px-4 md:px-6 max-w-5xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Truck className="w-8 h-8 text-orange-500" /> My Truck Bookings
            </h1>
            <p className="text-muted-foreground mt-1">Review driver bids and select the best offer for your haulage.</p>
          </div>
          <MagneticButton onClick={() => router.push("/truck-booking")} className="px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors flex items-center gap-2">
            <Package className="w-4 h-4" /> Request New Truck
          </MagneticButton>
        </div>

        {/* Bookings List */}
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
          </div>
        ) : bookings.length === 0 ? (
          <div className="glass p-12 rounded-2xl text-center border border-dashed border-border">
            <Truck className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-bold mb-2">No truck bookings yet</h3>
            <p className="text-muted-foreground mb-6">Request a truck to start receiving bids from verified drivers.</p>
            <MagneticButton onClick={() => router.push("/truck-booking")} className="px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors">
              Request a Truck
            </MagneticButton>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking, index) => (
              <motion.div
                key={booking.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="glass rounded-2xl border border-border overflow-hidden"
              >
                {/* Booking Summary Header */}
                <div 
                  onClick={() => toggleExpand(booking.id)}
                  className="p-6 cursor-pointer hover:bg-muted/30 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        booking.status === "driver_searching" ? "bg-blue-500/10 text-blue-600" :
                        booking.status === "pending_delivery_payment" ? "bg-yellow-500/10 text-yellow-600" :
                        "bg-green-500/10 text-green-600"
                      }`}>
                        {booking.status.replace(/_/g, " ").toUpperCase()}
                      </span>
                      <span className="text-sm text-muted-foreground">{new Date(booking.created_at).toLocaleDateString()}</span>
                    </div>
                    <h3 className="font-bold text-lg">{booking.material_type} ({booking.quantity} {booking.unit})</h3>
                    <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5" /> {booking.pickup_location} → {booking.delivery_location}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    {booking.status === "driver_searching" && (
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground">Active Bids</p>
                        <p className="font-bold text-orange-500">{booking.truck_bids?.length || 0}</p>
                      </div>
                    )}
                    {booking.status === "pending_delivery_payment" && (
                      <MagneticButton 
                        onClick={(e) => { e.stopPropagation(); /* TODO: Link to payment page */ }}
                        className="px-4 py-2 bg-green-500 text-white rounded-lg font-bold hover:bg-green-600 transition-colors text-sm"
                      >
                        Pay & Confirm
                      </MagneticButton>
                    )}
                    {expandedBooking === booking.id ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
                  </div>
                </div>

                {/* Expanded Bids Section */}
                <AnimatePresence>
                  {expandedBooking === booking.id && booking.status === "driver_searching" && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-border bg-muted/20"
                    >
                      <div className="p-6">
                        <h4 className="font-semibold mb-4 flex items-center gap-2">
                          <DollarSign className="w-4 h-4 text-orange-500" /> Driver Bids ({booking.truck_bids?.length || 0})
                        </h4>

                        {(!booking.truck_bids || booking.truck_bids.length === 0) ? (
                          <div className="text-center py-8 text-muted-foreground">
                            <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            <p>No bids yet. Drivers in {booking.customer_state} will be notified.</p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {booking.truck_bids.map((bid: any) => (
                              <div key={bid.id} className="p-4 bg-background rounded-xl border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="font-bold">{bid.driver_name}</span>
                                    {bid.bid_amount === booking.lowestBid && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-500/10 text-green-600 border border-green-500/20">
                                        LOWEST PRICE
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-sm text-muted-foreground flex items-center gap-3">
                                    <span className="flex items-center gap-1"><Truck className="w-3.5 h-3.5" /> {bid.truck_plate_number}</span>
                                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {bid.estimated_arrival_minutes} mins</span>
                                  </p>
                                  {bid.driver_message && (
                                    <p className="text-sm text-muted-foreground mt-2 italic bg-muted/50 p-2 rounded-lg">"{bid.driver_message}"</p>
                                  )}
                                </div>

                                <div className="flex items-center gap-4 md:justify-end">
                                  <div className="text-right">
                                    <p className="text-xs text-muted-foreground">Total Price</p>
                                    <p className="text-xl font-bold text-orange-500">{formatNaira(bid.bid_amount)}</p>
                                  </div>
                                  <MagneticButton
                                    onClick={() => handleAcceptBid(booking.id, bid.id)}
                                    disabled={isAccepting}
                                    className="px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors flex items-center gap-2 disabled:opacity-50"
                                  >
                                    {isAccepting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                                    Accept
                                  </MagneticButton>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}