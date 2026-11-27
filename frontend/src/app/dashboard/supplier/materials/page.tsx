"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Package, Plus, Edit2, Trash2, Search, Eye, EyeOff,
  DollarSign, CheckCircle, Loader2, X, ArrowLeft, Upload, 
  Image as ImageIcon, Clock, MapPin
} from "lucide-react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard-layout";
import { useToast } from "@/components/providers/toast-provider";
import { createClient } from "@/lib/supabase/client";

interface Material {
  id: string;
  name: string;
  description: string;
  price_per_ton: number;
  unit: string;
  image_url: string;
  is_active: boolean;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  town?: string;
  lga?: string;
}

export default function SupplierMaterialsPage() {
  const { addToast } = useToast();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  const [filterStatus, setFilterStatus] = useState<"all" | "approved" | "pending" | "rejected">("all");
  
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const supabase = createClient();

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price_per_ton: "",
    unit: "tons",
    image_url: "",
    town: "",
    lga: "",
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");

  useEffect(() => {
    fetchMaterials();
  }, []);

  async function fetchMaterials() {
    setIsLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setIsLoading(false);
      return;
    }

    const { data } = await supabase
      .from("materials")
      .select("*")
      .eq("supplier_id", user.id)
      .order("created_at", { ascending: false });

    if (data) {
      const formattedData = data.map((m: any) => ({
        ...m,
        status: m.status || "pending"
      }));
      setMaterials(formattedData);
    }

    setIsLoading(false);
  }

  const handleOpenAddModal = () => {
    setFormData({
      name: "",
      description: "",
      price_per_ton: "",
      unit: "tons",
      image_url: "",
      town: "",
      lga: "",
    });
    setSelectedFile(null);
    setImagePreview("");
    setShowAddModal(true);
  };

  const handleOpenEditModal = (material: Material) => {
    setSelectedMaterial(material);
    setFormData({
      name: material.name,
      description: material.description || "",
      price_per_ton: material.price_per_ton.toString(),
      unit: material.unit,
      image_url: material.image_url || "",
      town: material.town || "",
      lga: material.lga || "",
    });
    setSelectedFile(null);
    setImagePreview(material.image_url || "");
    setShowEditModal(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        addToast({ type: "error", title: "Invalid File", message: "Please select an image file." });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        addToast({ type: "error", title: "File Too Large", message: "Image must be less than 5MB." });
        return;
      }

      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // ✅ NEW: Compress image before upload to prevent mobile network timeouts
  const compressImage = async (file: File, maxWidth = 1920, quality = 0.7): Promise<File> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          canvas.toBlob((blob) => {
            if (blob) {
              resolve(new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
                type: 'image/jpeg',
                lastModified: Date.now(),
              }));
            } else {
              resolve(file);
            }
          }, 'image/jpeg', quality);
        };
        img.onerror = () => resolve(file);
      };
      reader.onerror = () => resolve(file);
    });
  };

  // ✅ UPDATED: Added compression and retry logic for mobile networks
  const uploadImageToSupabase = async (file: File, materialId?: string): Promise<string | null> => {
    if (!file) return null;

    setIsUploading(true);
    setUploadProgress(10);
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        addToast({ type: "error", title: "Error", message: "User not authenticated." });
        return null;
      }

      // 1. Compress the image (reduces 5MB to ~300KB, preventing mobile timeouts)
      setUploadProgress(30);
      const compressedFile = await compressImage(file, 1920, 0.7);
      setUploadProgress(50);

      // 2. Retry logic for flaky mobile connections
      const maxRetries = 3;
      let lastError;
      
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          setUploadProgress(50 + (attempt * 15));
          const fileExt = compressedFile.name.split('.').pop() || 'jpg';
          const fileName = `${user.id}/${materialId || Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
          const filePath = `materials/${fileName}`;

          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('material-images')
            .upload(filePath, compressedFile, { 
              cacheControl: '3600',
              upsert: false 
            });

          if (uploadError) throw uploadError;

          setUploadProgress(100);
          const { data: { publicUrl } } = supabase.storage
            .from('material-images')
            .getPublicUrl(filePath);

          return publicUrl;
          
        } catch (error: any) {
          lastError = error;
          console.warn(`Upload attempt ${attempt} failed:`, error.message);
          
          // Wait before retry (exponential backoff)
          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
          }
        }
      }
      
      throw lastError;
      
    } catch (error: any) {
      console.error('Upload failed:', error);
      addToast({ 
        type: "error", 
        title: "Upload Failed", 
        message: "Network error during upload. Please check your connection and try again." 
      });
      return null;
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadProgress(0), 1000);
    }
  };

  const handleAddMaterial = async () => {
    if (!formData.name || !formData.price_per_ton) {
      addToast({ type: "error", title: "Error", message: "Please fill in all required fields." });
      return;
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    let imageUrl = formData.image_url;

    if (selectedFile) {
      const uploadedUrl = await uploadImageToSupabase(selectedFile);
      if (uploadedUrl) imageUrl = uploadedUrl;
      else return; // Stop if upload failed
    }

    const { error } = await supabase
      .from("materials")
      .insert({
        supplier_id: user.id,
        name: formData.name,
        description: formData.description,
        price_per_ton: parseFloat(formData.price_per_ton),
        unit: formData.unit,
        image_url: imageUrl,
        is_active: true,
        status: "pending",
        town: formData.town,
        lga: formData.lga,
      });

    if (!error) {
      addToast({ type: "success", title: "Material Submitted! 🎉", message: "Your material is pending admin approval." });
      setShowAddModal(false);
      setSelectedFile(null);
      setImagePreview("");
      fetchMaterials();
    } else {
      addToast({ type: "error", title: "Error", message: "Failed to add material." });
    }
  };

  const handleEditMaterial = async () => {
    if (!selectedMaterial || !formData.name || !formData.price_per_ton) {
      addToast({ type: "error", title: "Error", message: "Please fill in all required fields." });
      return;
    }

    let imageUrl = formData.image_url;

    if (selectedFile) {
      const uploadedUrl = await uploadImageToSupabase(selectedFile, selectedMaterial.id);
      if (uploadedUrl) imageUrl = uploadedUrl;
      else return; // Stop if upload failed
    }

    const { error } = await supabase
      .from("materials")
      .update({
        name: formData.name,
        description: formData.description,
        price_per_ton: parseFloat(formData.price_per_ton),
        unit: formData.unit,
        image_url: imageUrl,
        status: "pending", 
        town: formData.town,
        lga: formData.lga,
      })
      .eq("id", selectedMaterial.id);

    if (!error) {
      addToast({ type: "success", title: "Material Updated! ✅", message: "Changes submitted for admin review." });
      setShowEditModal(false);
      setSelectedFile(null);
      setImagePreview("");
      fetchMaterials();
    } else {
      addToast({ type: "error", title: "Error", message: "Failed to update material." });
    }
  };

  const handleToggleActive = async (material: Material) => {
    const { error } = await supabase
      .from("materials")
      .update({ is_active: !material.is_active })
      .eq("id", material.id);

    if (!error) {
      addToast({ 
        type: "success", 
        title: material.is_active ? "Material Hidden" : "Material Visible", 
        message: `Material is now ${material.is_active ? "hidden" : "visible"} in your dashboard.` 
      });
      fetchMaterials();
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!confirm("Are you sure you want to delete this material? This action cannot be undone.")) {
      return;
    }

    const { error } = await supabase
      .from("materials")
      .delete()
      .eq("id", materialId);

    if (!error) {
      addToast({ type: "success", title: "Material Deleted", message: "Material has been removed." });
      fetchMaterials();
    } else {
      addToast({ type: "error", title: "Error", message: "Failed to delete material." });
    }
  };

  const filteredMaterials = materials.filter(m => {
    const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          m.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filterStatus === "all" || m.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  const formatNaira = (amount: number) => {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);
  };

  return (
    <DashboardLayout>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/dashboard/supplier">
              <button className="p-2 rounded-lg hover:bg-muted transition-colors cursor-pointer">
                <ArrowLeft className="w-5 h-5" />
              </button>
            </Link>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">My Materials</h1>
              <p className="text-muted-foreground mt-1">Manage your inventory. New items require admin approval.</p>
            </div>
          </div>
          <button
            onClick={handleOpenAddModal}
            className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20"
          >
            <Plus className="w-4 h-4" /> Add Material
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Materials", value: materials.length, icon: Package, color: "text-orange-500", bg: "bg-orange-500/10" },
            { label: "Approved", value: materials.filter(m => m.status === "approved").length, icon: CheckCircle, color: "text-green-500", bg: "bg-green-500/10" },
            { label: "Pending Review", value: materials.filter(m => m.status === "pending").length, icon: Clock, color: "text-yellow-500", bg: "bg-yellow-500/10" },
            { label: "Rejected", value: materials.filter(m => m.status === "rejected").length, icon: X, color: "text-red-500", bg: "bg-red-500/10" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="glass p-5 rounded-xl border border-border flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{stat.label}</span>
                <div className={`p-2 rounded-lg ${stat.bg}`}>
                  <stat.icon className={`w-4 h-4 ${stat.color}`} />
                </div>
              </div>
              <span className="text-xl md:text-2xl font-bold">{stat.value}</span>
            </motion.div>
          ))}
        </div>

        <div className="glass p-4 rounded-xl border border-border flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search materials..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-muted/50 border border-border rounded-lg outline-none focus:ring-2 ring-orange-500/20 focus:border-orange-500 text-sm"
            />
          </div>
          <div className="flex gap-2">
            {["all", "approved", "pending", "rejected"].map((filter) => (
              <button
                key={filter}
                onClick={() => setFilterStatus(filter as any)}
                className={`px-4 py-2 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer ${
                  filterStatus === filter
                    ? "bg-orange-500 text-white"
                    : "bg-muted hover:bg-muted/80"
                }`}
              >
                {filter === "all" ? "All" : filter}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
          </div>
        ) : filteredMaterials.length > 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMaterials.map((material, index) => (
              <motion.div
                key={material.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="glass rounded-2xl border border-border overflow-hidden group hover:border-orange-500/30 transition-all"
              >
                <div className="relative h-48 bg-gradient-to-br from-orange-500/10 to-red-500/10 overflow-hidden">
                  {material.image_url ? (
                    <img
                      src={material.image_url}
                      alt={material.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package className="w-16 h-16 text-muted-foreground/30" />
                    </div>
                  )}
                  
                  <div className="absolute top-3 right-3">
                    {material.status === "approved" && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-green-500 text-white flex items-center gap-1 shadow-sm">
                        <CheckCircle className="w-3 h-3" /> Approved
                      </span>
                    )}
                    {material.status === "pending" && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-yellow-500 text-white flex items-center gap-1 shadow-sm">
                        <Clock className="w-3 h-3" /> Pending
                      </span>
                    )}
                    {material.status === "rejected" && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-500 text-white flex items-center gap-1 shadow-sm">
                        <X className="w-3 h-3" /> Rejected
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-5">
                  <h3 className="font-bold text-lg mb-2">{material.name}</h3>
                  {material.description && (
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{material.description}</p>
                  )}
                  
                  {/* ✅ NEW: Location Display */}
                  {(material.town || material.lga) && (
                    <div className="mb-4 p-3 bg-muted/30 rounded-lg border border-border flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">Pickup Location</p>
                        <p className="text-sm font-semibold text-foreground">
                          {material.town}{material.town && material.lga ? ", " : ""}{material.lga}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-xs text-muted-foreground">Price per {material.unit}</p>
                      <p className="text-2xl font-bold text-orange-500">{formatNaira(material.price_per_ton)}</p>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-4 border-t border-border">
                    <button
                      onClick={() => handleToggleActive(material)}
                      className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        material.is_active
                          ? "bg-gray-500/10 text-gray-600 hover:bg-gray-500/20"
                          : "bg-green-500/10 text-green-600 hover:bg-green-500/20"
                      }`}
                    >
                      {material.is_active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      {material.is_active ? "Hide" : "Show"}
                    </button>
                    <button
                      onClick={() => handleOpenEditModal(material)}
                      className="flex-1 flex items-center justify-center gap-2 py-2 bg-orange-500/10 text-orange-600 rounded-lg text-sm font-medium hover:bg-orange-500/20 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" /> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteMaterial(material.id)}
                      className="flex items-center justify-center gap-2 px-3 py-2 bg-red-500/10 text-red-600 rounded-lg text-sm font-medium hover:bg-red-500/20 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="glass rounded-2xl p-12 border border-border border-dashed text-center"
          >
            <Package className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-xl font-bold mb-2">No materials found</h3>
            <p className="text-muted-foreground mb-6">
              {materials.length === 0
                ? "Start by adding your first material to sell."
                : "No materials match your current filters."}
            </p>
            {materials.length === 0 && (
              <button
                onClick={handleOpenAddModal}
                className="px-6 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600 transition-colors cursor-pointer"
              >
                Add Your First Material
              </button>
            )}
          </motion.div>
        )}
      </motion.div>

      {/* Add Modal */}
      <AnimatePresence>
        {showAddModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isUploading && setShowAddModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-lg w-full p-6 pointer-events-auto border border-border shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Plus className="w-6 h-6 text-orange-500" /> Add New Material
                  </h3>
                  <button onClick={() => setShowAddModal(false)} disabled={isUploading} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer disabled:opacity-50">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Material Name <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                      placeholder="e.g. Sharp Sand"
                      disabled={isUploading}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Description</label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all resize-none"
                      placeholder="Brief description of your material..."
                      disabled={isUploading}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Town / City</label>
                      <input
                        type="text"
                        value={formData.town}
                        onChange={(e) => setFormData({...formData, town: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        placeholder="e.g. Ikeja"
                        disabled={isUploading}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">LGA / Area Council</label>
                      <input
                        type="text"
                        value={formData.lga}
                        onChange={(e) => setFormData({...formData, lga: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        placeholder="e.g. Lagos Mainland"
                        disabled={isUploading}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Price per {formData.unit} <span className="text-red-500">*</span></label>
                      <input
                        type="number"
                        value={formData.price_per_ton}
                        onChange={(e) => setFormData({...formData, price_per_ton: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        placeholder="15000"
                        disabled={isUploading}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Unit</label>
                      <select
                        value={formData.unit}
                        onChange={(e) => setFormData({...formData, unit: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        disabled={isUploading}
                      >
                        <option value="tons">Tons</option>
                        <option value="kg">Kilograms</option>
                        <option value="bags">Bags</option>
                        <option value="trips">Trips</option>
                        <option value="pieces">Pieces</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Material Image</label>
                    <div className="space-y-3">
                      {imagePreview && (
                        <div className="relative rounded-xl overflow-hidden border border-border bg-muted/30">
                          <img src={imagePreview} alt="Preview" className="w-full h-48 object-cover" />
                          <button
                            onClick={() => {
                              setImagePreview("");
                              setSelectedFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = "";
                            }}
                            disabled={isUploading}
                            className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      
                      <div
                        onClick={() => !isUploading && fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                          isUploading ? "border-muted-foreground/20 bg-muted/10 cursor-not-allowed" : "border-border hover:border-orange-500/50"
                        }`}
                      >
                        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" disabled={isUploading} />
                        {isUploading ? (
                          <div className="flex flex-col items-center">
                            <Loader2 className="w-8 h-8 animate-spin text-orange-500 mb-2" />
                            <p className="text-sm font-medium text-foreground">Compressing & Uploading...</p>
                            <div className="w-full bg-muted rounded-full h-2 mt-3">
                              <div className="bg-orange-500 h-2 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">{uploadProgress}%</p>
                          </div>
                        ) : (
                          <>
                            <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                            <p className="text-sm font-medium text-foreground">Click to upload image</p>
                            <p className="text-xs text-muted-foreground mt-1">PNG, JPG up to 5MB (Auto-compressed for mobile)</p>
                          </>
                        )}
                      </div>

                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <span className="text-xs text-muted-foreground">Or use image URL</span>
                        </div>
                        <div className="relative pt-4">
                          <input
                            type="text"
                            value={formData.image_url}
                            onChange={(e) => setFormData({...formData, image_url: e.target.value})}
                            className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                            placeholder="https://example.com/image.jpg"
                            disabled={!!selectedFile || isUploading}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 mt-6">
                  <button 
                    onClick={() => setShowAddModal(false)} 
                    disabled={isUploading}
                    className="flex-1 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddMaterial}
                    disabled={isUploading || !formData.name || !formData.price_per_ton}
                    className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</> : "Submit for Approval"}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {showEditModal && selectedMaterial && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isUploading && setShowEditModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="glass rounded-2xl max-w-lg w-full p-6 pointer-events-auto border border-border shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Edit2 className="w-6 h-6 text-orange-500" /> Edit Material
                  </h3>
                  <button onClick={() => setShowEditModal(false)} disabled={isUploading} className="p-2 hover:bg-muted rounded-lg transition-colors cursor-pointer disabled:opacity-50">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Material Name <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                      disabled={isUploading}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Description</label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all resize-none"
                      disabled={isUploading}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Town / City</label>
                      <input
                        type="text"
                        value={formData.town}
                        onChange={(e) => setFormData({...formData, town: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        disabled={isUploading}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">LGA / Area Council</label>
                      <input
                        type="text"
                        value={formData.lga}
                        onChange={(e) => setFormData({...formData, lga: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        disabled={isUploading}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Price per {formData.unit} <span className="text-red-500">*</span></label>
                      <input
                        type="number"
                        value={formData.price_per_ton}
                        onChange={(e) => setFormData({...formData, price_per_ton: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        disabled={isUploading}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Unit</label>
                      <select
                        value={formData.unit}
                        onChange={(e) => setFormData({...formData, unit: e.target.value})}
                        className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                        disabled={isUploading}
                      >
                        <option value="tons">Tons</option>
                        <option value="kg">Kilograms</option>
                        <option value="bags">Bags</option>
                        <option value="trips">Trips</option>
                        <option value="pieces">Pieces</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Material Image</label>
                    <div className="space-y-3">
                      {imagePreview && (
                        <div className="relative rounded-xl overflow-hidden border border-border bg-muted/30">
                          <img src={imagePreview} alt="Preview" className="w-full h-48 object-cover" />
                          <button
                            onClick={() => {
                              setImagePreview("");
                              setSelectedFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = "";
                            }}
                            disabled={isUploading}
                            className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      
                      <div
                        onClick={() => !isUploading && fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                          isUploading ? "border-muted-foreground/20 bg-muted/10 cursor-not-allowed" : "border-border hover:border-orange-500/50"
                        }`}
                      >
                        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" disabled={isUploading} />
                        {isUploading ? (
                          <div className="flex flex-col items-center">
                            <Loader2 className="w-8 h-8 animate-spin text-orange-500 mb-2" />
                            <p className="text-sm font-medium text-foreground">Compressing & Uploading...</p>
                            <div className="w-full bg-muted rounded-full h-2 mt-3">
                              <div className="bg-orange-500 h-2 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">{uploadProgress}%</p>
                          </div>
                        ) : (
                          <>
                            <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                            <p className="text-sm font-medium text-foreground">Click to upload new image</p>
                            <p className="text-xs text-muted-foreground mt-1">PNG, JPG up to 5MB (Auto-compressed for mobile)</p>
                          </>
                        )}
                      </div>

                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <span className="text-xs text-muted-foreground">Or use image URL</span>
                        </div>
                        <div className="relative pt-4">
                          <input
                            type="text"
                            value={formData.image_url}
                            onChange={(e) => setFormData({...formData, image_url: e.target.value})}
                            className="w-full px-4 py-3 bg-muted/50 border border-border rounded-xl outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                            placeholder="https://example.com/image.jpg"
                            disabled={!!selectedFile || isUploading}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 mt-6">
                  <button 
                    onClick={() => setShowEditModal(false)} 
                    disabled={isUploading}
                    className="flex-1 py-3 border border-border rounded-xl font-medium hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleEditMaterial}
                    disabled={isUploading || !formData.name || !formData.price_per_ton}
                    className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 transition-colors cursor-pointer shadow-lg shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</> : "Submit Changes"}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}