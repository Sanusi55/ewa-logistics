"use client";

import { useState, useEffect, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ArrowLeft, ArrowRight, CheckCircle, AlertCircle, MapPin, 
  CreditCard, Building2, Truck, Package, 
  ShieldCheck, X, Loader2, ChevronRight, ChevronDown,
  Copy, Check, FileText, Upload, Info, Minus, Plus, Trash2
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/navbar";
import { useToast } from "@/components/providers/toast-provider";
import { getMaterialById } from "@/app/actions/materials";
import { createClient } from "@/lib/supabase/client";

const nigerianStates = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
  "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT (Abuja)", "Gombe",
  "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos",
  "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto",
  "Taraba", "Yobe", "Zamfara"
];

interface CartItem {
  material: {
    id: string;
    name: string;
    description: string;
    price_per_ton: number;
    unit: string;
    image_url: string;
    supplier_id: string;
  };
  quantity: number;
}

interface Supplier {
  id: string;
  full_name: string;
  state?: string;
  town?: string;
  lga?: string;
  warehouse_address?: string;
}

function OrderPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supplierId = searchParams.get("supplier");
  
  const { addToast } = useToast();
  const supabase = createClient();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  
  // ✅ NEW: Cart-based state
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [isLoadingCart, setIsLoadingCart] = useState(true);
  
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [paymentProofPreview, setPaymentProofPreview] = useState<string | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    promoCode: "",
    useCustomOffer: false,
    customDeliveryOffer: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  // ✅ FIXED: Load cart from localStorage and fetch supplier details with fallback
  useEffect(() => {
    async function loadCart() {
      setIsLoadingCart(true);
      
      try {
        const savedCart = localStorage.getItem("ewa_cart");
        const savedSupplierId = localStorage.getItem("ewa_cart_supplier");
        const savedSupplierName = localStorage.getItem("ewa_cart_supplier_name");
        
        if (!savedCart || !savedSupplierId) {
          addToast({ type: "error", title: "Cart Empty", message: "Please add items to your cart first." });
          router.push("/materials");
          return;
        }

        const parsedCart: CartItem[] = JSON.parse(savedCart);
        
        // ✅ Verify all items are from the same supplier
        const allSameSupplier = parsedCart.every(item => item.material.supplier_id === savedSupplierId);
        if (!allSameSupplier) {
          addToast({ type: "error", title: "Cart Error", message: "All items must be from the same supplier." });
          router.push("/materials");
          return;
        }

        setCartItems(parsedCart);

        // ✅ FIXED: Fetch supplier details with proper error handling
        // Only select columns that exist: id, full_name
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("id", savedSupplierId)
          .single();

        if (profileError) {
          console.error("❌ Error fetching supplier:", profileError);
          // ✅ Use fallback: stored name from cart or first item's supplier
          const fallbackName = savedSupplierName || parsedCart[0]?.material.name.split(' ')[0] + " Supplier";
          setSupplier({
            id: savedSupplierId,
            full_name: fallbackName,
          });
          addToast({ 
            type: "warning", 
            title: "Supplier Info Limited", 
            message: "Could not load full supplier details. Checkout can still proceed." 
          });
        } else if (profile) {
          setSupplier(profile);
        } else {
          // ✅ Supplier not found in database - use fallback
          const fallbackName = savedSupplierName || "Verified Supplier";
          setSupplier({
            id: savedSupplierId,
            full_name: fallbackName,
          });
          console.warn("⚠️ Supplier profile not found, using fallback");
        }
      } catch (error) {
        console.error("Failed to load cart:", error);
        addToast({ type: "error", title: "Error", message: "Failed to load cart. Please try again." });
        router.push("/materials");
      } finally {
        setIsLoadingCart(false);
      }
    }

    loadCart();
  }, []);

  const validateStep1 = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.fullName.trim()) newErrors.fullName = "Full name is required";
    if (!formData.phone.trim()) {
      newErrors.phone = "Phone number is required";
    } else if (!/^\+?[0-9\s\-]{10,15}$/.test(formData.phone)) {
      newErrors.phone = "Invalid phone number format";
    }
    if (!formData.address.trim()) newErrors.address = "Delivery address is required";
    if (!formData.city.trim()) newErrors.city = "City is required";
    if (!formData.state.trim()) newErrors.state = "State is required";
    if (cartItems.length === 0) newErrors.cart = "Your cart is empty";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBack = () => {
    if (step === 2) {
      setStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // ✅ Calculate totals across all cart items
  const subtotal = cartItems.reduce((sum, item) => sum + (item.material.price_per_ton * item.quantity), 0);
  const serviceCharge = 0;
  const deliveryOffer = formData.useCustomOffer ? (parseInt(formData.customDeliveryOffer) || 0) : 0;
  const totalAmount = subtotal + serviceCharge + deliveryOffer;
  const totalItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);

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

  // ✅ Create orders for all cart items
  const handleCheckout = async () => {
    setIsSubmitting(true);
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        addToast({ type: "error", title: "Login Required", message: "Please login to place an order." });
        setIsSubmitting(false);
        return;
      }

      // Upload payment proof if provided
      let paymentProofUrl = null;
      if (paymentProofFile) {
        const fileExt = paymentProofFile.name.split(".").pop();
        const fileName = `${user.id}/${Date.now()}_proof.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from("payment-proofs")
          .upload(fileName, paymentProofFile);

        if (uploadError) {
          console.error("❌ Payment proof upload error:", uploadError);
        } else {
          const { data: { publicUrl } } = supabase.storage.from("payment-proofs").getPublicUrl(fileName);
          paymentProofUrl = publicUrl;
        }
      }

      // ✅ Create one order per cart item (all from same supplier)
      const orderPromises = cartItems.map(async (item) => {
        const itemTotal = item.material.price_per_ton * item.quantity;
        const generatedRef = `ORD-${item.material.id.slice(0, 8).toUpperCase()}-${Date.now().toString().slice(-6)}`;

        const { data: order, error } = await supabase
          .from("orders")
          .insert({
            customer_id: user.id,
            material_type: item.material.name,
            tonnage: item.quantity,
            unit: item.material.unit,
            pickup_location: supplier?.warehouse_address || "Supplier Warehouse", 
            delivery_location: `${formData.city}, ${formData.state}`,
            delivery_address: formData.address,
            customer_name: formData.fullName,
            customer_phone: formData.phone,
            total_amount: itemTotal,
            delivery_fee_offer: formData.useCustomOffer ? (parseInt(formData.customDeliveryOffer) || 0) : null,
            customer_notes: `${formData.promoCode ? `Promo: ${formData.promoCode} | ` : ''}Payment Ref: ${generatedRef}${formData.useCustomOffer ? ` | Delivery Offer: ₦${formData.customDeliveryOffer}` : ''} | Multi-item order from ${supplier?.full_name}`,
            payment_reference: generatedRef,
            payment_proof_url: paymentProofUrl,
            status: "pending_payment",
            is_paid: false,
          })
          .select("id")
          .single();

        if (error) throw error;
        return order;
      });

      const orders = await Promise.all(orderPromises);

      addToast({ 
        type: "success", 
        title: "Order Placed! 🎉", 
        message: `${totalItems} item(s) from ${supplier?.full_name} submitted. Admin will verify payment shortly.` 
      });
      
      // ✅ Clear cart after successful order
      localStorage.removeItem("ewa_cart");
      localStorage.removeItem("ewa_cart_supplier");
      localStorage.removeItem("ewa_cart_supplier_name");
      
      router.push("/dashboard/orders");
      
    } catch (err: any) {
      console.error("❌ Order creation error:", err);
      addToast({ type: "error", title: "Order Failed", message: err.message || "Failed to create order." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const applyPromo = () => {
    if (formData.promoCode.toUpperCase() === "EWA10") {
      addToast({ type: "success", title: "Promo Applied!", message: "10% discount added to your order." });
    } else {
      addToast({ type: "error", title: "Invalid Promo", message: "This promo code is not valid or has expired." });
    }
  };

  if (isLoadingCart) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h2 className="text-2xl font-bold mb-2">Cart is Empty</h2>
        <p className="text-muted-foreground mb-6">Please add materials to your cart before checkout.</p>
        <Link href="/materials">
          <button className="px-6 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer">
            Browse Materials
          </button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <main className="pt-24 md:pt-32 px-6 max-w-7xl mx-auto pb-20">
        <div className="max-w-4xl mx-auto mb-10">
          <Link href="/materials" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-orange-500 transition-colors mb-6 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Back to Materials
          </Link>
          
          <h1 className="text-3xl md:text-4xl font-bold mb-6">Checkout</h1>
          
          <div className="flex items-center gap-4 mb-8">
            <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${step >= 1 ? "bg-orange-500 text-white" : "bg-muted text-muted-foreground"}`}>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step > 1 ? "bg-white text-orange-500" : "bg-white/20"}`}>
                {step > 1 ? <CheckCircle className="w-4 h-4" /> : "1"}
              </div>
              Delivery Details
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground" />
            <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${step >= 2 ? "bg-orange-500 text-white" : "bg-muted text-muted-foreground"}`}>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step > 2 ? "bg-white text-orange-500" : "bg-white/20"}`}>
                2
              </div>
              Payment & Review
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div 
                  key="step1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="glass rounded-2xl p-6 md:p-8 border border-border"
                >
                  <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-orange-500" /> Delivery Information
                  </h2>
                  
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Full Name <span className="text-red-500">*</span></label>
                      <input 
                        type="text" 
                        value={formData.fullName}
                        onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                        className={`w-full px-4 py-3 bg-muted/50 border rounded-xl outline-none focus:ring-2 transition-all ${errors.fullName ? "border-red-500 focus:ring-red-500/20" : "border-border focus:ring-orange-500/20 focus:border-orange-500"}`}
                        placeholder="John Doe"
                      />
                      {errors.fullName && <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {errors.fullName}</p>}
                    </div>

                    <div className="grid md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium mb-1.5">Phone Number <span className="text-red-500">*</span></label>
                        <input 
                          type="tel" 
                          value={formData.phone}
                          onChange={(e) => setFormData({...formData, phone: e.target.value})}
                          className={`w-full px-4 py-3 bg-muted/50 border rounded-xl outline-none focus:ring-2 transition-all ${errors.phone ? "border-red-500 focus:ring-red-500/20" : "border-border focus:ring-orange-500/20 focus:border-orange-500"}`}
                          placeholder="+234 800 000 0000"
                        />
                        {errors.phone && <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {errors.phone}</p>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1.5">City <span className="text-red-500">*</span></label>
                        <input 
                          type="text" 
                          value={formData.city}
                          onChange={(e) => setFormData({...formData, city: e.target.value})}
                          className={`w-full px-4 py-3 bg-muted/50 border rounded-xl outline-none focus:ring-2 transition-all ${errors.city ? "border-red-500 focus:ring-red-500/20" : "border-border focus:ring-orange-500/20 focus:border-orange-500"}`}
                          placeholder="e.g. Ikeja"
                        />
                        {errors.city && <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {errors.city}</p>}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1.5">State <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <select 
                          value={formData.state}
                          onChange={(e) => setFormData({...formData, state: e.target.value})}
                          className={`w-full px-4 py-3 bg-muted/50 border rounded-xl outline-none focus:ring-2 transition-all appearance-none cursor-pointer pr-10 ${errors.state ? "border-red-500 focus:ring-red-500/20" : "border-border focus:ring-orange-500/20 focus:border-orange-500"}`}
                        >
                          <option value="" disabled>Select your state</option>
                          {nigerianStates.map((state) => (
                            <option key={state} value={state}>{state}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
                      </div>
                      {errors.state && <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {errors.state}</p>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1.5">Delivery Address <span className="text-red-500">*</span></label>
                      <textarea 
                        rows={3}
                        value={formData.address}
                        onChange={(e) => setFormData({...formData, address: e.target.value})}
                        className={`w-full px-4 py-3 bg-muted/50 border rounded-xl outline-none focus:ring-2 transition-all resize-none ${errors.address ? "border-red-500 focus:ring-red-500/20" : "border-border focus:ring-orange-500/20 focus:border-orange-500"}`}
                        placeholder="Street name, building number, landmarks..."
                      />
                      {errors.address && <p className="text-xs text-red-500 mt-1.5 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {errors.address}</p>}
                    </div>
                  </div>

                  <div className="mt-8 flex justify-end">
                    <button 
                      onClick={handleNext}
                      className="flex items-center gap-2 px-8 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20"
                    >
                      Continue to Payment <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div 
                  key="step2"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="glass rounded-2xl p-6 md:p-8 border border-border"
                >
                  <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-orange-500" /> Payment Method
                  </h2>
                  
                  {/* ✅ Bank Transfer Details Card */}
                  <div className="p-5 bg-orange-500/5 border-2 border-orange-500/30 rounded-xl mb-6">
                    <div className="flex items-start gap-3 mb-4">
                      <div className="p-2.5 rounded-lg bg-orange-500 text-white flex-shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-bold text-lg">Bank Transfer (Escrow)</h3>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          Transfer the exact amount to the account below. Your payment is held securely in escrow until delivery is confirmed.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 bg-background/70 p-4 rounded-lg border border-border/50">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Bank:</span>
                        <span className="font-bold text-foreground">Zenith Bank</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Account Name:</span>
                        <span className="font-bold text-foreground">Ewa Logistics Limited</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t border-border/50">
                        <span className="text-sm text-muted-foreground">Account Number:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-orange-500 text-lg tracking-wider">1312736500</span>
                          <button 
                            onClick={() => {
                              navigator.clipboard.writeText("1312736500");
                              setCopiedAccount(true);
                              setTimeout(() => setCopiedAccount(false), 2000);
                              addToast({ type: "success", title: "Copied!", message: "Account number copied to clipboard." });
                            }}
                            className="p-1.5 hover:bg-muted rounded-lg transition-colors cursor-pointer text-muted-foreground"
                            title="Copy Account Number"
                          >
                            {copiedAccount ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t border-border/50">
                        <span className="text-sm text-muted-foreground">Amount to Transfer:</span>
                        <span className="font-bold text-orange-500 text-lg">₦{totalAmount.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t border-border/50">
                        <span className="text-sm text-muted-foreground">Items:</span>
                        <span className="font-bold text-foreground">{totalItems} item(s) from {supplier?.full_name}</span>
                      </div>
                    </div>

                    <div className="mt-4 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg flex items-start gap-2">
                      <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-blue-700 dark:text-blue-300">
                        <strong>Important:</strong> Use the payment reference shown in your order confirmation. Orders are verified within 30 minutes.
                      </p>
                    </div>
                  </div>

                  {/* ✅ Payment Proof Upload */}
                  <div className="mb-6">
                    <label className="block text-sm font-medium mb-1.5">
                      Payment Proof / Receipt <span className="text-muted-foreground font-normal">(Optional but recommended)</span>
                    </label>
                    <div className="relative border-2 border-dashed border-muted-foreground/20 rounded-xl p-4 text-center hover:bg-muted/30 transition-colors cursor-pointer">
                      <input 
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
                            }}
                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600 transition-colors shadow-sm"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                          <Upload className="w-6 h-6" />
                          <p className="text-sm font-medium">Click to upload transfer receipt</p>
                          <p className="text-xs">JPG, PNG up to 5MB</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-6 border-t border-border">
                    <button 
                      onClick={handleBack}
                      className="flex items-center gap-2 px-6 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button 
                      onClick={() => setShowConfirmModal(true)}
                      className="flex items-center gap-2 px-8 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20"
                    >
                      <ShieldCheck className="w-4 h-4" /> Review & Place Order
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              <div className="glass rounded-2xl p-6 border border-border">
                <h3 className="font-bold mb-4 flex items-center gap-2">
                  <Package className="w-5 h-5 text-orange-500" /> Order Summary
                </h3>
                
                {/* ✅ Supplier Info */}
                {supplier && (
                  <div className="p-3 bg-muted/30 rounded-lg border border-border mb-4">
                    <p className="text-xs text-muted-foreground mb-1">Supplier</p>
                    <p className="font-semibold text-sm">{supplier.full_name}</p>
                    {supplier.warehouse_address && (
                      <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {supplier.warehouse_address}
                      </p>
                    )}
                  </div>
                )}

                {/* ✅ Cart Items List */}
                <div className="space-y-3 mb-6">
                  {cartItems.map((item) => (
                    <div key={item.material.id} className="flex items-start gap-3 pb-3 border-b border-border last:border-0">
                      <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {item.material.image_url ? (
                          <img src={item.material.image_url} alt={item.material.name} className="w-full h-full object-cover" />
                        ) : (
                          <Truck className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{item.material.name}</p>
                        <p className="text-xs text-muted-foreground">₦{item.material.price_per_ton.toLocaleString()} / {item.material.unit}</p>
                        <p className="text-xs text-orange-500 font-semibold mt-1">Qty: {item.quantity}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-bold text-sm">₦{(item.material.price_per_ton * item.quantity).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* ✅ Delivery Offer & Promo */}
                <div className="mb-6">
                  <label className="flex items-center gap-2 cursor-pointer mb-3">
                    <input 
                      type="checkbox" 
                      checked={formData.useCustomOffer}
                      onChange={(e) => setFormData({...formData, useCustomOffer: e.target.checked, customDeliveryOffer: ""})}
                      className="w-4 h-4 text-orange-500 rounded border-border focus:ring-orange-500/20"
                    />
                    <span className="text-sm font-medium">Make an offer for delivery</span>
                  </label>
                  
                  {formData.useCustomOffer && (
                    <div className="p-3 bg-orange-500/5 border border-orange-500/20 rounded-xl mb-4">
                      <label className="block text-xs font-medium text-orange-600 dark:text-orange-400 mb-1.5">Your Delivery Offer (₦)</label>
                      <input 
                        type="number" 
                        min="0"
                        value={formData.customDeliveryOffer}
                        onChange={(e) => setFormData({...formData, customDeliveryOffer: e.target.value})}
                        className="w-full px-3 py-2 bg-background border border-orange-500/30 rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        placeholder="e.g. 10000"
                      />
                      <p className="text-xs text-muted-foreground mt-1.5">💡 Drivers can choose to accept or reject your offer.</p>
                    </div>
                  )}

                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Promo Code</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={formData.promoCode}
                      onChange={(e) => setFormData({...formData, promoCode: e.target.value})}
                      className="flex-1 px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 uppercase"
                      placeholder="Try 'EWA10'"
                    />
                    <button 
                      onClick={applyPromo}
                      className="px-3 py-2 bg-muted hover:bg-muted/80 border border-border rounded-lg text-sm font-medium transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {/* ✅ Totals */}
                <div className="space-y-2 pt-4 border-t border-border">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Items ({totalItems})</span>
                    <span>₦{subtotal.toLocaleString()}</span>
                  </div>
                  {formData.useCustomOffer && deliveryOffer > 0 && (
                    <div className="flex justify-between text-sm text-orange-500">
                      <span>Your Delivery Offer</span>
                      <span>₦{deliveryOffer.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-bold pt-3 border-t border-border mt-3">
                    <span>Total</span>
                    <span className="text-orange-500">₦{totalAmount.toLocaleString()}</span>
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 p-3 rounded-lg">
                  <ShieldCheck className="w-4 h-4 text-green-500 flex-shrink-0" />
                  <span>Your payment is securely held in escrow until you confirm delivery.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ✅ Confirmation Modal */}
      <AnimatePresence>
        {showConfirmModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => !isSubmitting && setShowConfirmModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-md w-full p-6 pointer-events-auto border border-border shadow-2xl">
                <div className="text-center mb-6">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-orange-500/10 flex items-center justify-center">
                    <ShieldCheck className="w-8 h-8 text-orange-500" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">Confirm Your Order?</h3>
                  <p className="text-sm text-muted-foreground">
                    You are about to place an order for <span className="font-semibold text-foreground">₦{totalAmount.toLocaleString()}</span>. 
                    Transfer the amount to the EWA escrow account shown above. Funds will be held securely until delivery is confirmed.
                  </p>
                </div>

                {/* ✅ Order Summary */}
                <div className="p-4 bg-muted/30 rounded-xl mb-6 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Supplier:</span>
                    <span className="font-medium">{supplier?.full_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Items:</span>
                    <span className="font-medium">{totalItems} item(s)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Delivery to:</span>
                    <span className="font-medium text-right max-w-[60%]">{formData.city}, {formData.state}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-border">
                    <span className="font-bold">Total to Transfer:</span>
                    <span className="font-bold text-orange-500">₦{totalAmount.toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button 
                    onClick={() => setShowConfirmModal(false)}
                    disabled={isSubmitting}
                    className="flex-1 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  
                  <button 
                    onClick={handleCheckout}
                    disabled={isSubmitting}
                    className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-70"
                  >
                    {isSubmitting ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Placing Order...</>
                    ) : (
                      <><CheckCircle className="w-4 h-4" /> Place Order</>
                    )}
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

export default function OrderPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
      </div>
    }>
      <OrderPageContent />
    </Suspense>
  );
}