"use server";

import { createClient } from "@/lib/supabase/server";

export async function initializeSecurePayment(orderData: {
  material_type: string;
  tonnage: number;
  unit: string;
  pickup_location: string;
  delivery_location: string;
  delivery_address: string;
  total_amount: number;
  customer_notes?: string;
  delivery_fee_offer?: number | null;
}) {
  const supabase = await createClient();

  // 1. Verify user is logged in
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: "You must be logged in to place an order" };
  }

  // 2. Check if profile exists
  let { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    const { error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || "Customer",
        role: user.user_metadata?.role || "customer",
      });

    if (insertError) {
      console.error("❌ Profile insert error:", insertError);
      return { error: `Failed to create user profile: ${insertError.message}` };
    }
    
    profile = { 
      full_name: user.user_metadata?.full_name || "Customer", 
      email: user.email 
    };
  } else if (profileError) {
    console.error("❌ Profile fetch error:", profileError);
    return { error: `Database error checking profile: ${profileError.message}` };
  }

  // 3. Generate unique references
  const txRef = `EWA_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const deliveryCode = Math.floor(1000 + Math.random() * 9000).toString();

  // 4. Create the order in the database
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert({
      customer_id: user.id,
      material_type: orderData.material_type,
      tonnage: orderData.tonnage,
      unit: orderData.unit,
      pickup_location: orderData.pickup_location,
      delivery_location: orderData.delivery_location,
      delivery_address: orderData.delivery_address,
      customer_notes: orderData.customer_notes,
      total_amount: orderData.total_amount,
      delivery_fee_offer: orderData.delivery_fee_offer || null,
      status: "pending_payment",
      is_paid: false,
      payment_reference: txRef,
      delivery_code: deliveryCode,
    })
    .select()
    .single();

  if (orderError) {
    console.error("❌ Order creation error:", orderError);
    return { error: `Failed to create order: ${orderError.message}` };
  }

  // 5. ✅ UPDATED: Return success WITHOUT calling Flutterwave. 
  // The frontend will now show the "Order Placed" screen with the Zenith Bank details.
  return { 
    success: true, 
    orderId: order.id,
    message: "Order placed successfully! Please complete the bank transfer to confirm your order.",
    orderDetails: {
      id: order.id,
      total_amount: order.total_amount,
      delivery_code: order.delivery_code
    }
  };
}