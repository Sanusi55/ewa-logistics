"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Truck, MapPin, Package, Clock, DollarSign, Send, Loader2, 
  CheckCircle, AlertCircle, X, ArrowRight 
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/providers/toast-provider";
import DashboardLayout from "@/components/dashboard-layout";
import MagneticButton from "@/components/magnetic-button";
import { getAvailableTruckJobs, submitTruckBid } from "@/app/actions/truckBooking";

export default function DriverTruckJobsPage() {
  const { addToast } = useToast();
  const router = useRouter();
  
  const [jobs, setJobs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Bid Form State
  const [bidAmount, setBidAmount] = useState("");
  const [arrivalTime, setArrivalTime] = useState("");
  const [bidMessage, setBidMessage] = useState("");

  useEffect(() => {
    fetchJobs();
  }, []);

  async function fetchJobs() {
    setIsLoading(true);
    const result = await getAvailableTruckJobs();
    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      setJobs(result.jobs || []);
    }
    setIsLoading(false);
  }

  const handleOpenBidModal = (job: any) => {
    if (job.hasBid) {
      addToast({ type: "info", title: "Already Bid", message: "You have already submitted a bid for this job." });
      return;
    }
    setSelectedJob(job);
    setBidAmount("");
    setArrivalTime("");
    setBidMessage("");
    setIsModalOpen(true);
  };

  const handleSubmitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bidAmount || !arrivalTime) {
      addToast({ type: "error", title: "Missing Info", message: "Please enter your price and arrival time." });
      return;
    }

    setIsSubmitting(true);
    const result = await submitTruckBid(
      selectedJob.id, 
      parseFloat(bidAmount), 
      parseInt(arrivalTime), 
      bidMessage
    );
    setIsSubmitting(false);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Bid Sent! 🚛", message: result.message });
      setIsModalOpen(false);
      fetchJobs(); // Refresh to show the new bid status
    }
  };

  const formatNaira = (amount: number) => 
    new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);

  return (
    <DashboardLayout>
      <div className="pt-24 pb-12 px-4 md:px-6 max-w-5xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Truck className="w-8 h-8 text-blue-500" /> Available Truck Jobs
            </h1>
            <p className="text-muted-foreground mt-1">Jobs matching your truck type and state.</p>
          </div>
          <button onClick={fetchJobs} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer" title="Refresh">
            <ArrowRight className="w-5 h-5 text-muted-foreground" />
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
            <h3 className="text-xl font-bold mb-2">No jobs available right now</h3>
            <p className="text-muted-foreground">Check back later for new haulage requests in your area.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {jobs.map((job, index) => (
              <motion.div
                key={job.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={`glass rounded-2xl border border-border p-6 hover:border-blue-500/30 transition-all ${job.hasBid ? 'opacity-75' : ''}`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Package className="w-4 h-4 text-blue-500" />
                      <span className="font-bold text-lg">{job.material_type}</span>
                      <span className="text-sm text-muted-foreground">({job.quantity} {job.unit})</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Posted {new Date(job.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                  </div>
                  
                  {job.hasBid ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-green-500/10 text-green-600 border border-green-500/20">
                      <CheckCircle className="w-3 h-3" /> You Bid: {formatNaira(job.truck_bids.find((b: any) => b.driver_id === job.customer_id)?.bid_amount || 0)}
                    </span>
                  ) : (
                    <MagneticButton 
                      onClick={() => handleOpenBidModal(job)}
                      className="px-6 py-2.5 bg-blue-500 text-white rounded-xl font-bold hover:bg-blue-600 transition-colors flex items-center gap-2"
                    >
                      <DollarSign className="w-4 h-4" /> Place Bid
                    </MagneticButton>
                  )}
                </div>

                {/* Route Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-muted/30 rounded-xl mb-4">
                  <div className="flex items-start gap-3">
                    <div className="w-2 h-2 rounded-full bg-orange-500 mt-2" />
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">Pickup</p>
                      <p className="font-medium text-sm">{job.pickup_location}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-2 h-2 rounded-full bg-green-500 mt-2" />
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">Dropoff</p>
                      <p className="font-medium text-sm">{job.delivery_location}</p>
                    </div>
                  </div>
                </div>

                {/* Meta Info */}
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {job.customer_state}</span>
                  {job.lowestBid && (
                    <span className="flex items-center gap-1 text-blue-500 font-medium">
                      <TrendingUp className="w-3 h-3" /> Lowest current bid: {formatNaira(job.lowestBid)}
                    </span>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Bid Modal */}
        <AnimatePresence>
          {isModalOpen && selectedJob && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => !isSubmitting && setIsModalOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
              >
                <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto shadow-2xl border border-border">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold flex items-center gap-2">
                      <DollarSign className="w-5 h-5 text-blue-500" /> Submit Your Bid
                    </h3>
                    <button onClick={() => setIsModalOpen(false)} disabled={isSubmitting} className="p-2 hover:bg-muted rounded-lg cursor-pointer">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-4 bg-muted/30 rounded-xl mb-6 text-sm">
                    <p className="font-bold">{selectedJob.material_type} ({selectedJob.quantity} {selectedJob.unit})</p>
                    <p className="text-muted-foreground mt-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> {selectedJob.pickup_location} → {selectedJob.delivery_location}</p>
                  </div>

                  <form onSubmit={handleSubmitBid} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Your Price (₦) <span className="text-red-500">*</span></label>
                      <input
                        type="number"
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        placeholder="e.g. 50000"
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500 text-lg font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Estimated Arrival (Minutes) <span className="text-red-500">*</span></label>
                      <input
                        type="number"
                        value={arrivalTime}
                        onChange={(e) => setArrivalTime(e.target.value)}
                        placeholder="e.g. 45"
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Message to Customer (Optional)</label>
                      <textarea
                        value={bidMessage}
                        onChange={(e) => setBidMessage(e.target.value)}
                        rows={2}
                        placeholder="e.g., I am nearby and ready to load immediately."
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500 resize-none"
                      />
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button type="button" onClick={() => setIsModalOpen(false)} disabled={isSubmitting} className="flex-1 py-3 rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50">
                        Cancel
                      </button>
                      <MagneticButton type="submit" disabled={isSubmitting} className="flex-1 py-3 bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
                        {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</> : <><Send className="w-4 h-4" /> Submit Bid</>}
                      </MagneticButton>
                    </div>
                  </form>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </DashboardLayout>
  );
}

// Helper icon for lowest bid
function TrendingUp({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline><polyline points="16 7 22 7 22 13"></polyline></svg>
  );
}