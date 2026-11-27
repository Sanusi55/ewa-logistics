"use server";

import { createClient } from "@/lib/supabase/server";
import { Resend } from "resend";
import crypto from "crypto";

// 🛡️ DEFENSIVE: Only initialize Resend if API key exists to prevent crashes
const resend = process.env.RESEND_API_KEY 
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

// Generate a 6-digit OTP
function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function sendOtp(action: "withdrawal" | "update_bank") {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  // Fetch user's email and full name from profiles
  const { data: profile } = await supabase
    .from("profiles")
    .select("email, full_name")
    .eq("id", user.id)
    .single();

  const userEmail = profile?.email || user.email;
  const userName = profile?.full_name || user.email?.split('@')[0] || "User";

  if (!userEmail) {
    return { error: "No email address found for this account" };
  }

  const otp = generateOtp();
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

  // Store OTP in database
  const { error } = await supabase.from("otp_sessions").insert({
    id: sessionId,
    user_id: user.id,
    otp: otp,
    action: action,
    expires_at: expiresAt,
    is_used: false,
  });

  if (error) {
    console.error("❌ Failed to create OTP session:", error);
    return { error: "Failed to create OTP session" };
  }

  // ✅ Send OTP via Email using Resend
  if (resend && userEmail) {
    try {
      const actionLabel = action === "withdrawal" ? "Withdrawal Request" : "Bank Account Update";
      
      await resend.emails.send({
        from: "EWA Logistics <onboarding@resend.dev>",
        to: [userEmail],
        subject: `🔐 Your EWA Security Code: ${otp}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
              <h1 style="color: white; margin: 0; font-size: 24px;">🔐 EWA Logistics</h1>
              <p style="color: white; margin: 10px 0 0 0; font-size: 14px;">Security Verification</p>
            </div>
            
            <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none;">
              <p style="font-size: 16px; color: #1f2937; margin-bottom: 20px;">
                Hello <strong>${userName}</strong>,
              </p>
              
              <p style="font-size: 14px; color: #4b5563; margin-bottom: 20px;">
                You requested a security verification for <strong>${actionLabel}</strong>. 
                Please use the following 6-digit code to complete your request:
              </p>
              
              <div style="background: #f3f4f6; border: 2px dashed #f97316; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
                <p style="font-size: 32px; font-weight: bold; color: #ea580c; letter-spacing: 8px; margin: 0;">
                  ${otp}
                </p>
              </div>
              
              <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; border-radius: 4px;">
                <p style="font-size: 13px; color: #92400e; margin: 0;">
                  ⚠️ <strong>Important:</strong> This code will expire in <strong>10 minutes</strong>. 
                  Do not share this code with anyone. EWA staff will never ask for your OTP.
                </p>
              </div>
              
              <p style="font-size: 13px; color: #6b7280; margin-top: 20px;">
                If you did not request this code, please ignore this email or contact our support team immediately.
              </p>
            </div>
            
            <div style="background: #f9fafb; padding: 20px; border-radius: 0 0 12px 12px; text-align: center; border: 1px solid #e5e7eb; border-top: none;">
              <p style="font-size: 12px; color: #9ca3af; margin: 0;">
                © 2024 EWA Logistics. All rights reserved.<br/>
                This is an automated security notification.
              </p>
            </div>
          </div>
        `,
      });
      
      console.log(`✅ OTP email sent to ${userEmail} for ${action}`);
    } catch (emailError) {
      console.error("⚠️ Failed to send OTP email:", emailError);
      // Fallback: Log OTP to console for testing if email fails
      console.log(`🔐 OTP for ${action}: ${otp} (Session: ${sessionId})`);
    }
  } else {
    // Fallback: Log OTP to console if Resend is not configured
    console.log(`🔐 OTP for ${action}: ${otp} (Session: ${sessionId})`);
    console.log(`📧 Email would be sent to: ${userEmail}`);
  }

  return { success: true, sessionId };
}

export async function verifyOtp(otp: string, sessionId: string | null, action: "withdrawal" | "update_bank") {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Unauthorized" };

  if (!sessionId) return { error: "Invalid session" };

  const { data: session, error } = await supabase
    .from("otp_sessions")
    .select("*")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .eq("action", action)
    .eq("is_used", false)
    .single();

  if (error || !session) return { error: "Invalid or expired OTP session" };

  if (new Date(session.expires_at) < new Date()) {
    return { error: "OTP has expired" };
  }

  if (session.otp !== otp) {
    return { error: "Invalid OTP" };
  }

  // Mark OTP as used
  await supabase.from("otp_sessions").update({ is_used: true }).eq("id", sessionId);

  return { success: true };
}