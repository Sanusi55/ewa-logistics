"use client";

import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Search, Heart, Eye, ShoppingCart, Package, Truck,
  MapPin, Star, Shield, Award, TrendingUp, X, Loader2, RefreshCw,
  Plus, Minus, Trash2, AlertCircle, CheckCircle, Building2
} from "lucide-react";
import Link from "next/link";
import Navbar from "@/components/navbar";
import { useToast } from "@/components/providers/toast-provider";
import { getMaterials } from "@/app/actions/materials";
import { createClient } from "@/lib/supabase/client";

interface Material {
  id: string;
  name: string;
  description: string;
  price_per_ton: number;
  unit: string;
  image_url: string;
  supplier_id: string;
  is_active: boolean;
  created_at: string;
  town?: string;
  lga?: string;
}

interface Supplier {
  id: string;
  full_name: string;
  state?: string;
  town?: string;
  lga?: string;
}

interface CartItem {
  material: Material;
  quantity: number;
}

export default function MaterialsPage() {
  const { addToast } = useToast();
  const supabase = createClient();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Record<string, Supplier>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [quickViewItem, setQuickViewItem] = useState<Material | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState({ 
    category: "all", 
    priceRange: "all", 
    state: "all",
    sortBy: "newest" 
  });
  
  const [shuffleSeed, setShuffleSeed] = useState(1);

  // ✅ Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartSupplierId, setCartSupplierId] = useState<string | null>(null);
  const [cartSupplierName, setCartSupplierName] = useState<string>("");

  // Load cart from localStorage on mount
  useEffect(() => {
    const savedCart = localStorage.getItem("ewa_cart");
    const savedSupplier = localStorage.getItem("ewa_cart_supplier");
    const savedSupplierName = localStorage.getItem("ewa_cart_supplier_name");
    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
        setCartSupplierId(savedSupplier);
        setCartSupplierName(savedSupplierName || "");
      } catch (e) {
        console.error("Failed to parse cart:", e);
      }
    }
  }, []);

  // Save cart to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem("ewa_cart", JSON.stringify(cart));
    if (cartSupplierId) {
      localStorage.setItem("ewa_cart_supplier", cartSupplierId);
      localStorage.setItem("ewa_cart_supplier_name", cartSupplierName);
    } else {
      localStorage.removeItem("ewa_cart_supplier");
      localStorage.removeItem("ewa_cart_supplier_name");
    }
  }, [cart, cartSupplierId, cartSupplierName]);

  useEffect(() => {
    async function fetchMaterials() {
      setIsLoading(true);
      console.log("🔍 Fetching materials...");
      
      const { data, error } = await getMaterials();
      
      if (error) {
        console.error("❌ Error fetching materials:", error);
        addToast({ type: "error", title: "Error", message: "Failed to load materials" });
      } else {
        console.log("✅ Materials fetched:", data?.length || 0, "items");
        setMaterials(data || []);
        
        if (data && data.length > 0) {
          const validMaterials = data.filter(m => m.supplier_id);
          const supplierIds = [...new Set(validMaterials.map(m => m.supplier_id))];
          
          if (supplierIds.length > 0) {
            const { data: supplierData, error: supplierError } = await supabase
              .from("profiles")
              .select("id, full_name, state, town, lga")
              .in("id", supplierIds);
            
            if (supplierError) {
              console.error("❌ Error fetching suppliers:", supplierError);
            } else {
              if (supplierData) {
                const supplierMap: Record<string, Supplier> = {};
                supplierData.forEach(s => { supplierMap[s.id] = s; });
                setSuppliers(supplierMap);
              }
            }
          }
        }
      }
      setIsLoading(false);
    }
    
    fetchMaterials();

    const shuffleInterval = setInterval(() => {
      setShuffleSeed(prev => prev + 1);
    }, 3 * 60 * 1000);

    return () => clearInterval(shuffleInterval);
  }, []);

  // ✅ Add to Cart with One-Supplier Rule
  const addToCart = (material: Material) => {
    if (cartSupplierId && cartSupplierId !== material.supplier_id) {
      const currentSupplier = suppliers[cartSupplierId];
      
      addToast({ 
        type: "error", 
        title: "Different Supplier!", 
        message: `Your cart has items from ${currentSupplier?.full_name || "another supplier"}. Each order must be from one supplier. Please checkout or clear cart first.` 
      });
      return;
    }

    setCart(prev => {
      const existing = prev.find(item => item.material.id === material.id);
      if (existing) {
        return prev.map(item => 
          item.material.id === material.id 
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { material, quantity: 1 }];
    });

    if (!cartSupplierId) {
      setCartSupplierId(material.supplier_id);
      setCartSupplierName(suppliers[material.supplier_id]?.full_name || "");
    }

    addToast({ 
      type: "success", 
      title: "Added to Cart! 🛒", 
      message: `${material.name} added. All items must be from the same supplier.` 
    });
  };

  const updateCartQuantity = (materialId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(materialId);
      return;
    }
    setCart(prev => prev.map(item => 
      item.material.id === materialId ? { ...item, quantity: newQuantity } : item
    ));
  };

  const removeFromCart = (materialId: string) => {
    setCart(prev => {
      const newCart = prev.filter(item => item.material.id !== materialId);
      if (newCart.length === 0) {
        setCartSupplierId(null);
        setCartSupplierName("");
      }
      return newCart;
    });
  };

  const clearCart = () => {
    setCart([]);
    setCartSupplierId(null);
    setCartSupplierName("");
    addToast({ type: "info", title: "Cart Cleared", message: "Your cart is now empty." });
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.material.price_per_ton * item.quantity), 0);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSupplier = cartSupplierId ? suppliers[cartSupplierId] : null;
  const displaySupplierName = cartSupplier?.full_name || cartSupplierName || "";

  const toggleWishlist = (id: string, name: string) => {
    if (wishlist.includes(id)) {
      setWishlist(wishlist.filter((item) => item !== id));
      addToast({ type: "info", title: "Removed from wishlist", message: `${name} removed.` });
    } else {
      setWishlist([...wishlist, id]);
      addToast({ type: "success", title: "Added to wishlist", message: `${name} saved for later!` });
    }
  };

  const shuffleArray = (array: Material[]) => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  const normalizeState = (stateName: string | undefined) => {
    if (!stateName) return "";
    const normalized = stateName.toLowerCase().trim();
    if (normalized.includes("fct") || normalized === "abuja") return "federal capital territory";
    if (normalized.includes("lagos")) return "lagos";
    if (normalized.includes("ebonyi")) return "ebonyi";
    if (normalized.includes("rivers")) return "rivers";
    if (normalized.includes("kano")) return "kano";
    return normalized.replace(/\b(state|area|territory)\b/gi, "").trim();
  };

  const filteredMaterials = useMemo(() => {
    let result = materials.filter((item) => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            item.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = filters.category === "all" || 
                              item.name.toLowerCase().includes(filters.category.toLowerCase());
      
      let matchesPrice = true;
      if (filters.priceRange === "0-15000") matchesPrice = item.price_per_ton < 15000;
      else if (filters.priceRange === "15000-30000") matchesPrice = item.price_per_ton >= 15000 && item.price_per_ton <= 30000;
      else if (filters.priceRange === "30000-45000") matchesPrice = item.price_per_ton > 30000 && item.price_per_ton <= 45000;
      else if (filters.priceRange === "45000+") matchesPrice = item.price_per_ton > 45000;

      const supplier = suppliers[item.supplier_id];
      let matchesState = true;
      if (filters.state !== "all") {
        if (!supplier) {
          matchesState = false;
        } else {
          const selectedState = normalizeState(filters.state);
          const supplierState = normalizeState(supplier.state);
          const supplierTown = normalizeState(supplier.town);
          const supplierLga = normalizeState(supplier.lga);
          matchesState = 
            supplierState === selectedState ||
            supplierTown === selectedState ||
            supplierLga === selectedState ||
            (selectedState === "federal capital territory" && supplierTown?.includes("abuja")) ||
            (getLocationString(item, supplier).toLowerCase().includes(selectedState));
        }
      }
      return matchesSearch && matchesCategory && matchesPrice && matchesState;
    });

    if (shuffleSeed > 0 && filters.sortBy === "newest") {
      result = shuffleArray(result);
    }
    if (filters.sortBy === "price-low") result.sort((a, b) => a.price_per_ton - b.price_per_ton);
    else if (filters.sortBy === "price-high") result.sort((a, b) => b.price_per_ton - a.price_per_ton);

    return result;
  }, [searchQuery, filters, materials, suppliers, shuffleSeed]);

  const nigerianStates = [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", 
    "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo", "Jigawa", 
    "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", 
    "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara", 
    "Federal Capital Territory"
  ];

  const formatNaira = (amount: number) => 
    new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);

  const getLocationString = (item: Material, supplier: Supplier | undefined) => {
    if (item.town && item.lga) return `${item.town}, ${item.lga}`;
    if (item.town) return item.town;
    if (item.lga) return item.lga;
    if (supplier) {
      if (supplier.town && supplier.lga) return `${supplier.town}, ${supplier.lga}`;
      if (supplier.town) return supplier.town;
      if (supplier.lga) return supplier.lga;
      if (supplier.state) return supplier.state;
    }
    return "Nigeria";
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      {/* ✅ Floating Cart Button — Positioned to avoid chat overlap */}
      {cartItemCount > 0 && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          onClick={() => setIsCartOpen(true)}
          className="fixed bottom-24 right-6 z-[60] flex items-center gap-2 px-5 py-3 bg-orange-500 text-white rounded-full shadow-lg shadow-orange-500/30 hover:bg-orange-600 transition-colors cursor-pointer"
        >
          <ShoppingCart className="w-5 h-5" />
          <span className="font-bold">{cartItemCount}</span>
          <span className="text-sm hidden sm:inline">items</span>
        </motion.button>
      )}

      <main className="pt-24 md:pt-32 px-6 max-w-7xl mx-auto pb-20">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            Premium Construction <span className="bg-gradient-to-r from-orange-500 to-red-500 bg-clip-text text-transparent">Materials</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
            Source the best granite, sand, cement, steel, and blocks for your next big project. 
            Direct from verified suppliers with escrow protection.
          </p>
          
          <div className="max-w-3xl mx-auto relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search for granite, sand, cement, steel, blocks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 transition-all text-lg"
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8"
        >
          {[
            { icon: Shield, label: "Secure Escrow", desc: "Funds protected until delivery", color: "text-green-500" },
            { icon: Award, label: "Verified Suppliers", desc: "All suppliers are vetted", color: "text-orange-500" },
            { icon: TrendingUp, label: "Best Prices", desc: "Competitive market rates", color: "text-blue-500" },
          ].map((badge, i) => (
            <div key={i} className="glass p-4 rounded-xl border border-border flex items-center gap-3">
              <div className={`p-2 rounded-lg bg-muted ${badge.color}`}>
                <badge.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-semibold text-sm">{badge.label}</p>
                <p className="text-xs text-muted-foreground">{badge.desc}</p>
              </div>
            </div>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="glass p-4 rounded-2xl border border-border mb-8"
        >
          <div className="grid md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Category</label>
              <select
                value={filters.category}
                onChange={(e) => setFilters({...filters, category: e.target.value})}
                className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-sm"
              >
                <option value="all">All Materials</option>
                <option value="sand">Sand</option>
                <option value="granite">Granite</option>
                <option value="stone">Stone</option>
                <option value="gravel">Gravel</option>
                <option value="cement">Cement</option>
                <option value="steel">Steel</option>
                <option value="block">Block</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Price Range</label>
              <select
                value={filters.priceRange}
                onChange={(e) => setFilters({...filters, priceRange: e.target.value})}
                className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-sm"
              >
                <option value="all">All Prices</option>
                <option value="0-15000">Under ₦15,000</option>
                <option value="15000-30000">₦15,000 - ₦30,000</option>
                <option value="30000-45000">₦30,000 - ₦45,000</option>
                <option value="45000+">Above ₦45,000</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Supplier State</label>
              <select
                value={filters.state}
                onChange={(e) => setFilters({...filters, state: e.target.value})}
                className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-sm"
              >
                <option value="all">All States</option>
                {nigerianStates.map(state => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-border">
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Sort by</label>
            <select
              value={filters.sortBy}
              onChange={(e) => setFilters({...filters, sortBy: e.target.value})}
              className="w-full px-4 py-2.5 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-sm"
            >
              <option value="newest">Rotate Every 3 Min</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
            </select>
          </div>
        </motion.div>

        <div className="flex items-center justify-between mb-6">
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            Showing <span className="font-semibold text-foreground">{filteredMaterials.length}</span> materials
            {filters.state !== "all" && <span> in <span className="text-orange-500">{filters.state}</span></span>}
            {filters.sortBy === "newest" && (
              <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">
                <RefreshCw className="w-3 h-3 animate-spin-slow" /> Auto-rotating
              </span>
            )}
          </p>
          {cartItemCount > 0 && (
            <button 
              onClick={() => setIsCartOpen(true)}
              className="flex items-center gap-2 text-sm text-orange-500 font-medium hover:text-orange-600 transition-colors cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              {cartItemCount} items in cart
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
          </div>
        ) : filteredMaterials.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMaterials.map((item, index) => {
              const supplier = suppliers[item.supplier_id];
              const isWishlisted = wishlist.includes(item.id);
              const isInCart = cart.some(c => c.material.id === item.id);
              const isFromDifferentSupplier = cartSupplierId && cartSupplierId !== item.supplier_id;

              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`group glass rounded-2xl overflow-hidden hover:shadow-xl transition-all duration-300 border flex flex-col relative ${
                    isFromDifferentSupplier ? "border-orange-500/30 opacity-75" : "border-border"
                  }`}
                >
                  <button
                    onClick={() => toggleWishlist(item.id, item.name)}
                    className="absolute top-4 right-4 z-10 p-2 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-muted transition-colors cursor-pointer"
                  >
                    <Heart className={`w-5 h-5 transition-colors ${isWishlisted ? "fill-orange-500 text-orange-500" : "text-muted-foreground"}`} />
                  </button>

                  <div className="relative h-48 w-full bg-gradient-to-br from-orange-500/10 to-red-500/10 overflow-hidden">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground p-4">
                        <Package className="w-16 h-16 mb-2 opacity-30" />
                        <div className="text-lg font-bold text-center">{item.name}</div>
                      </div>
                    )}
                    <div className="absolute top-4 left-4 px-3 py-1.5 bg-orange-500 text-white rounded-lg text-sm font-bold shadow-lg">
                      {formatNaira(item.price_per_ton)}
                    </div>
                  </div>

                  <div className="p-6 flex flex-col flex-1">
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="text-xl font-bold">{item.name}</h3>
                      <span className="text-sm text-muted-foreground">/{item.unit}</span>
                    </div>
                    
                    {item.description && (
                      <p className="text-sm text-muted-foreground mb-4 flex-1 line-clamp-2">{item.description}</p>
                    )}
                    
                    {/* ✅ Supplier Info with Name Prominently Displayed */}
                    <div className="mb-4 p-3 bg-muted/30 rounded-lg border border-border">
                      {supplier ? (
                        <div className="flex items-start gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                            {supplier.full_name?.charAt(0) || "S"}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate text-foreground">{supplier.full_name || "Supplier"}</p>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                              <MapPin className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{getLocationString(item, supplier)}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 text-xs text-yellow-500 flex-shrink-0">
                            <Star className="w-3 h-3 fill-yellow-500" />
                            <span className="font-medium">4.8</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          <span>{getLocationString(item, undefined)}</span>
                        </div>
                      )}
                    </div>

                    {/* ✅ One-Supplier Warning */}
                    {isFromDifferentSupplier && (
                      <div className="mb-3 p-2 bg-orange-500/10 border border-orange-500/30 rounded-lg flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                        <p className="text-xs text-orange-700 dark:text-orange-300">
                          From a different supplier. Checkout current cart first to add this.
                        </p>
                      </div>
                    )}

                    <div className="flex gap-2 mt-auto pt-4 border-t border-border">
                      <button 
                        onClick={() => setQuickViewItem(item)}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer text-sm"
                      >
                        <Eye className="w-4 h-4" /> Quick View
                      </button>
                      <button 
                        onClick={() => addToCart(item)}
                        disabled={!!isFromDifferentSupplier}
                        className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium transition-colors cursor-pointer text-sm ${
                          isInCart 
                            ? "bg-green-500 text-white hover:bg-green-600" 
                            : isFromDifferentSupplier
                            ? "bg-muted text-muted-foreground cursor-not-allowed opacity-50"
                            : "bg-orange-500 text-white hover:bg-orange-600"
                        }`}
                      >
                        {isInCart ? (
                          <><CheckCircle className="w-4 h-4" /> In Cart</>
                        ) : (
                          <><ShoppingCart className="w-4 h-4" /> Add to Cart</>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-20">
            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-muted flex items-center justify-center">
              {filters.state !== "all" ? <MapPin className="w-8 h-8 text-muted-foreground" /> : <Search className="w-8 h-8 text-muted-foreground" />}
            </div>
            <h3 className="text-xl font-bold mb-2">No materials found</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              {materials.length === 0
                ? "No suppliers have added materials yet. Check back soon!"
                : filters.state !== "all"
                ? `No suppliers found in ${filters.state}.`
                : "Try adjusting your search or filters."}
            </p>
            {materials.length === 0 ? (
              <Link href="/signup">
                <button className="px-6 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer">
                  Become a Supplier
                </button>
              </Link>
            ) : (
              <button 
                onClick={() => { setSearchQuery(""); setFilters({ category: "all", priceRange: "all", state: "all", sortBy: "newest" }); }}
                className="px-6 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </motion.div>
        )}
      </main>

      {/* ✅ Cart Drawer */}
      <AnimatePresence>
        {isCartOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => setIsCartOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[70]"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-background border-l border-border z-[70] shadow-2xl flex flex-col"
            >
              {/* Cart Header */}
              <div className="p-6 border-b border-border flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <ShoppingCart className="w-5 h-5 text-orange-500" /> Your Cart
                  </h2>
                  {displaySupplierName && (
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Supplier: <span className="font-semibold text-foreground">{displaySupplierName}</span>
                    </p>
                  )}
                </div>
                <button onClick={() => setIsCartOpen(false)} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Cart Items */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {cart.length === 0 ? (
                  <div className="text-center py-12">
                    <ShoppingCart className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-30" />
                    <p className="text-muted-foreground">Your cart is empty</p>
                    <p className="text-xs text-muted-foreground mt-1">Add materials from one supplier to get started</p>
                  </div>
                ) : (
                  cart.map((item) => (
                    <motion.div
                      key={item.material.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 bg-muted/30 rounded-xl border border-border flex gap-3"
                    >
                      <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {item.material.image_url ? (
                          <img src={item.material.image_url} alt={item.material.name} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-6 h-6 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{item.material.name}</p>
                        <p className="text-xs text-muted-foreground">{formatNaira(item.material.price_per_ton)} / {item.material.unit}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <button 
                            onClick={() => updateCartQuantity(item.material.id, item.quantity - 1)}
                            className="p-1 rounded bg-background border border-border hover:bg-muted transition-colors cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-sm font-bold w-6 text-center">{item.quantity}</span>
                          <button 
                            onClick={() => updateCartQuantity(item.material.id, item.quantity + 1)}
                            className="p-1 rounded bg-background border border-border hover:bg-muted transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button 
                            onClick={() => removeFromCart(item.material.id)}
                            className="ml-auto p-1 text-red-500 hover:bg-red-500/10 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-bold text-sm">{formatNaira(item.material.price_per_ton * item.quantity)}</p>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>

              {/* Cart Footer */}
              {cart.length > 0 && (
                <div className="p-6 border-t border-border space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Items</span>
                      <span>{cartItemCount}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Supplier</span>
                      <span className="font-medium text-right max-w-[60%]">{displaySupplierName || "—"}</span>
                    </div>
                    <div className="flex justify-between text-lg font-bold pt-2 border-t border-border">
                      <span>Total</span>
                      <span className="text-orange-500">{formatNaira(cartTotal)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={clearCart}
                      className="px-4 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer text-sm"
                    >
                      Clear
                    </button>
                    <Link 
                      href={`/order?supplier=${cartSupplierId}`}
                      onClick={() => setIsCartOpen(false)}
                      className="flex-1 flex items-center justify-center gap-2 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors cursor-pointer"
                    >
                      <ShoppingCart className="w-4 h-4" /> Checkout ({cartItemCount})
                    </Link>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Quick View Modal */}
      <AnimatePresence>
        {quickViewItem && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => setQuickViewItem(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[70]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-[70] flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto pointer-events-auto border border-border shadow-2xl">
                <div className="relative h-64 w-full bg-gradient-to-br from-orange-500/10 to-red-500/10">
                  {quickViewItem.image_url ? (
                    <img src={quickViewItem.image_url} alt={quickViewItem.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground p-4">
                      <Package className="w-20 h-20 mb-2 opacity-30" />
                      <div className="text-2xl font-bold text-center">{quickViewItem.name}</div>
                    </div>
                  )}
                  <button onClick={() => setQuickViewItem(null)} className="absolute top-4 right-4 p-2 bg-background/80 backdrop-blur-sm rounded-full hover:bg-muted transition-colors cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-6 md:p-8">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="text-2xl font-bold mb-1">{quickViewItem.name}</h2>
                      {suppliers[quickViewItem.supplier_id] && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
                          <Building2 className="w-4 h-4 flex-shrink-0" />
                          <span className="font-semibold text-foreground">{suppliers[quickViewItem.supplier_id].full_name}</span>
                          <span>•</span>
                          <MapPin className="w-4 h-4 flex-shrink-0" />
                          <span className="font-medium text-foreground">
                            {getLocationString(quickViewItem, suppliers[quickViewItem.supplier_id])}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-bold text-orange-500">{formatNaira(quickViewItem.price_per_ton)}</div>
                      <div className="text-sm text-muted-foreground">per {quickViewItem.unit}</div>
                    </div>
                  </div>
                  
                  {quickViewItem.description && (
                    <p className="text-muted-foreground mb-6 leading-relaxed">{quickViewItem.description}</p>
                  )}

                  <div className="mb-6 p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
                    <div className="flex items-start gap-2">
                      <Shield className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-green-700 dark:text-green-300 mb-1">Secure Escrow Protection</p>
                        <p className="text-xs text-muted-foreground">Your payment is held securely until you confirm delivery.</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-4 border-t border-border">
                    <button 
                      onClick={() => { toggleWishlist(quickViewItem.id, quickViewItem.name); setQuickViewItem(null); }}
                      className="flex-1 flex items-center justify-center gap-2 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer"
                    >
                      <Heart className={`w-4 h-4 ${wishlist.includes(quickViewItem.id) ? "fill-orange-500 text-orange-500" : ""}`} /> 
                      {wishlist.includes(quickViewItem.id) ? "Saved" : "Save"}
                    </button>
                    <button 
                      onClick={() => { addToCart(quickViewItem); setQuickViewItem(null); }}
                      className="flex-[2] flex items-center justify-center gap-2 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors cursor-pointer"
                    >
                      <ShoppingCart className="w-4 h-4" /> Add to Cart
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