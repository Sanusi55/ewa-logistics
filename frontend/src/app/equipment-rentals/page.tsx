"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Search, MapPin, Filter, Wrench, Calendar, ShieldCheck, ArrowRight, Clock, Navigation } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/toast-provider";
import Navbar from "@/components/navbar";
import MagneticButton from "@/components/magnetic-button";
import BookingModal from "@/components/equipment/BookingModal";

const CATEGORIES = ["All", "Concrete Mixer", "Excavator", "Wheel Loader", "Grader", "Roller"];

// ✅ UPDATED: All 36 States + FCT (Abuja)
const STATES = [
  "All", "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT (Abuja)",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara",
  "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara"
];

export default function EquipmentRentalsPage() {
  const { addToast } = useToast();
  const supabase = createClient();
  
  const [listings, setListings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [stateFilter, setStateFilter] = useState("All");
  
  const [selectedListing, setSelectedListing] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    fetchListings();
  }, []);

  async function fetchListings() {
    setIsLoading(true);
    // ✅ UPDATED: Now also fetches location_lga
    const { data, error } = await supabase
      .from("equipment_listings")
      .select(`
        id,
        name,
        description,
        daily_rate,
        weekly_rate,
        monthly_rate,
        caution_fee,
        operator_fee,
        delivery_charge,
        min_rental_days,
        includes_operator,
        includes_fuel,
        terms_and_conditions,
        location_state,
        location_lga,
        photos,
        equipment_categories (name)
      `)
      .eq("status", "approved")
      .eq("is_available", true)
      .order("created_at", { ascending: false });

    if (error) {
      addToast({ type: "error", title: "Error", message: "Failed to load equipment." });
    } else {
      // Format the data to flatten the category name
      const formatted = data?.map((item: any) => ({
        ...item,
        category_name: item.equipment_categories?.name || "Uncategorized",
        image_url: item.photos?.[0] || "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&q=80&w=800"
      })) || [];
      setListings(formatted);
    }
    setIsLoading(false);
  }

  const filteredListings = listings.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === "All" || item.category_name === categoryFilter;
    const matchesState = stateFilter === "All" || item.location_state === stateFilter;
    return matchesSearch && matchesCategory && matchesState;
  });

  const handleOpenBooking = (listing: any) => {
    setSelectedListing(listing);
    setIsModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      
      {/* Hero Section */}
      <section className="relative pt-32 pb-16 px-4 md:px-6 bg-gradient-to-b from-orange-900/20 to-background">
        <div className="max-w-5xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-sm font-medium mb-6">
              <Wrench className="w-4 h-4" /> Heavy Machinery & Equipment
            </div>
            <h1 className="text-4xl md:text-5xl font-bold mb-4">Rent Premium Construction Equipment</h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
              Browse verified excavators, mixers, loaders, and more. Secure your booking with escrow protection and transparent owner terms.
            </p>
          </motion.div>

          {/* Search & Filter Bar */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: 0.2 }}
            className="glass p-4 md:p-6 rounded-2xl border border-border max-w-4xl mx-auto"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search equipment (e.g., 'Excavator')..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500"
                />
              </div>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 appearance-none cursor-pointer"
                >
                  {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <select
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 appearance-none cursor-pointer"
                >
                  {STATES.map((state) => <option key={state} value={state}>{state}</option>)}
                </select>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Listings Grid */}
      <section className="py-12 px-4 md:px-6 max-w-7xl mx-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500" />
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="text-center py-20">
            <Wrench className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-bold mb-2">No equipment found</h3>
            <p className="text-muted-foreground">Try adjusting your search or filter criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredListings.map((listing, index) => (
              <motion.div
                key={listing.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="glass rounded-2xl border border-border overflow-hidden hover:border-orange-500/30 transition-all group flex flex-col"
              >
                <div className="relative h-48 bg-muted overflow-hidden">
                  <img
                    src={listing.image_url}
                    alt={listing.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/60 backdrop-blur-sm text-white text-xs font-medium border border-white/10">
                    {listing.category_name}
                  </div>
                  {/* ✅ Verified Owner Badge */}
                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-green-500/90 backdrop-blur-sm text-white text-xs font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between mb-2">
                    <h3 className="text-xl font-bold">{listing.name}</h3>
                  </div>
                  
                  {/* ✅ UPDATED: Location with LGA/Address below state */}
                  <div className="mb-4 space-y-0.5">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin className="w-4 h-4 flex-shrink-0" /> {listing.location_state}
                    </div>
                    {listing.location_lga && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground pl-6">
                        <Navigation className="w-3 h-3 flex-shrink-0" /> {listing.location_lga}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 mb-6 flex-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Daily Rate:</span>
                      <span className="font-bold text-orange-500">₦{listing.daily_rate?.toLocaleString()}</span>
                    </div>
                    {listing.weekly_rate && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">Weekly Rate:</span>
                        <span className="font-semibold">₦{listing.weekly_rate.toLocaleString()}</span>
                      </div>
                    )}
                    {listing.monthly_rate && (
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">Monthly Rate:</span>
                        <span className="font-semibold">₦{listing.monthly_rate.toLocaleString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Caution Fee:</span>
                      <span className="font-semibold">₦{(listing.caution_fee || 0).toLocaleString()}</span>
                    </div>
                    {/* ✅ Min rental days + operator/fuel indicators */}
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Min. Rental:
                      </span>
                      <span className="font-semibold">{listing.min_rental_days || 1} day(s)</span>
                    </div>
                    {(listing.includes_operator || listing.includes_fuel) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {listing.includes_operator && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 text-xs font-medium border border-blue-500/20">
                            👷 Operator Included
                          </span>
                        )}
                        {listing.includes_fuel && (
                          <span className="px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 text-xs font-medium border border-green-500/20">
                            ⛽ Fuel Included
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <MagneticButton
                    onClick={() => handleOpenBooking(listing)}
                    className="w-full py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white font-semibold rounded-xl hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
                  >
                    View Details & Book <ArrowRight className="w-4 h-4" />
                  </MagneticButton>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Booking Modal */}
      {selectedListing && (
        <BookingModal 
          isOpen={isModalOpen} 
          onClose={() => setIsModalOpen(false)} 
          listing={selectedListing} 
        />
      )}
    </div>
  );
}