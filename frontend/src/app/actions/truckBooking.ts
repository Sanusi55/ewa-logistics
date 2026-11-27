"use server";

import { createClient } from "@/lib/supabase/server";

// ============================================
// 🚛 CUSTOMER: CREATE TRUCK BOOKING REQUEST
// ============================================
export async function createTruckBookingRequest(data: {
  categoryId: string;
  pickupLocation: string;
  deliveryLocation: string;
  materialType: string;
  quantity: number;
  unit: string;
  customerState: string;
}) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: "You must be logged in to request a truck." };
  }

  // Generate a random 4-digit delivery code for later
  const deliveryCode = Math.floor(1000 + Math.random() * 9000).toString();

  const { error } = await supabase.from("truck_bookings").insert({
    customer_id: user.id,
    truck_category_id: data.categoryId,
    pickup_location: data.pickupLocation,
    delivery_location: data.deliveryLocation,
    material_type: data.materialType,
    quantity: data.quantity,
    unit: data.unit,
    customer_state: data.customerState, // Used to filter matching drivers
    delivery_code: deliveryCode,
    status: "driver_searching",
    is_paid: false,
  });

  if (error) {
    console.error("❌ Truck booking creation error:", error);
    return { error: "Failed to create truck booking request. Please try again." };
  }

  return { 
    success: true, 
    message: "Truck request submitted successfully! Drivers in your area will now submit their bids." 
  };
}

// ============================================
// 🚛 DRIVER: GET AVAILABLE TRUCK JOBS (Bulletproof Fetch)
// ============================================
export async function getAvailableTruckJobs() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized", jobs: [] };

  // 1. Get the driver's truck category and state from their profile
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("truck_category_id, state")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || !profile.truck_category_id) {
    return { error: "Driver profile incomplete. Please update your truck category and state in your profile.", jobs: [] };
  }

  // 2. Fetch jobs matching the driver's category AND state (NO JOINS)
  const { data: jobs, error } = await supabase
    .from("truck_bookings")
    .select("id, material_type, quantity, unit, pickup_location, delivery_location, customer_state, created_at")
    .eq("status", "driver_searching")
    .eq("truck_category_id", profile.truck_category_id)
    .eq("customer_state", profile.state)
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to fetch jobs", jobs: [] };
  if (!jobs || jobs.length === 0) return { success: true, jobs: [] };

  // 3. Fetch bids for these jobs separately to avoid RLS join blocking
  const jobIds = jobs.map(j => j.id);
  const { data: bids } = await supabase
    .from("truck_bids")
    .select("id, booking_id, driver_id, bid_amount")
    .in("booking_id", jobIds);

  // 4. Format to show if this driver already bid and what the lowest bid is
  const formattedJobs = jobs.map((job: any) => {
    const jobBids = bids?.filter(b => b.booking_id === job.id) || [];
    const hasBid = jobBids.some(b => b.driver_id === user.id);
    const lowestBid = jobBids.length > 0 ? Math.min(...jobBids.map(b => b.bid_amount)) : null;
    return { ...job, hasBid, lowestBid };
  });

  return { success: true, jobs: formattedJobs };
}

// ============================================
// 🚛 DRIVER: SUBMIT A BID (with customer notification)
// ============================================
export async function submitTruckBid(bookingId: string, bidAmount: number, arrivalMinutes: number, message: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // Check for existing bid to prevent duplicates
  const { data: existingBid } = await supabase
    .from("truck_bids")
    .select("id")
    .eq("booking_id", bookingId)
    .eq("driver_id", user.id)
    .single();

  if (existingBid) {
    return { error: "You have already submitted a bid for this job." };
  }

  const { error } = await supabase.from("truck_bids").insert({
    booking_id: bookingId,
    driver_id: user.id,
    bid_amount: bidAmount,
    estimated_arrival_minutes: arrivalMinutes,
    driver_message: message,
    status: "pending",
  });

  if (error) {
    console.error("❌ Bid submission error:", error);
    return { error: "Failed to submit bid." };
  }

  // ✅ NEW: Notify the customer that a new bid has been submitted
  const { data: booking } = await supabase
    .from("truck_bookings")
    .select("customer_id, material_type")
    .eq("id", bookingId)
    .single();

  if (booking?.customer_id) {
    await supabase.from("notifications").insert({
      user_id: booking.customer_id,
      title: "New Truck Bid Received! 🚛",
      message: `A driver has submitted a bid of ₦${bidAmount.toLocaleString()} for your ${booking.material_type} delivery. Review bids in your dashboard.`,
      type: "truck_bid",
      is_read: false,
    });
  }

  return { success: true, message: "Bid submitted successfully!" };
}

// ============================================
// 👤 CUSTOMER: GET MY TRUCK BOOKINGS & BIDS (Bulletproof Fetch)
// ============================================
export async function getCustomerTruckBookings() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized", bookings: [] };

  // 1. Fetch bookings (NO JOINS)
  const { data: bookings, error } = await supabase
    .from("truck_bookings")
    .select("id, material_type, quantity, unit, pickup_location, delivery_location, status, delivery_code, created_at")
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to fetch bookings", bookings: [] };
  if (!bookings || bookings.length === 0) return { success: true, bookings: [] };

  // 2. Fetch pending bids for these bookings
  const bookingIds = bookings.map(b => b.id);
  const { data: bids } = await supabase
    .from("truck_bids")
    .select("id, booking_id, bid_amount, estimated_arrival_minutes, driver_message, status, driver_id")
    .in("booking_id", bookingIds)
    .eq("status", "pending"); // Only show pending bids to customer

  if (!bids || bids.length === 0) {
    const formattedBookings = bookings.map(b => ({ ...b, truck_bids: [], lowestBid: null }));
    return { success: true, bookings: formattedBookings };
  }

  // 3. Fetch driver profiles for these bids
  const driverIds = [...new Set(bids.map(b => b.driver_id))];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, phone, truck_plate_number")
    .in("id", driverIds);

  const profileMap: Record<string, any> = {};
  profiles?.forEach(p => { profileMap[p.id] = p; });

  // 4. Merge in JavaScript
  const formattedBookings = bookings.map((booking: any) => {
    const bookingBids = bids.filter(b => b.booking_id === booking.id).map(b => ({
      ...b,
      driver_name: profileMap[b.driver_id]?.full_name || "Unknown Driver",
      driver_phone: profileMap[b.driver_id]?.phone || "N/A",
      truck_plate_number: profileMap[b.driver_id]?.truck_plate_number || "N/A"
    }));
    const lowestBid = bookingBids.length > 0 ? Math.min(...bookingBids.map(b => b.bid_amount)) : null;
    
    return { ...booking, truck_bids: bookingBids, lowestBid };
  });

  return { success: true, bookings: formattedBookings };
}

// ============================================
// 👤 CUSTOMER: ACCEPT A DRIVER'S BID (Bulletproof - NO JOINS)
// ============================================
export async function acceptTruckBid(bookingId: string, bidId: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // 1. Verify the booking belongs to this customer and is still searching
  const { data: booking, error: bookingError } = await supabase
    .from("truck_bookings")
    .select("id, status, customer_id")
    .eq("id", bookingId)
    .eq("customer_id", user.id)
    .single();

  if (bookingError || !booking) return { error: "Booking not found." };
  if (booking.status !== "driver_searching") return { error: "This booking is no longer accepting bids." };

  // 2. Get the accepted bid details
  const { data: bid, error: bidError } = await supabase
    .from("truck_bids")
    .select("driver_id, bid_amount")
    .eq("id", bidId)
    .eq("booking_id", bookingId)
    .single();

  if (bidError || !bid) return { error: "Bid not found." };

  // 3. Fetch driver profile separately (NO JOIN)
  const { data: driverProfile } = await supabase
    .from("profiles")
    .select("full_name, phone, truck_plate_number")
    .eq("id", bid.driver_id)
    .single();

  // 4. Update the booking with the chosen driver and fee
  const { error: updateError } = await supabase
    .from("truck_bookings")
    .update({
      driver_id: bid.driver_id,
      delivery_fee: bid.bid_amount,
      driver_name: driverProfile?.full_name || "Unknown Driver",
      driver_phone: driverProfile?.phone || "N/A",
      truck_plate_number: driverProfile?.truck_plate_number || "N/A",
      status: "pending_delivery_payment", // Next step: customer pays
    })
    .eq("id", bookingId);

  if (updateError) return { error: "Failed to accept bid." };

  // 5. Mark this bid as accepted, and all other pending bids for this booking as rejected
  await supabase.from("truck_bids").update({ status: "accepted" }).eq("id", bidId);
  await supabase.from("truck_bids").update({ status: "rejected" }).eq("booking_id", bookingId).neq("id", bidId);

  // 6. Notify the driver that their bid was accepted
  if (bid.driver_id) {
    await supabase.from("notifications").insert({
      user_id: bid.driver_id,
      title: "Bid Accepted! 🎉",
      message: `Your bid of ₦${bid.bid_amount.toLocaleString()} has been accepted. The customer will now proceed with payment.`,
      type: "truck_bid_accepted",
      is_read: false,
    });
  }

  return { success: true, message: "Driver selected successfully! Please proceed to payment to confirm the booking." };
}

// ============================================
// 🚛 DRIVER: GET ASSIGNED TRUCK DELIVERIES (Bulletproof Fetch)
// ============================================
export async function getDriverAssignedTruckJobs() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized", jobs: [] };

  // 1. Fetch jobs (NO JOINS)
  const { data: jobs, error } = await supabase
    .from("truck_bookings")
    .select("id, material_type, quantity, unit, pickup_location, delivery_location, status, delivery_code, created_at, customer_id")
    .eq("driver_id", user.id)
    .in("status", ["pending_delivery_payment", "driver_assigned", "in_transit", "delivered"])
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to fetch assigned jobs", jobs: [] };
  if (!jobs || jobs.length === 0) return { success: true, jobs: [] };

  // 2. Fetch customer profiles separately
  const customerIds = [...new Set(jobs.map(j => j.customer_id))];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, phone")
    .in("id", customerIds);

  const profileMap: Record<string, any> = {};
  profiles?.forEach(p => { profileMap[p.id] = p; });

  // 3. Merge in JavaScript
  const formattedJobs = jobs.map(job => ({
    ...job,
    customer_name: profileMap[job.customer_id]?.full_name || "Unknown Customer",
    customer_phone: profileMap[job.customer_id]?.phone || "N/A"
  }));

  return { success: true, jobs: formattedJobs };
}

// ============================================
// 🚛 DRIVER: CONFIRM DELIVERY WITH CODE (with customer notification)
// ============================================
export async function confirmTruckDelivery(bookingId: string, inputCode: string) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // 1. Fetch the booking to verify ownership and get the correct code
  const { data: booking, error: fetchError } = await supabase
    .from("truck_bookings")
    .select("delivery_code, status, customer_id, material_type")
    .eq("id", bookingId)
    .eq("driver_id", user.id)
    .single();

  if (fetchError || !booking) return { error: "Booking not found." };
  if (booking.status === "delivered" || booking.status === "completed") {
    return { error: "This delivery has already been confirmed." };
  }

  // 2. Verify the 4-digit code (case-insensitive, trimmed)
  if (String(booking.delivery_code).trim().toUpperCase() !== String(inputCode).trim().toUpperCase()) {
    return { error: "Invalid delivery code. Please ask the customer for the correct 4-digit code." };
  }

  // 3. Update status to delivered
  const { error: updateError } = await supabase
    .from("truck_bookings")
    .update({
      status: "delivered",
      delivered_at: new Date().toISOString(),
    })
    .eq("id", bookingId);

  if (updateError) return { error: "Failed to confirm delivery. Please try again." };

  // 4. ✅ NEW: Notify the customer that delivery is complete
  if (booking.customer_id) {
    await supabase.from("notifications").insert({
      user_id: booking.customer_id,
      title: "Delivery Completed! 🎉",
      message: `Your ${booking.material_type} delivery has been marked as completed by the driver. Please confirm receipt in your dashboard.`,
      type: "truck_delivery_complete",
      is_read: false,
    });
  }

  return { 
    success: true, 
    message: "Delivery confirmed successfully! 🎉 The customer will be notified to complete the transaction." 
  };
}