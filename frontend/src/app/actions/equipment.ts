"use server";

import { createClient } from "@/lib/supabase/server";

// ============================================
// 🚜 CUSTOMER: CREATE EQUIPMENT BOOKING (Supports Optional Proof Image)
// ============================================
export async function createEquipmentBooking(formData: FormData) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: "You must be logged in to book equipment." };
  }

  const listingId = formData.get("listingId") as string;
  const startDate = formData.get("startDate") as string;
  const endDate = formData.get("endDate") as string;
  const totalRentalCost = parseFloat(formData.get("totalRentalCost") as string);
  const cautionFee = parseFloat(formData.get("cautionFee") as string) || 0;
  const isTermsAccepted = formData.get("isTermsAccepted") === "on";
  const paymentReference = (formData.get("paymentReference") as string)?.trim() || null;
  const paymentProofFile = formData.get("paymentProof") as File | null;

  let paymentProofUrl = null;
  if (paymentProofFile && paymentProofFile.size > 0) {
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

  const { data: newBooking, error } = await supabase
    .from("equipment_bookings")
    .insert({
      listing_id: listingId,
      customer_id: user.id,
      start_date: startDate,
      end_date: endDate,
      total_rental_cost: totalRentalCost,
      caution_fee_paid: cautionFee,
      status: "pending",
      is_terms_accepted: isTermsAccepted,
      payment_reference: paymentReference,
      payment_proof_url: paymentProofUrl,
      payment_date: new Date().toISOString(),
    })
    .select("id, listing_id")
    .single();

  if (error) {
    console.error("❌ Booking creation error:", error);
    return { error: "Failed to create booking request. Please try again." };
  }

  if (newBooking) {
    const { data: listing } = await supabase
      .from("equipment_listings")
      .select("owner_id, name")
      .eq("id", newBooking.listing_id)
      .single();

    if (listing) {
      await supabase.from("notifications").insert({
        user_id: listing.owner_id,
        title: "New Booking Request! 📦",
        message: `A customer has requested to book "${listing.name}". Please review and accept/reject in your dashboard.`,
        type: "booking_request",
        is_read: false,
      });
    }
  }

  return { 
    success: true, 
    message: "Booking request submitted successfully! The equipment owner will review and confirm availability shortly." 
  };
}

// ============================================
// 🚜 EQUIPMENT OWNER: CREATE LISTING
// ============================================
export async function createEquipmentListing(formData: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const name = formData.get("name") as string;
  const categoryValue = formData.get("categoryId") as string;
  const dailyRate = parseFloat(formData.get("dailyRate") as string);
  const weeklyRate = formData.get("weeklyRate") ? parseFloat(formData.get("weeklyRate") as string) : null;
  const monthlyRate = formData.get("monthlyRate") ? parseFloat(formData.get("monthlyRate") as string) : null;
  const cautionFee = parseFloat(formData.get("cautionFee") as string) || 0;
  const operatorFee = formData.get("operatorFee") ? parseFloat(formData.get("operatorFee") as string) : null;
  const locationState = formData.get("locationState") as string;
  const locationLga = (formData.get("locationLga") as string)?.trim() || null;
  const includesOperator = formData.get("includesOperator") === "on";
  const includesFuel = formData.get("includesFuel") === "on";
  const deliveryCharge = parseFloat(formData.get("deliveryCharge") as string) || 0;
  const minRentalDays = parseInt(formData.get("minRentalDays") as string) || 1;
  const terms = formData.get("terms") as string;
  const photoFile = formData.get("photo") as File;

  const { data: categoryRow, error: catError } = await supabase
    .from("equipment_categories")
    .select("id")
    .eq("name", categoryValue)
    .single();

  if (catError || !categoryRow) {
    return { error: "Invalid equipment category. Please select a valid one." };
  }
  const categoryId = categoryRow.id;

  let photoUrl = "";
  if (photoFile && photoFile.size > 0) {
    const fileExt = photoFile.name.split(".").pop();
    const fileName = `${user.id}/${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from("equipment-photos")
      .upload(fileName, photoFile);

    if (uploadError) return { error: "Failed to upload photo: " + uploadError.message };

    const { data: { publicUrl } } = supabase.storage.from("equipment-photos").getPublicUrl(fileName);
    photoUrl = publicUrl;
  }

  const { error } = await supabase.from("equipment_listings").insert({
    owner_id: user.id,
    category_id: categoryId,
    name,
    daily_rate: dailyRate,
    weekly_rate: weeklyRate,
    monthly_rate: monthlyRate,
    caution_fee: cautionFee,
    operator_fee: operatorFee,
    location_state: locationState,
    location_lga: locationLga,
    includes_operator: includesOperator,
    includes_fuel: includesFuel,
    delivery_charge: deliveryCharge,
    min_rental_days: minRentalDays,
    terms_and_conditions: terms,
    photos: photoUrl ? [photoUrl] : [],
    status: "pending",
    is_available: true,
  });

  if (error) {
    console.error("❌ Listing creation error:", error);
    return { error: "Failed to create listing: " + error.message };
  }
  return { success: true, message: "Listing submitted for admin approval!" };
}

// ============================================
// 🚜 EQUIPMENT OWNER: DELETE / HIDE LISTING (SOFT-DELETE)
// ============================================
export async function deleteEquipmentListing(listingId: string) {
  const supabase = await createClient();
  
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // 1. Confirm this listing belongs to the owner
  const { data: listing, error: fetchError } = await supabase
    .from("equipment_listings")
    .select("id, owner_id")
    .eq("id", listingId)
    .single();

  if (fetchError || !listing) return { error: "Listing not found." };
  if (listing.owner_id !== user.id) return { error: "You can only delete your own listings." };

  // 2. Block delete if there are ACTIVE bookings (protects money flow)
  const { data: activeBookings } = await supabase
    .from("equipment_bookings")
    .select("id")
    .eq("listing_id", listingId)
    .in("status", ["pending", "awaiting_verification", "active", "overdue"]);

  if (activeBookings && activeBookings.length > 0) {
    return {
      error: `Cannot delete yet: this equipment has ${activeBookings.length} active booking(s). Wait for them to finish, or reject them first.`
    };
  }

  // 3. Soft-delete (hides from public AND from your dashboard)
  const { error } = await supabase
    .from("equipment_listings")
    .update({
      deleted_at: new Date().toISOString(),
      is_available: false,
      status: "rejected",
      updated_at: new Date().toISOString(),
    })
    .eq("id", listingId)
    .eq("owner_id", user.id);

  if (error) {
    console.error("❌ Hide listing error:", error);
    return { error: "Failed to hide listing: " + error.message };
  }

  return { success: true, message: "Listing removed from public view." };
}

// ============================================
// 🛡️ ADMIN: GET ALL EQUIPMENT LISTINGS (Filters out soft-deleted)
// ============================================
export async function getAllEquipmentListings() {
  const supabase = await createClient();
  
  const { data: listings, error } = await supabase
    .from("equipment_listings")
    .select(`
      id, name, daily_rate, location_state, status, created_at, owner_id,
      equipment_categories (name)
    `)
    .is("deleted_at", null)  // ✅ NEW: Only show non-deleted listings
    .order("created_at", { ascending: false });

  if (error) {
    console.error("❌ Fetch equipment listings error:", error);
    return { error: "Failed to fetch listings", listings: [] };
  }

  const ownerIds = [...new Set(listings?.map((l: any) => l.owner_id) || [])];
  let profilesMap: Record<string, any> = {};
  
  if (ownerIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", ownerIds);
      
    if (profiles) {
      profiles.forEach((p: any) => {
        profilesMap[p.id] = p;
      });
    }
  }

  const formatted = listings?.map((item: any) => ({
    ...item,
    category_name: item.equipment_categories?.name || "Unknown",
    owner_name: profilesMap[item.owner_id]?.full_name || "Unknown Owner",
    owner_email: profilesMap[item.owner_id]?.email || "No Email"
  })) || [];

  return { success: true, listings: formatted };
}

// ============================================
// 🛡️ ADMIN: APPROVE / REJECT EQUIPMENT LISTING
// ============================================
export async function updateEquipmentListingStatus(listingId: string, status: "approved" | "rejected") {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin") {
    return { error: "Unauthorized: Admin access required" };
  }

  const { error } = await supabase
    .from("equipment_listings")
    .update({ status })
    .eq("id", listingId);

  if (error) {
    console.error("❌ Update equipment status error:", error);
    return { error: "Failed to update listing status." };
  }

  return { success: true, message: `Listing ${status}.` };
}

// ========================================================================
// ✅ OWNER & CUSTOMER BOOKING MANAGEMENT ACTIONS
// ========================================================================

export async function acceptEquipmentBooking(bookingId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("equipment_bookings")
    .update({ status: "awaiting_verification" })
    .eq("id", bookingId);
    
  if (error) return { error: "Failed to accept booking." };
  return { success: true, message: "Booking accepted. Customer can now proceed with payment." };
}

export async function rejectEquipmentBooking(bookingId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("equipment_bookings")
    .update({ status: "rejected" })
    .eq("id", bookingId);
    
  if (error) return { error: "Failed to reject booking." };
  return { success: true, message: "Booking rejected." };
}

export async function confirmEquipmentReturn(bookingId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("equipment_bookings")
    .update({ status: "completed", returned_at: new Date().toISOString() })
    .eq("id", bookingId);
    
  if (error) return { error: "Failed to confirm return." };
  return { success: true, message: "Equipment return confirmed. Transaction completed." };
}

export async function raiseEquipmentDispute(formData: FormData) {
  const supabase = await createClient();
  const bookingId = formData.get("bookingId") as string;
  const description = formData.get("description") as string;
  const evidenceFile = formData.get("evidence") as File | null;

  let evidenceUrl = null;
  if (evidenceFile && evidenceFile.size > 0) {
    const fileExt = evidenceFile.name.split(".").pop();
    const fileName = `dispute_${bookingId}_${Date.now()}.${fileExt}`;
    
    const { error: uploadError } = await supabase.storage
      .from("payment-proofs") 
      .upload(fileName, evidenceFile);
    
    if (!uploadError) {
      const { data: { publicUrl } } = supabase.storage.from("payment-proofs").getPublicUrl(fileName);
      evidenceUrl = publicUrl;
    }
  }

  const { error } = await supabase
    .from("equipment_bookings")
    .update({ 
      status: "disputed", 
      dispute_description: description, 
      dispute_evidence_url: evidenceUrl 
    })
    .eq("id", bookingId);

  if (error) return { error: "Failed to raise dispute." };
  return { success: true, message: "Dispute raised successfully. EWA Admin has been notified." };
}

export async function requestRentalExtension(bookingId: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { error: updateError } = await supabase
    .from("equipment_bookings")
    .update({ status: "extension_requested" })
    .eq("id", bookingId)
    .eq("customer_id", user.id);

  if (updateError) return { error: "Failed to request extension." };

  const { data: booking } = await supabase
    .from("equipment_bookings")
    .select("listing_id")
    .eq("id", bookingId)
    .single();

  if (booking) {
    const { data: listing } = await supabase
      .from("equipment_listings")
      .select("owner_id, name")
      .eq("id", booking.listing_id)
      .single();

    if (listing) {
      await supabase.from("notifications").insert({
        user_id: listing.owner_id,
        title: "Extension Requested ⏳",
        message: `A customer has requested an extension for "${listing.name}". Please review and approve/reject in your dashboard.`,
        type: "extension_request",
        is_read: false,
      });
    }
  }

  return { success: true, message: "Extension requested successfully. Pending owner approval." };
}

export async function requestDeliveryDriver(bookingId: string) {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from("equipment_bookings")
    .update({ delivery_status: "searching_driver" })
    .eq("id", bookingId);
    
  if (error) return { error: "Failed to request delivery driver." };
  
  return { 
    success: true, 
    message: "Delivery driver request sent! Equipment drivers will be notified." 
  };
}

// ========================================================================
// ✅ OVERDUE, EXTENSION & SETTLEMENT ACTIONS
// ========================================================================

export async function runOverdueChecksForUser() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const today = new Date();
  const todayStr = today.toISOString();

  const { data: activeBookings, error: fetchError } = await supabase
    .from("equipment_bookings")
    .select(`
      id, listing_id, customer_id, status, end_date, total_rental_cost, overdue_charges
    `)
    .eq("status", "active")
    .lt("end_date", todayStr);

  if (fetchError) {
    console.error("❌ Error fetching active bookings for overdue check:", fetchError);
    return { error: "Failed to check overdue status." };
  }

  if (!activeBookings || activeBookings.length === 0) {
    console.log("✅ No overdue bookings found.");
    return { success: true, message: "No overdue bookings.", updatedCount: 0 };
  }

  console.log(`⚠️ Found ${activeBookings.length} potentially overdue booking(s). Processing...`);

  let updatedCount = 0;
  const updatedBookings: Array<{ id: string; daysOverdue: number; charges: number }> = [];

  for (const booking of activeBookings) {
    const endDate = new Date(booking.end_date);
    const daysOverdue = Math.ceil((today.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysOverdue <= 0) continue;

    const { data: listing } = await supabase
      .from("equipment_listings")
      .select("daily_rate, name, owner_id")
      .eq("id", booking.listing_id)
      .single();

    const dailyRate = listing?.daily_rate || 0;
    const overdueCharges = daysOverdue * dailyRate;

    const { error: updateError } = await supabase
      .from("equipment_bookings")
      .update({ 
        status: "overdue",
        overdue_charges: overdueCharges 
      })
      .eq("id", booking.id);

    if (updateError) {
      console.error(`❌ Failed to update booking ${booking.id} to overdue:`, updateError);
      continue;
    }

    updatedCount++;
    updatedBookings.push({ id: booking.id, daysOverdue, charges: overdueCharges });

    if (booking.customer_id) {
      await supabase.from("notifications").insert({
        user_id: booking.customer_id,
        title: "⚠️ Rental Overdue - Extra Charges Applied",
        message: `Your rental for "${listing?.name || 'Equipment'}" is ${daysOverdue} day(s) overdue. Extra charges of ₦${overdueCharges.toLocaleString()} have been applied. Please return the equipment immediately.`,
        type: "overdue_warning",
        is_read: false,
      });
    }

    if (listing?.owner_id) {
      await supabase.from("notifications").insert({
        user_id: listing.owner_id,
        title: "⚠️ Rental Overdue - Customer Has Not Returned",
        message: `The rental for "${listing?.name || 'Equipment'}" is ${daysOverdue} day(s) overdue. Extra charges of ₦${overdueCharges.toLocaleString()} are accumulating. You may want to contact the customer or raise a dispute.`,
        type: "overdue_warning",
        is_read: false,
      });
    }
  }

  console.log(`✅ Overdue check complete. Updated ${updatedCount} booking(s) to overdue status.`);
  
  return { 
    success: true, 
    message: `Overdue check complete. ${updatedCount} booking(s) updated.`,
    updatedCount,
    updatedBookings
  };
}

export async function checkExpiringRentals() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized", expiringCount: 0 };

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const nowStr = now.toISOString();
  const tomorrowStr = tomorrow.toISOString();

  const { data: expiringBookings, error: fetchError } = await supabase
    .from("equipment_bookings")
    .select("id, listing_id, customer_id, end_date, total_rental_cost")
    .eq("status", "active")
    .gte("end_date", nowStr)
    .lte("end_date", tomorrowStr);

  if (fetchError) {
    console.error("❌ Error fetching expiring bookings:", fetchError);
    return { error: "Failed to check expiring rentals.", expiringCount: 0 };
  }

  if (!expiringBookings || expiringBookings.length === 0) {
    console.log("✅ No rentals expiring in the next 24 hours.");
    return { success: true, message: "No expiring rentals.", expiringCount: 0 };
  }

  console.log(`⏰ Found ${expiringBookings.length} rental(s) expiring within 24 hours. Sending notifications...`);

  const listingIds = [...new Set(expiringBookings.map(b => b.listing_id))];
  const { data: listings } = await supabase
    .from("equipment_listings")
    .select("id, name, owner_id")
    .in("id", listingIds);

  const listingMap: Record<string, any> = {};
  listings?.forEach(l => { listingMap[l.id] = l; });

  const customerIds = new Set<string>();
  const ownerIds = new Set<string>();
  const adminIds = new Set<string>();

  for (const booking of expiringBookings) {
    const listing = listingMap[booking.listing_id];
    if (booking.customer_id) customerIds.add(booking.customer_id);
    if (listing?.owner_id) ownerIds.add(listing.owner_id);
  }

  const { data: adminProfiles } = await supabase
    .from("profiles")
    .select("id")
    .eq("role", "admin");

  adminProfiles?.forEach(a => adminIds.add(a.id));

  for (const customerId of customerIds) {
    await supabase.from("notifications").insert({
      user_id: customerId,
      title: "⏰ Rental Expiring Tomorrow!",
      message: `One or more of your equipment rentals will expire within 24 hours. Please return the equipment on time or request an extension to avoid overdue charges.`,
      type: "rental_expiring_soon",
      is_read: false,
    });
  }

  for (const ownerId of ownerIds) {
    await supabase.from("notifications").insert({
      user_id: ownerId,
      title: "⏰ Customer Rental Expiring Tomorrow",
      message: `One or more of your equipment rentals will expire within 24 hours. Please prepare to inspect the equipment upon return.`,
      type: "rental_expiring_soon",
      is_read: false,
    });
  }

  for (const adminId of adminIds) {
    await supabase.from("notifications").insert({
      user_id: adminId,
      title: "⏰ Rental Expiring Soon - Admin Alert",
      message: `${expiringBookings.length} equipment rental(s) will expire within the next 24 hours. Monitor for extensions or overdue situations.`,
      type: "rental_expiring_soon",
      is_read: false,
    });
  }

  console.log(`✅ Expiring rental notifications sent to ${customerIds.size} customer(s), ${ownerIds.size} owner(s), and ${adminIds.size} admin(s).`);

  return { 
    success: true, 
    message: `Checked expiring rentals. ${expiringBookings.length} rental(s) expiring within 24 hours.`,
    expiringCount: expiringBookings.length,
    expiringBookings
  };
}

export async function checkAndUpdateOverdueStatus(bookingId: string) {
  const supabase = await createClient();
  
  const { data: booking, error: fetchError } = await supabase
    .from("equipment_bookings")
    .select("id, status, end_date, total_rental_cost, listing_id")
    .eq("id", bookingId)
    .single();

  if (fetchError || !booking) return { error: "Booking not found." };

  const endDate = new Date(booking.end_date);
  const today = new Date();
  
  if (booking.status === "active" && today > endDate) {
    const { data: listing } = await supabase
      .from("equipment_listings")
      .select("daily_rate")
      .eq("id", booking.listing_id)
      .single();

    const dailyRate = listing?.daily_rate || 0;
    const daysOverdue = Math.ceil((today.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
    const overdueCharges = daysOverdue * dailyRate;

    const { error: updateError } = await supabase
      .from("equipment_bookings")
      .update({ 
        status: "overdue",
        overdue_charges: overdueCharges 
      })
      .eq("id", bookingId);

    if (updateError) return { error: "Failed to update overdue status." };
    
    return { success: true, message: "Booking marked as overdue.", overdueCharges };
  }

  return { success: true, message: "Booking is up to date." };
}

export async function approveRentalExtension(bookingId: string, extraDays: number, extraCost: number) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { data: booking } = await supabase
    .from("equipment_bookings")
    .select("listing_id, status, end_date, total_rental_cost, customer_id")
    .eq("id", bookingId)
    .single();

  if (!booking) return { error: "Booking not found." };

  const { data: listing } = await supabase
    .from("equipment_listings")
    .select("owner_id")
    .eq("id", booking.listing_id)
    .single();

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const isAdmin = profile?.role === "admin";
  const isOwner = listing?.owner_id === user.id;

  if (!isAdmin && !isOwner) return { error: "Unauthorized to approve this extension." };

  const newEndDate = new Date(booking.end_date);
  newEndDate.setDate(newEndDate.getDate() + extraDays);
  
  const newTotalCost = (booking.total_rental_cost || 0) + extraCost;

  const { error } = await supabase
    .from("equipment_bookings")
    .update({
      status: "active",
      end_date: newEndDate.toISOString(),
      total_rental_cost: newTotalCost,
      extension_approved: true,
      extension_extra_cost: extraCost 
    })
    .eq("id", bookingId);

  if (error) return { error: "Failed to approve extension." };

  if (booking.customer_id) {
    await supabase.from("notifications").insert({
      user_id: booking.customer_id,
      title: "Extension Approved! ✅",
      message: `Your rental extension has been approved. Please proceed with the payment of ₦${extraCost.toLocaleString()} to finalize.`,
      type: "extension_approved",
      is_read: false,
    });
  }

  return { success: true, message: "Extension approved successfully." };
}

export async function rejectRentalExtension(bookingId: string, reason: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { data: booking } = await supabase
    .from("equipment_bookings")
    .select("listing_id, customer_id")
    .eq("id", bookingId)
    .single();

  if (!booking) return { error: "Booking not found." };

  const { data: listing } = await supabase
    .from("equipment_listings")
    .select("owner_id")
    .eq("id", booking.listing_id)
    .single();

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const isAdmin = profile?.role === "admin";
  const isOwner = listing?.owner_id === user.id;

  if (!isAdmin && !isOwner) return { error: "Unauthorized to reject this extension." };

  const { error } = await supabase
    .from("equipment_bookings")
    .update({
      status: "active",
      extension_approved: false,
      extension_rejection_reason: reason
    })
    .eq("id", bookingId);

  if (error) return { error: "Failed to reject extension." };

  if (booking.customer_id) {
    await supabase.from("notifications").insert({
      user_id: booking.customer_id,
      title: "Extension Request Denied ❌",
      message: `Your rental extension request was denied. Reason: ${reason}. Please return the equipment by the original due date.`,
      type: "extension_rejected",
      is_read: false,
    });
  }

  return { success: true, message: "Extension rejected successfully." };
}

// ============================================
// ✅ ADMIN: SETTLE EQUIPMENT RENTAL (FIXED: validates commission %)
// ============================================
export async function settleEquipmentRental(bookingId: string, commissionPercentage: number) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return { error: "Unauthorized: Admin access required" };

  // ✅ SAFETY: Validate commission percentage is between 0 and 100
  const safePercentage = Math.max(0, Math.min(100, parseFloat(String(commissionPercentage)) || 0));

  const { data: booking, error: fetchError } = await supabase
    .from("equipment_bookings")
    .select("total_rental_cost, listing_id, status")
    .eq("id", bookingId)
    .single();

  if (fetchError || !booking) return { error: "Booking not found." };
  if (booking.status !== "completed" && booking.status !== "disputed") {
    return { error: "Only completed or disputed rentals can be settled." };
  }

  const { data: listing } = await supabase
    .from("equipment_listings")
    .select("owner_id")
    .eq("id", booking.listing_id)
    .single();

  if (!listing) return { error: "Listing not found." };

  const totalCost = booking.total_rental_cost || 0;
  
  // ✅ FIXED: Correct commission calculation
  const commissionAmount = Math.round((totalCost * safePercentage) / 100);
  const ownerPayout = Math.max(0, totalCost - commissionAmount);

  console.log("💰 Settlement calculation:", {
    totalCost,
    commissionPercentage: safePercentage,
    commissionAmount,
    ownerPayout
  });

  const { error: updateError } = await supabase
    .from("equipment_bookings")
    .update({
      admin_commission_percentage: safePercentage,
      admin_commission_amount: commissionAmount,
      owner_payout_amount: ownerPayout,
      is_settled: true,
      settled_at: new Date().toISOString()
    })
    .eq("id", bookingId);

  if (updateError) return { error: "Failed to settle rental." };

  await supabase.from("notifications").insert({
    user_id: listing.owner_id,
    title: "Rental Settled & Payout Calculated 💰",
    message: `Your rental has been settled. Total: ₦${totalCost.toLocaleString()}, EWA Commission (${safePercentage}%): ₦${commissionAmount.toLocaleString()}. Your Payout: ₦${ownerPayout.toLocaleString()}.`,
    type: "settlement",
    is_read: false,
  });

  return { 
    success: true, 
    message: "Rental settled successfully.",
    details: { totalCost, commissionAmount, ownerPayout }
  };
}

// ============================================
// 🛡️ ADMIN: PROCESS CAUTION FEE (Refund / Deduction)
// ============================================
export async function processCautionFee(bookingId: string, deductedAmount: number, reason: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return { error: "Unauthorized: Admin access required" };

  const { data: booking, error: fetchError } = await supabase
    .from("equipment_bookings")
    .select("caution_fee_paid, listing_id, customer_id, status")
    .eq("id", bookingId)
    .single();

  if (fetchError || !booking) return { error: "Booking not found." };
  if (booking.status !== "completed" && booking.status !== "disputed") {
    return { error: "Can only process caution fees for completed or disputed rentals." };
  }

  const cautionFeePaid = booking.caution_fee_paid || 0;
  if (deductedAmount < 0 || deductedAmount > cautionFeePaid) {
    return { error: "Invalid deduction amount. Must be between 0 and the paid caution fee." };
  }

  const refundedAmount = cautionFeePaid - deductedAmount;
  const status = deductedAmount === 0 ? "refunded" : "partially_deducted";

  const { error: updateError } = await supabase
    .from("equipment_bookings")
    .update({
      caution_fee_status: status,
      caution_fee_deducted_amount: deductedAmount,
      caution_fee_refunded_amount: refundedAmount,
      caution_fee_deduction_reason: reason,
      caution_fee_processed_at: new Date().toISOString()
    })
    .eq("id", bookingId);

  if (updateError) return { error: "Failed to process caution fee." };

  if (booking.customer_id) {
    await supabase.from("notifications").insert({
      user_id: booking.customer_id,
      title: status === "refunded" ? "Caution Fee Refunded! 💰" : "Caution Fee Partially Deducted ⚠️",
      message: status === "refunded" 
        ? `Your full caution fee of ₦${cautionFeePaid.toLocaleString()} has been refunded to your account.`
        : `Your caution fee has been processed. Amount Deducted: ₦${deductedAmount.toLocaleString()} (Reason: ${reason}). Amount Refunded: ₦${refundedAmount.toLocaleString()}.`,
      type: "caution_fee_processed",
      is_read: false,
    });
  }

  return { 
    success: true, 
    message: "Caution fee processed successfully.",
    details: { status, deductedAmount, refundedAmount }
  };
}

// ============================================
// 🚜 EQUIPMENT OWNER: UPDATE LISTING (Edit Existing)
// ============================================
export async function updateEquipmentListing(listingId: string, formData: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  const { data: existingListing, error: fetchError } = await supabase
    .from("equipment_listings")
    .select("id, owner_id, photos")
    .eq("id", listingId)
    .single();

  if (fetchError || !existingListing) {
    return { error: "Listing not found." };
  }

  if (existingListing.owner_id !== user.id) {
    return { error: "Unauthorized: You can only edit your own listings." };
  }

  const name = formData.get("name") as string;
  const categoryValue = formData.get("categoryId") as string;
  const dailyRate = parseFloat(formData.get("dailyRate") as string);
  const weeklyRate = formData.get("weeklyRate") ? parseFloat(formData.get("weeklyRate") as string) : null;
  const monthlyRate = formData.get("monthlyRate") ? parseFloat(formData.get("monthlyRate") as string) : null;
  const cautionFee = parseFloat(formData.get("cautionFee") as string) || 0;
  const operatorFee = formData.get("operatorFee") ? parseFloat(formData.get("operatorFee") as string) : null;
  const locationState = formData.get("locationState") as string;
  const locationLga = (formData.get("locationLga") as string)?.trim() || null;
  const includesOperator = formData.get("includesOperator") === "on";
  const includesFuel = formData.get("includesFuel") === "on";
  const deliveryCharge = parseFloat(formData.get("deliveryCharge") as string) || 0;
  const minRentalDays = parseInt(formData.get("minRentalDays") as string) || 1;
  const terms = formData.get("terms") as string;
  const isAvailable = formData.get("isAvailable") === "on";
  const photoFile = formData.get("photo") as File | null;

  const { data: categoryRow, error: catError } = await supabase
    .from("equipment_categories")
    .select("id")
    .eq("name", categoryValue)
    .single();

  if (catError || !categoryRow) {
    return { error: "Invalid equipment category. Please select a valid one." };
  }
  const categoryId = categoryRow.id;

  let photos = existingListing.photos || [];
  if (photoFile && photoFile.size > 0) {
    const fileExt = photoFile.name.split(".").pop();
    const fileName = `${user.id}/${Date.now()}_edit.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from("equipment-photos")
      .upload(fileName, photoFile);

    if (uploadError) return { error: "Failed to upload photo: " + uploadError.message };

    const { data: { publicUrl } } = supabase.storage.from("equipment-photos").getPublicUrl(fileName);
    photos = [publicUrl];
  }

  const { error: updateError } = await supabase
    .from("equipment_listings")
    .update({
      category_id: categoryId,
      name,
      daily_rate: dailyRate,
      weekly_rate: weeklyRate,
      monthly_rate: monthlyRate,
      caution_fee: cautionFee,
      operator_fee: operatorFee,
      location_state: locationState,
      location_lga: locationLga,
      includes_operator: includesOperator,
      includes_fuel: includesFuel,
      delivery_charge: deliveryCharge,
      min_rental_days: minRentalDays,
      terms_and_conditions: terms,
      is_available: isAvailable,
      photos: photos,
      updated_at: new Date().toISOString(),
    })
    .eq("id", listingId);

  if (updateError) {
    console.error("❌ Listing update error:", updateError);
    return { error: "Failed to update listing: " + updateError.message };
  }

  return { success: true, message: "Listing updated successfully!" };
}