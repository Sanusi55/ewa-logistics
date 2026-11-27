"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Truck, MapPin, Package, Calendar, ArrowRight, CheckCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/toast-provider";
import Navbar from "@/components/navbar";
import MagneticButton from "@/components/magnetic-button";
import { createTruckBookingRequest } from "@/app/actions/truckBooking";

const TRUCK_CATEGORIES = [
  "Tipper Truck", "Side-body Truck", "Flatbed", "Van", "Lowbed", "Pickup Truck"
];

const STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT (Abuja)",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara",
  "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara"
];

const UNITS = ["Tons", "Trips", "Kg", "Pieces"];

export default function TruckBookingPage() {
  const { addToast } = useToast();
  const router = useRouter();
  const supabase = createClient();
  
  const [isLoading, setIsLoading] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    fetchCategories();
  }, []);

  async function fetchCategories() {
    const { data } = await supabase.from("truck_categories").select("id, name");
    if (data) setCategories(data);
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);

    const formData = new FormData(e.currentTarget);
    const result = await createTruckBookingRequest({
      categoryId: formData.get("categoryId") as string,
      pickupLocation: formData.get("pickupLocation") as string,
      deliveryLocation: formData.get("deliveryLocation") as string,
      materialType: formData.get("materialType") as string,
      quantity: parseFloat(formData.get("quantity") as string),
      unit: formData.get("unit") as string,
      customerState: formData.get("customerState") as string,
    });

    setIsLoading(false);

    if (result.error) {
      addToast({ type: "error", title: "Error", message: result.error });
    } else {
      addToast({ type: "success", title: "Request Submitted! 🚛", message: result.message });
      // ✅ FIXED: Redirect directly to the customer's truck bookings page to view bids
      router.push("/dashboard/customer/truck-bookings"); 
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      
      {/* Hero Section */}
      <section className="relative pt-32 pb-16 px-4 md:px-6 bg-gradient-to-b from-blue-900/20 to-background">
        <div className="max-w-5xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-sm font-medium mb-6">
              <Truck className="w-4 h-4" /> Reliable Haulage & Logistics
            </div>
            <h1 className="text-4xl md:text-5xl font-bold mb-4">Book a Truck for Your Haulage Needs</h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
              Select your truck type, enter your cargo details, and let verified drivers in your state compete with the best prices.
            </p>
          </motion.div>

          {/* Booking Form */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: 0.2 }}
            className="glass p-6 md:p-8 rounded-2xl border border-border max-w-3xl mx-auto text-left"
          >
            <form onSubmit={handleSubmit} className="space-y-6">
              
              {/* Truck Category & State */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-1.5 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-blue-500" /> Truck Category <span className="text-red-500">*</span>
                  </label>
                  <select name="categoryId" required className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer">
                    <option value="">Select truck type...</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-500" /> Your State <span className="text-red-500">*</span>
                  </label>
                  <select name="customerState" required className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer">
                    <option value="">Select state...</option>
                    {STATES.map((state) => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground mt-1">We will only notify drivers registered in this state.</p>
                </div>
              </div>

              {/* Locations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Pickup Location <span className="text-red-500">*</span></label>
                  <input name="pickupLocation" required placeholder="e.g., Sagamu Quarry, Ogun" className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Delivery Location <span className="text-red-500">*</span></label>
                  <input name="deliveryLocation" required placeholder="e.g., Lekki Phase 1, Lagos" className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                </div>
              </div>

              {/* Cargo Details */}
              <div className="p-5 bg-muted/30 rounded-xl border border-border space-y-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <Package className="w-4 h-4 text-blue-500" /> Cargo Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium mb-1.5">Material Type <span className="text-red-500">*</span></label>
                    <input name="materialType" required placeholder="e.g., 1-Inch Granite, Sand" className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Quantity <span className="text-red-500">*</span></label>
                    <input name="quantity" type="number" step="0.1" required placeholder="e.g., 30" className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                  </div>
                </div>
                <div className="max-w-xs">
                  <label className="block text-sm font-medium mb-1.5">Unit <span className="text-red-500">*</span></label>
                  <select name="unit" required className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer">
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>{unit}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Submit Button */}
              <MagneticButton
                type="submit"
                disabled={isLoading}
                className="w-full py-4 bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2 text-lg"
              >
                {isLoading ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Submitting Request...</>
                ) : (
                  <>Request Truck & Get Bids <ArrowRight className="w-5 h-5" /></>
                )}
              </MagneticButton>

              <p className="text-xs text-center text-muted-foreground">
                By submitting, you agree to EWA's haulage terms. Drivers will bid on your request, and you can choose the best offer.
              </p>
            </form>
          </motion.div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-16 px-4 md:px-6 max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-12">How Truck Booking Works</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            { icon: Package, title: "1. Submit Request", desc: "Enter your cargo details and locations." },
            { icon: Truck, title: "2. Drivers Bid", desc: "Verified drivers in your state submit their prices." },
            { icon: CheckCircle, title: "3. Choose & Pay", desc: "Compare offers, select a driver, and pay securely." },
            { icon: MapPin, title: "4. Track & Receive", desc: "Get a delivery code and track your haulage live." }
          ].map((step, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              className="glass p-6 rounded-2xl border border-border text-center"
            >
              <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500">
                <step.icon className="w-6 h-6" />
              </div>
              <h3 className="font-bold mb-2">{step.title}</h3>
              <p className="text-sm text-muted-foreground">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}