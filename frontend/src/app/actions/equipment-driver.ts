"use server";

import { createClient } from "@/lib/supabase/server";

// ============================================
// 🚛 EQUIPMENT DRIVER: GET AVAILABLE DELIVERIES
// ============================================
export async function getAvailableEquipmentDeliveries() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized", jobs: [] };

  // Step 1: Fetch bookings WITHOUT joins (prevents RLS join blocking)
  const { data: jobs, error } = await supabase
    .from("equipment_bookings")
    .select(`
      id, listing_id, customer_id, start_date, end_date, total_rental_cost, 
      caution_fee_paid, delivery_status, delivery_driver_bid, created_at
    `)
    .eq("delivery_status", "searching_driver")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("❌ Driver fetch error:", error);
    return { error: "Failed to fetch jobs: " + error.message, jobs: [] };
  }

  if (!jobs || jobs.length === 0) return { success: true, jobs: [] };

  // Step 2: Fetch equipment listing names separately
  const listingIds = [...new Set(jobs.map((j: any) => j.listing_id))];
  const { data: listings } = await supabase
    .from("equipment_listings")
    .select("id, name, location_state, equipment_categories (name)")
    .in("id", listingIds);

  const listingMap: Record<string, any> = {};
  listings?.forEach((l: any) => {
    listingMap[l.id] = {
      name: l.name,
      location_state: l.location_state,
      category_name: l.equipment_categories?.name || "Equipment",
    };
  });

  // Step 3: Fetch customer profiles separately
  const customerIds = [...new Set(jobs.map((j: any) => j.customer_id))];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, phone")
    .in("id", customerIds);

  const profileMap: Record<string, any> = {};
  profiles?.forEach((p: any) => { profileMap[p.id] = p; });

  // Step 4: Combine everything in JavaScript
  const enrichedJobs = jobs.map((j: any) => ({
    ...j,
    equipment_listings: listingMap[j.listing_id] || { name: "Unknown", location_state: "N/A", category_name: "Equipment" },
    profiles: profileMap[j.customer_id] || { full_name: "Unknown", phone: "N/A" },
  }));

  console.log("✅ Driver sees jobs:", enrichedJobs.length);
  return { success: true, jobs: enrichedJobs };
}

// ============================================
// 🚛 EQUIPMENT DRIVER: REQUEST DELIVERY / SUBMIT BID
// ============================================
export async function requestEquipmentDelivery(bookingId: string, bidAmount: number) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // Update the booking to assign this driver and set the delivery fee
  // The .eq("delivery_status", "searching_driver") prevents race conditions 
  // if two drivers try to claim the same job simultaneously.
  const { error } = await supabase
    .from("equipment_bookings")
    .update({
      delivery_driver_id: user.id,
      delivery_driver_bid: bidAmount,
      delivery_status: "driver_assigned"
    })
    .eq("id", bookingId)
    .eq("delivery_status", "searching_driver"); 

  if (error) return { error: "Failed to request delivery. It may have been taken by another driver." };
  
  return { success: true, message: "Delivery request submitted successfully!" };
}

// ============================================
// 🚛 EQUIPMENT DRIVER: UPDATE DELIVERY STATUS
// ============================================
export async function updateEquipmentDeliveryStatus(bookingId: string, newStatus: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // Security: .eq("delivery_driver_id", user.id) ensures only the assigned driver can update this job
  const { error } = await supabase
    .from("equipment_bookings")
    .update({ 
      delivery_status: newStatus,
      delivery_completed_at: newStatus === "delivered" ? new Date().toISOString() : null
    })
    .eq("id", bookingId)
    .eq("delivery_driver_id", user.id);

  if (error) return { error: "Failed to update status." };
  return { success: true, message: `Status updated to ${newStatus}.` };
}

// ============================================
// 🚛 EQUIPMENT DRIVER: GET MY ACTIVE DELIVERIES
// ============================================
export async function getMyEquipmentDeliveries() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized", jobs: [] };

  const { data: jobs, error } = await supabase
    .from("equipment_bookings")
    .select(`
      id, listing_id, customer_id, start_date, end_date, total_rental_cost, 
      caution_fee_paid, delivery_status, delivery_driver_bid, delivery_completed_at
    `)
    .eq("delivery_driver_id", user.id)
    .in("delivery_status", ["driver_assigned", "in_transit", "delivered"])
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to fetch deliveries", jobs: [] };
  if (!jobs || jobs.length === 0) return { success: true, jobs: [] };

  // Fetch listing names separately
  const listingIds = [...new Set(jobs.map((j: any) => j.listing_id))];
  const { data: listings } = await supabase
    .from("equipment_listings")
    .select("id, name, location_state, equipment_categories (name)")
    .in("id", listingIds);

  const listingMap: Record<string, any> = {};
  listings?.forEach((l: any) => {
    listingMap[l.id] = {
      name: l.name,
      location_state: l.location_state,
      category_name: l.equipment_categories?.name || "Equipment",
    };
  });

  // Fetch customer profiles separately
  const customerIds = [...new Set(jobs.map((j: any) => j.customer_id))];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, phone")
    .in("id", customerIds);

  const profileMap: Record<string, any> = {};
  profiles?.forEach((p: any) => { profileMap[p.id] = p; });

  const enrichedJobs = jobs.map((j: any) => ({
    ...j,
    equipment_listings: listingMap[j.listing_id] || { name: "Unknown", location_state: "N/A", category_name: "Equipment" },
    profiles: profileMap[j.customer_id] || { full_name: "Unknown", phone: "N/A" },
  }));

  return { success: true, jobs: enrichedJobs };
}