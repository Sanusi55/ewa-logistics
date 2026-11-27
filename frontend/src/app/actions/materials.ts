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
    return { data: [], error: null };
  }

  // Step 3: Fetch supplier profiles separately to check status
  const { data: suppliers, error: supplierError } = await supabase
    .from("profiles")
    .select("id, is_deleted, is_suspended")
    .in("id", supplierIds);

  if (supplierError) {
    console.error("❌ Error fetching suppliers:", supplierError);
  }

  // Create a Set of active supplier IDs for fast lookup
  const activeSupplierIds = new Set(
    suppliers
      ?.filter(s => !s.is_deleted && !s.is_suspended)
      .map(s => s.id) || []
  );

  // Step 4: Filter materials to only include those from active suppliers
  const activeMaterials = materials.filter(m => activeSupplierIds.has(m.supplier_id));

  console.log(`✅ Fetched ${activeMaterials.length} materials from active suppliers`);
  
  return { data: activeMaterials, error: null };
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

  // Step 2: Fetch supplier profile separately to check status
  const { data: supplier, error: supplierError } = await supabase
    .from("profiles")
    .select("id, is_deleted, is_suspended")
    .eq("id", material.supplier_id)
    .single();

  if (supplierError || !supplier) {
    console.log("🚫 Material blocked: supplier not found");
    return { data: null, error: "This material is no longer available." };
  }

  // Step 3: Check if supplier is active
  if (supplier.is_deleted || supplier.is_suspended) {
    console.log("🚫 Material blocked: supplier is deleted or suspended");
    return { data: null, error: "This material is no longer available." };
  }

  console.log(`✅ Fetched material: ${material.name}`);
  
  // Return clean data (supplier_id is preserved for the frontend to fetch full details)
  return { data: material, error: null };
}