"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { TOTP, Secret } from "otpauth";

// ============================================
// 🔐 REGULAR LOGIN (Customer/Supplier/Driver/Fleet/Equipment Owner/Rental Customer/Equipment Driver)
// ============================================
export async function login(formData: FormData) {
  try {
    console.log("🔵 Login attempt started for:", formData.get("email"));
    
    const supabase = await createClient();
    const data = {
      email: formData.get("email") as string,
      password: formData.get("password") as string,
    };

    if (!data.email || !data.password) {
      return { error: "Email and password are required." };
    }

    const { error, data: authData } = await supabase.auth.signInWithPassword(data);

    if (error) {
      console.error("🔴 Auth error:", error.message);
      return { error: error.message };
    }

    if (authData.user) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (profileError) {
        console.error("🔴 Profile fetch error:", profileError);
        return { error: "Failed to verify user role. Check Supabase logs." };
      }

      const detectedRole = profile?.role || authData.user.user_metadata?.role || "customer";
      console.log("🟢 User role detected:", detectedRole);

      if (detectedRole === "admin") {
        await supabase.auth.signOut();
        return { error: "Admins must use the dedicated Admin Portal at /admin" };
      }

      const roleRoutes: Record<string, string> = {
        fleet_company: "/dashboard/fleet",
        equipment_owner: "/dashboard/equipment-owner",
        rental_customer: "/dashboard/rental-customer",
        equipment_driver: "/dashboard/equipment-driver", // ✅ ADDED: Equipment Driver route
        supplier: "/dashboard/supplier",
        driver: "/dashboard/driver",
      };

      const targetRoute = roleRoutes[detectedRole] || "/dashboard/customer";
      console.log("🟢 Returning redirect URL:", targetRoute);
      
      return { success: true, redirectUrl: targetRoute };
    }

    return { success: true, redirectUrl: "/dashboard/customer" };
  } catch (err: any) {
    // ✅ CRITICAL SAFETY NET: Catch ANY unexpected server crashes and return them safely
    console.error("🔴🔴🔴 CRITICAL LOGIN CRASH:", err);
    return { error: "A server error occurred: " + (err.message || "Unknown error") };
  }
}

// ============================================
// 📝 SIGNUP (Create New Account)
// ============================================
export async function signup(formData: FormData) {
  const supabase = await createClient();

  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const fullName = formData.get("full_name") as string;
  const role = (formData.get("role") as string) || "customer";

  if (!email || !password || !fullName) {
    return { error: "All fields are required." };
  }

  const { data: authData, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        role: role,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  redirect("/login");
}

// ============================================
// 🚪 LOGOUT (Sign Out)
// ============================================
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ============================================
// 👤 UPDATE PROFILE
// ============================================
export async function updateProfile(formData: FormData) {
  const supabase = await createClient();

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to update your profile." };
  }

  const fullName = formData.get("full_name") as string;
  const phone = formData.get("phone") as string;
  const companyName = formData.get("company_name") as string;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone: phone,
      company_name: companyName,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    console.error("❌ Profile update error:", updateError);
    return { error: "Failed to update profile. Please try again." };
  }

  return { success: true, message: "Profile updated successfully!" };
}

// ============================================
// 👑 ADMIN 2FA: INITIATE LOGIN (Step 1: Password Check & TOTP Setup/Verify)
// ============================================
export async function initiateAdminLogin(formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    return { error: "Invalid email or password." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, totp_secret") 
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError || !profile || profile.role !== "admin") {
    await supabase.auth.signOut();
    return { error: "Access denied. Admin privileges required." };
  }

  if (!profile.totp_secret) {
    const totp = new TOTP({
      issuer: "EWA Logistics",
      label: `EWA Admin (${email})`,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
    });

    const secret = totp.secret.base32;

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ totp_secret: secret })
      .eq("id", authData.user.id);

    if (updateError) {
      console.error("❌ Failed to save TOTP secret:", updateError);
      return { error: "Failed to setup 2FA. Please try again." };
    }

    return { 
      success: true, 
      requiresSetup: true, 
      secret: secret,
      qrCodeUrl: totp.toString(),
      message: "Please set up Google Authenticator"
    };
  }

  return { success: true, requires2FA: true, message: "Enter your 2FA code" };
}

// ============================================
// 🔐 ADMIN 2FA: VERIFY TOTP CODE (Step 2: Check Google Authenticator Code)
// ============================================
export async function verifyAdmin2FA(otpCode: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Session expired. Please log in again." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("totp_secret")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.totp_secret) {
    return { error: "2FA not configured. Please contact support." };
  }

  const totp = new TOTP({
    issuer: "EWA Logistics",
    label: `EWA Admin (${user.email})`,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(profile.totp_secret),
  });

  const delta = totp.validate({ token: otpCode, window: 1 });

  if (delta === null) {
    return { error: "Invalid or expired 2FA code." };
  }

  return { success: true, message: "Verification successful." };
}

// ============================================
// 🔓 UNLOCK ADMIN SESSION (Verify Password + 2FA to unlock screen)
// ============================================
export async function unlockAdminSession(formData: FormData) {
  const supabase = await createClient();
  const password = formData.get("password") as string;
  const otpCode = formData.get("otpCode") as string;

  if (!password || !otpCode) {
    return { error: "Password and 2FA code are required." };
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user || !user.email) {
    return { error: "Session expired. Please log in again." };
  }

  const { error: authError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });

  if (authError) {
    return { error: "Invalid password." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("totp_secret")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.totp_secret) {
    return { error: "2FA not configured." };
  }

  const totp = new TOTP({
    issuer: "EWA Logistics",
    label: `EWA Admin (${user.email})`,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(profile.totp_secret),
  });

  const delta = totp.validate({ token: otpCode, window: 1 });
  if (delta === null) {
    return { error: "Invalid 2FA code." };
  }

  return { success: true };
}

// ============================================
// 🔑 FORGOT PASSWORD (Send Reset Email)
// ============================================
export async function resetPassword(formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;

  if (!email) {
    return { error: "Email is required." };
  }

  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/update-password`;

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  });

  if (error) {
    console.error("❌ Reset password error:", error);
    return { error: "Failed to send reset email. Please try again." };
  }

  return { success: true };
}

// ============================================
// 🔄 UPDATE PASSWORD (After clicking email link)
// ============================================
export async function updatePassword(formData: FormData) {
  const supabase = await createClient();
  
  const newPassword = formData.get("newPassword") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  if (!newPassword || !confirmPassword) {
    return { error: "All password fields are required." };
  }

  if (newPassword !== confirmPassword) {
    return { error: "Passwords do not match." };
  }

  if (newPassword.length < 6) {
    return { error: "Password must be at least 6 characters." };
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    console.error("❌ Update password error:", error);
    return { error: "Failed to update password. Please try again." };
  }

  return { success: true };
}