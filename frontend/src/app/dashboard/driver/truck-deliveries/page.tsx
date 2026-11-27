"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Truck, MapPin, Package, Clock, CheckCircle, Loader2, 
  KeyRound, AlertCircle, Phone, User 
} from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import DashboardLayout from "@/components/dashboard-layout";
import MagneticButton from "@/components/magnetic-button";
import { getDriverAssignedTruckJobs, confirmTruckDelivery } from "@/app/actions/truckBooking";

export default function DriverTruckDeliveriesPage() {
  const { addToast } = useToast();
  
  const [jobs, setJobs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  
  // Code input state
  const [deliveryCode, setDeliveryCode] = useState("");

  useEffect(() => {
    fetchJobs();
  }, []);

  async function fetchJobs() {
    setIsLoading(true);
    const result = await getDriverAssignedTruckJobs();
    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      setJobs(result.jobs || []);
    }
    setIsLoading(false);
  }

  const handleConfirmDelivery = async (bookingId: string) => {
    if (deliveryCode.length !== 4) {
      addToast({ type: "error", title: "Invalid Code", message: "Please enter the full 4-digit delivery code." });
      return;
    }

    setConfirmingId(bookingId);
    const result = await confirmTruckDelivery(bookingId, deliveryCode);
    setConfirmingId(null);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Success! 🎉", message: result.message });
      setDeliveryCode(""); // Clear input
      fetchJobs(); // Refresh list to show updated status
    }
  };

  const formatStatus = (status: string) => {
    switch (status) {
      case "pending_delivery_payment": return "Awaiting Customer Payment";
      case "driver_assigned": return "Driver Assigned (Ready to Load)";
      case "in_transit": return "In Transit";
      case "delivered": return "Delivered";
      default: return status.replace(/_/g, " ").toUpperCase();
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending_delivery_payment": return "bg-yellow-500/10 text-yellow-600 border-yellow-500/20";
      case "driver_assigned": return "bg-blue-500/10 text-blue-600 border-blue-500/20";
      case "in_transit": return "bg-purple-500/10 text-purple-600 border-purple-500/20";
      case "delivered": return "bg-green-500/10 text-green-600 border-green-500/20";
      default: return "bg-gray-500/10 text-gray-600 border-gray-500/20";
    }
  };

  return (
    <DashboardLayout>
      <div className="pt-24 pb-12 px-4 md:px-6 max-w-5xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Truck className="w-8 h-8 text-blue-500" /> My Truck Deliveries
            </h1>
            <p className="text-muted-foreground mt-1">Track your assigned haulage jobs and confirm deliveries.</p>
          </div>
          <button onClick={fetchJobs} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer" title="Refresh">
            <Clock className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Jobs List */}
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="glass p-12 rounded-2xl text-center border border-dashed border-border">
            <Truck className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-bold mb-2">No active deliveries</h3>
            <p className="text-muted-foreground">You don't have any assigned truck jobs at the moment.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {jobs.map((job, index) => (
              <motion.div
                key={job.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="glass rounded-2xl border border-border p-6"
              >
                {/* Job Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusColor(job.status)}`}>
                        {formatStatus(job.status)}
                      </span>
                    </div>
                    <h3 className="font-bold text-lg flex items-center gap-2">
                      <Package className="w-4 h-4 text-blue-500" /> 
                      {job.material_type} ({job.quantity} {job.unit})
                    </h3>
                  </div>
                  
                  {job.status === "delivered" && (
                    <div className="flex items-center gap-2 text-green-600 font-semibold bg-green-500/10 px-4 py-2 rounded-xl">
                      <CheckCircle className="w-5 h-5" /> Delivery Confirmed
                    </div>
                  )}
                </div>

                {/* Route & Customer Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-muted/30 rounded-xl mb-4">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full bg-orange-500 mt-2 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Pickup</p>
                        <p className="font-medium text-sm">{job.pickup_location}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full bg-green-500 mt-2 flex-shrink-0" />
                      <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Dropoff</p>
                        <p className="font-medium text-sm">{job.delivery_location}</p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3 border-t md:border-t-0 md:border-l border-border pt-3 md:pt-0 md:pl-4">
                    <div className="flex items-center gap-2 text-sm">
                      <User className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">{job.customer_name}</span>
                    </div>
                    <a href={`tel:${job.customer_phone}`} className="flex items-center gap-2 text-sm text-blue-500 hover:underline cursor-pointer">
                      <Phone className="w-4 h-4" />
                      <span>{job.customer_phone}</span>
                    </a>
                  </div>
                </div>

                {/* Delivery Code Confirmation Section */}
                {job.status !== "delivered" && (
                  <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl">
                    <h4 className="font-semibold text-sm mb-3 flex items-center gap-2 text-blue-600 dark:text-blue-400">
                      <KeyRound className="w-4 h-4" /> Confirm Delivery
                    </h4>
                    <p className="text-xs text-muted-foreground mb-4">
                      Ask the customer for their 4-digit delivery code to officially complete this trip and trigger payment release.
                    </p>
                    
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        maxLength={4}
                        value={deliveryCode}
                        onChange={(e) => setDeliveryCode(e.target.value.replace(/[^0-9]/g, "").toUpperCase())}
                        placeholder="0000"
                        className="flex-1 px-4 py-3 bg-background border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500 text-center text-2xl font-bold tracking-widest font-mono"
                      />
                      <MagneticButton
                        onClick={() => handleConfirmDelivery(job.id)}
                        disabled={confirmingId === job.id || deliveryCode.length !== 4}
                        className="px-8 py-3 bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2 min-w-[160px]"
                      >
                        {confirmingId === job.id ? (
                          <><Loader2 className="w-4 h-4 animate-spin" /> Verifying...</>
                        ) : (
                          <><CheckCircle className="w-4 h-4" /> Confirm Delivery</>
                        )}
                      </MagneticButton>
                    </div>
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}