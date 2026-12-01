"use server";

import { createClient } from "@/lib/supabase/server";

// ============================================
// 📦 PUBLIC: GET ALL APPROVED MATERIALS (Bulletproof Fetch)
// ============================================
export async function getMaterials() {
  const supabase = await createClient();
  
  // Step 1: Fetch materials WITHOUT joins (prevents RLS blocking)
  const { data: materials, error } = await supabase
    .from("materials")
    .select(`
      id,
      supplier_id,
      name,
      description,
      price_per_ton,
      unit,
      image_url,
      is_active,
      status,
      created_at,
      town,
      lga
    `)
    .eq("is_active", true)
    .eq("status", "approved")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("❌ Error fetching materials:", error);
    return { data: [], error: error.message };
  }

  if (!materials || materials.length === 0) {
    return { data: [], error: null };
  }

  // Step 2: Get unique supplier IDs
  const supplierIds = [...new Set(materials.map(m => m.supplier_id).filter(Boolean))];

  if (supplierIds.length === 0) {
    // ✅ No suppliers? Return materials anyway with null supplier
    return { 
      data: materials.map(m => ({ ...m, supplier: null })), 
      error: null 
    };
  }

  // Step 3: Fetch supplier profiles separately (BATCHED to avoid 400 errors)
  // ✅ FIXED: Only select columns that ACTUALLY EXIST in profiles table
  const CHUNK_SIZE = 5;
  const allSuppliers: any[] = [];

  for (let i = 0; i < supplierIds.length; i += CHUNK_SIZE) {
    const chunk = supplierIds.slice(i, i + CHUNK_SIZE);
    
    let { data: suppliers, error: supplierError } = await supabase
      .from("profiles")
      .select("id, full_name, is_deleted, is_suspended")
      .in("id", chunk);

    // ✅ Fallback: if the query fails, try with minimal columns
    if (supplierError) {
      console.error(`❌ Supplier batch ${i} failed:`, supplierError.message);
      const retry = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", chunk);
      
      if (retry.data) {
        allSuppliers.push(...retry.data);
      }
    } else if (suppliers) {
      allSuppliers.push(...suppliers);
    }
  }

  // Create a Map of active suppliers for fast lookup
  const activeSupplierMap = new Map<string, any>();
  const blockedSupplierIds = new Set<string>();

  allSuppliers.forEach((s: any) => {
    if (s.is_deleted || s.is_suspended) {
      blockedSupplierIds.add(s.id);
    } else {
      activeSupplierMap.set(s.id, { full_name: s.full_name || "Supplier" });
    }
  });

  // Step 4: Filter ONLY confirmed blocked suppliers
  // ✅ If supplier lookup failed entirely, material STILL shows (with fallback name)
  const result = materials
    .filter(m => !blockedSupplierIds.has(m.supplier_id))
    .map(m => ({
      ...m,
      supplier: activeSupplierMap.get(m.supplier_id) || null,
    }));

  console.log(`✅ Fetched ${result.length} materials from active suppliers`);
  
  return { data: result, error: null };
}

// ============================================
// 📦 PUBLIC: GET SINGLE MATERIAL BY ID (Bulletproof Fetch)
// ============================================
export async function getMaterialById(id: string) {
  const supabase = await createClient();
  
  // Step 1: Fetch the material
  const { data: material, error } = await supabase
    .from("materials")
    .select(`
      id,
      supplier_id,
      name,
      description,
      price_per_ton,
      unit,
      image_url,
      is_active,
      status,
      created_at,
      town,
      lga
    `)
    .eq("id", id)
    .single();

  if (error) {
    console.error("❌ Error fetching material:", error);
    return { data: null, error: error.message };
  }

  if (!material || !material.supplier_id) {
    return { data: null, error: "Material not found." };
  }

  // Step 2: Fetch supplier profile separately
  // ✅ FIXED: Only select columns that exist
  const { data: supplier, error: supplierError } = await supabase
    .from("profiles")
    .select("id, full_name, is_deleted, is_suspended")
    .eq("id", material.supplier_id)
    .single();

  // ✅ If supplier lookup fails, still return the material
  if (supplierError || !supplier) {
    console.log("⚠️ Supplier lookup failed, returning material anyway");
    return { 
      data: { ...material, supplier: null }, 
      error: null 
    };
  }

  // Step 3: Check if supplier is blocked
  if (supplier.is_deleted || supplier.is_suspended) {
    console.log("🚫 Material blocked: supplier is deleted or suspended");
    return { data: null, error: "This material is no longer available." };
  }

  console.log(`✅ Fetched material: ${material.name}`);
  
  // Return material with supplier details attached
  return { 
    data: { 
      ...material, 
      supplier: { full_name: supplier.full_name || "Supplier" } 
    }, 
    error: null 
  };
}