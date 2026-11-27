"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { 
  X, Calendar, CheckCircle, Loader2, Copy, Check, Banknote, Upload, 
  FileText, ChevronDown, ChevronUp, Clock, Truck, Fuel, UserCheck, AlertCircle,
  MapPin, Navigation
} from "lucide-react";
import { createEquipmentBooking } from "@/app/actions/equipment";
import { useToast } from "@/components/providers/toast-provider";
import MagneticButton from "@/components/magnetic-button";

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  listing: any;
}

export default function BookingModal({ isOpen, onClose, listing }: BookingModalProps) {
  const router = useRouter();
  const { addToast } = useToast();
  
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [paymentProofPreview, setPaymentProofPreview] = useState<string | null>(null);
  const [isTermsAccepted, setIsTermsAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  
  // ✅ Expandable terms viewer state
  const [showTerms, setShowTerms] = useState(false);

  // Calculate days and total cost
  const getDaysBetween = (start: string, end: string) => {
    if (!start || !end) return 0;
    const diff = new Date(end).getTime() - new Date(start).getTime();
    return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  const days = getDaysBetween(startDate, endDate);
  const totalCost = days * (listing.daily_rate || 0);
  const cautionFee = listing.caution_fee || 0;
  const deliveryCharge = listing.delivery_charge || 0;
  const totalDue = totalCost + cautionFee + deliveryCharge;
  
  // ✅ Validate minimum rental days
  const minRentalDays = listing.min_rental_days || 1;
  const meetsMinDays = days === 0 || days >= minRentalDays;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        addToast({ type: "error", title: "File Too Large", message: "Image must be less than 5MB." });
        e.target.value = "";
        return;
      }
      setPaymentProofFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setPaymentProofPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    // ✅ CRITICAL: Block submission if terms not accepted
    if (!isTermsAccepted) {
      addToast({ 
        type: "error", 
        title: "Terms Required", 
        message: "You must read and accept the owner's terms and conditions to proceed." 
      });
      return;
    }
    
    // ✅ Block if minimum rental days not met
    if (!meetsMinDays) {
      addToast({ 
        type: "error", 
        title: "Minimum Rental Not Met", 
        message: `This equipment requires a minimum rental of ${minRentalDays} day(s).` 
      });
      return;
    }

    setIsSubmitting(true);
    
    const formData = new FormData(e.currentTarget);
    if (paymentProofFile) {
      formData.append("paymentProof", paymentProofFile);
    }

    const result = await createEquipmentBooking(formData);

    setIsSubmitting(false);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Booking Submitted! 🎉", message: result.message });
      router.push("/dashboard/rental-customer");
      
      // Reset form state
      setStartDate("");
      setEndDate("");
      setPaymentReference("");
      setPaymentProofFile(null);
      setPaymentProofPreview(null);
      setIsTermsAccepted(false);
      setShowTerms(false);
      
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div className="glass rounded-2xl max-w-lg w-full p-6 pointer-events-auto shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6 sticky top-0 bg-background/95 backdrop-blur z-10 pb-4 border-b border-border">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-orange-500" /> Book Equipment
                </h3>
                <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* ✅ UPDATED: Equipment Summary with LGA/Address */}
              <div className="p-4 bg-muted/30 rounded-xl mb-4">
                <p className="font-bold text-lg">{listing.name}</p>
                <p className="text-sm text-muted-foreground">{listing.category_name}</p>
                
                {/* Location with State + LGA */}
                <div className="mt-1.5 space-y-0.5">
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 flex-shrink-0" /> {listing.location_state}
                  </p>
                  {listing.location_lga && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 pl-5">
                      <Navigation className="w-3 h-3 flex-shrink-0" /> {listing.location_lga}
                    </p>
                  )}
                </div>
                
                <p className="text-sm text-orange-500 font-semibold mt-2">₦{listing.daily_rate?.toLocaleString()} / day</p>
              </div>

              {/* ✅ Additional Listing Details */}
              <div className="grid grid-cols-2 gap-2 mb-4">
                {listing.weekly_rate && (
                  <div className="p-2.5 bg-muted/30 rounded-lg text-xs">
                    <p className="text-muted-foreground">Weekly Rate</p>
                    <p className="font-semibold">₦{listing.weekly_rate.toLocaleString()}</p>
                  </div>
                )}
                {listing.monthly_rate && (
                  <div className="p-2.5 bg-muted/30 rounded-lg text-xs">
                    <p className="text-muted-foreground">Monthly Rate</p>
                    <p className="font-semibold">₦{listing.monthly_rate.toLocaleString()}</p>
                  </div>
                )}
                {listing.includes_operator && (
                  <div className="p-2.5 bg-blue-500/10 rounded-lg text-xs border border-blue-500/20 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-blue-500" />
                    <span className="font-semibold text-blue-600">Operator Included</span>
                  </div>
                )}
                {listing.includes_fuel && (
                  <div className="p-2.5 bg-green-500/10 rounded-lg text-xs border border-green-500/20 flex items-center gap-1.5">
                    <Fuel className="w-3.5 h-3.5 text-green-500" />
                    <span className="font-semibold text-green-600">Fuel Included</span>
                  </div>
                )}
                {minRentalDays > 1 && (
                  <div className="p-2.5 bg-amber-500/10 rounded-lg text-xs border border-amber-500/20 flex items-center gap-1.5 col-span-2">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    <span className="font-semibold text-amber-600">Minimum Rental: {minRentalDays} day(s)</span>
                  </div>
                )}
                {deliveryCharge > 0 && (
                  <div className="p-2.5 bg-purple-500/10 rounded-lg text-xs border border-purple-500/20 flex items-center gap-1.5 col-span-2">
                    <Truck className="w-3.5 h-3.5 text-purple-500" />
                    <span className="font-semibold text-purple-600">Delivery Charge: ₦{deliveryCharge.toLocaleString()}</span>
                  </div>
                )}
              </div>

              {/* ✅ Owner's Terms & Conditions (Scrollable) */}
              {listing.terms_and_conditions && (
                <div className="mb-4">
                  <button
                    type="button"
                    onClick={() => setShowTerms(!showTerms)}
                    className="w-full flex items-center justify-between p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-xl hover:bg-yellow-500/20 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-yellow-700">
                      <FileText className="w-4 h-4" />
                      {showTerms ? "Hide" : "View"} Owner's Terms & Conditions
                    </span>
                    {showTerms ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  
                  <AnimatePresence>
                    {showTerms && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-2 p-4 bg-background/80 border border-border rounded-xl max-h-48 overflow-y-auto">
                          <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                            {listing.terms_and_conditions}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Bank Details Card */}
              <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl mb-4">
                <div className="flex items-start gap-3 mb-3">
                  <Banknote className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm text-blue-600 dark:text-blue-400">Payment Instructions</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Please make a bank transfer of <span className="font-semibold text-foreground">₦{totalDue.toLocaleString()}</span> to the account below to confirm your booking.
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-sm bg-background/50 p-3 rounded-lg border border-border/50">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Bank:</span>
                    <span className="font-semibold text-foreground">Zenith Bank</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Account Name:</span>
                    <span className="font-semibold text-foreground">Ewa Logistics Limited</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-border/50">
                    <span className="text-muted-foreground">Account No:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400 text-lg tracking-wide">1312736500</span>
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText("1312736500");
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                          addToast({ type: "success", title: "Copied!", message: "Account number copied to clipboard." });
                        }}
                        className="p-1.5 hover:bg-muted rounded-md transition-colors cursor-pointer text-muted-foreground hover:text-foreground"
                        title="Copy Account Number"
                      >
                        {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Hidden fields for server action */}
                <input type="hidden" name="listingId" value={listing.id} />
                <input type="hidden" name="totalRentalCost" value={totalCost} />
                <input type="hidden" name="cautionFee" value={cautionFee} />

                {/* Date Selection */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Start Date <span className="text-red-500">*</span></label>
                    <input
                      name="startDate"
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      min={new Date().toISOString().split("T")[0]}
                      className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">End Date <span className="text-red-500">*</span></label>
                    <input
                      name="endDate"
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      min={startDate || new Date().toISOString().split("T")[0]}
                      className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>
                </div>

                {/* ✅ Min rental days warning */}
                {days > 0 && !meetsMinDays && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-red-600">
                      This equipment requires a minimum rental of <strong>{minRentalDays} day(s)</strong>. Please extend your dates.
                    </p>
                  </div>
                )}

                {/* Payment Details */}
                <div className="space-y-4 p-4 bg-muted/30 rounded-xl border border-border/50">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">
                      Bank Transfer Reference <span className="text-muted-foreground font-normal">(Optional)</span>
                    </label>
                    <input
                      name="paymentReference"
                      type="text"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="e.g., TRX-98231 or Sender Name"
                      className="w-full px-4 py-2.5 bg-background/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">
                      Payment Proof Image <span className="text-muted-foreground font-normal">(Optional)</span>
                    </label>
                    <div className="relative border-2 border-dashed border-muted-foreground/20 rounded-xl p-4 text-center hover:bg-muted/50 transition-colors cursor-pointer">
                      <input 
                        name="paymentProof"
                        type="file" 
                        accept="image/*" 
                        onChange={handleFileChange} 
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                      />
                      {paymentProofPreview ? (
                        <div className="relative inline-block">
                          <img src={paymentProofPreview} alt="Proof Preview" className="max-h-40 mx-auto rounded-lg object-cover" />
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setPaymentProofFile(null);
                              setPaymentProofPreview(null);
                              const input = document.querySelector('input[name="paymentProof"]') as HTMLInputElement;
                              if (input) input.value = "";
                            }}
                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600 transition-colors shadow-sm"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                          <Upload className="w-6 h-6" />
                          <p className="text-sm font-medium">Click to upload receipt</p>
                          <p className="text-xs">JPG, PNG up to 5MB</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Cost Breakdown */}
                {days > 0 && (
                  <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Duration:</span>
                      <span className="font-semibold">{days} day(s)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Rental Cost:</span>
                      <span className="font-semibold">₦{totalCost.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Refundable Caution Fee:</span>
                      <span className="font-semibold">₦{cautionFee.toLocaleString()}</span>
                    </div>
                    {deliveryCharge > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Delivery Charge:</span>
                        <span className="font-semibold">₦{deliveryCharge.toLocaleString()}</span>
                      </div>
                    )}
                    <div className="border-t border-green-500/20 pt-2 flex justify-between text-base font-bold text-green-600 dark:text-green-400">
                      <span>Total Due Now:</span>
                      <span>₦{totalDue.toLocaleString()}</span>
                    </div>
                  </div>
                )}

                {/* ✅ CRITICAL: MANDATORY TERMS ACCEPTANCE */}
                <div className={`p-4 rounded-xl border ${
                  isTermsAccepted 
                    ? "bg-green-500/10 border-green-500/30" 
                    : "bg-yellow-500/10 border-yellow-500/30"
                }`}>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      name="isTermsAccepted"
                      type="checkbox"
                      checked={isTermsAccepted}
                      onChange={(e) => setIsTermsAccepted(e.target.checked)}
                      className="mt-1 w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500"
                      required
                    />
                    <span className="text-sm text-muted-foreground">
                      {listing.terms_and_conditions ? (
                        <>
                          I have read the <button 
                            type="button"
                            onClick={() => setShowTerms(true)}
                            className="text-orange-500 font-semibold underline hover:text-orange-600"
                          >
                            Owner's Terms and Conditions
                          </button> and I accept them, including policies on damage, breakdowns, and cancellations.
                        </>
                      ) : (
                        <>
                          I accept the <span className="font-semibold text-foreground">Owner's Terms and Conditions</span>, including policies on damage, breakdowns, and cancellations.
                        </>
                      )}
                      <span className="text-red-500"> *</span>
                    </span>
                  </label>
                  
                  {/* ✅ Visual feedback: show warning if not accepted */}
                  {!isTermsAccepted && (
                    <p className="text-xs text-yellow-700 mt-2 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      You must accept the terms before submitting your booking.
                    </p>
                  )}
                </div>

                {/* Submit Button - DISABLED until terms accepted */}
                <MagneticButton
                  type="submit"
                  disabled={isSubmitting || !isTermsAccepted || !startDate || !endDate || !meetsMinDays}
                  className="w-full py-3.5 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</>
                  ) : !isTermsAccepted ? (
                    <>Accept Terms to Continue</>
                  ) : !meetsMinDays ? (
                    <>Extend Rental to {minRentalDays} Days</>
                  ) : (
                    <><CheckCircle className="w-4 h-4" /> Submit Booking Request</>
                  )}
                </MagneticButton>
                
                {/* ✅ Helpful note */}
                <p className="text-xs text-center text-muted-foreground">
                  Payment is subject to availability confirmation from the equipment owner.
                </p>
              </form>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}