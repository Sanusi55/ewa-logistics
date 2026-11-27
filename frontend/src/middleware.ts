import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// ✅ Helper to map role to correct dashboard path (handles underscores vs hyphens)
const getDashboardPath = (role: string) => {
  switch (role) {
    case "admin": return "/admin";
    case "fleet_company": return "/dashboard/fleet";
    case "equipment_owner": return "/dashboard/equipment-owner";
    case "rental_customer": return "/dashboard/rental-customer";
    case "equipment_driver": return "/dashboard/equipment-driver"; // ✅ NEW
    default: return `/dashboard/${role}`; // customer, supplier, driver
  }
};

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // ✅ Rate limiting has been completely removed for smooth development.
  // (We can easily add it back to production later).

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (pathname.startsWith('/api/')) {
    return supabaseResponse;
  }

  // ✅ Public routes (no login required)
  const publicRoutes = [
    "/",
    "/login",
    "/signup",
    "/materials",
    "/equipment-rentals",
    "/truck-booking",
    "/about",
    "/delivery-code",
    "/careers",
    "/press",
    "/privacy",
    "/terms",
    "/escrow-policy",
    "/refund-policy",
    "/payment/success",
    "/payment/cancel",
    "/forgot-password",
    "/update-password",
  ];

  const isPublicRoute = publicRoutes.some(route => pathname === route) || pathname.startsWith("/blog");

  // 1. Handle Public Routes
  if (isPublicRoute) {
    if (user && (pathname === "/login" || pathname === "/signup")) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      const role = profile?.role || "customer";
      // ✅ UPDATED: Added "equipment_driver" to the allowed roles list
      const safeRole = ["admin", "customer", "supplier", "driver", "fleet_company", "equipment_owner", "rental_customer", "equipment_driver"].includes(role) ? role : "customer";

      const redirectPath = getDashboardPath(safeRole);
      return NextResponse.redirect(new URL(redirectPath, request.url));
    }
    return supabaseResponse;
  }

  // 2. NOT LOGGED IN - Redirect to login
  if (!user) {
    if (pathname === "/admin/login") {
      return supabaseResponse;
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(url);
  }

  // 3. GET USER PROFILE
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const userRole = profile?.role || "customer";
  // ✅ UPDATED: Added "equipment_driver" to the allowed roles list
  const safeRole = ["admin", "customer", "supplier", "driver", "fleet_company", "equipment_owner", "rental_customer", "equipment_driver"].includes(userRole) ? userRole : "customer";

  // 4. STRICT ADMIN ROUTES PROTECTION
  if (pathname.startsWith("/admin")) {
    if (safeRole !== "admin") {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (pathname === "/admin/login") {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return supabaseResponse;
  }

  // 5. STRICT DASHBOARD ROUTE PROTECTION & REDIRECTS
  if (pathname === "/dashboard") {
    return NextResponse.redirect(new URL(getDashboardPath(safeRole), request.url));
  }

  if (pathname.startsWith("/dashboard/supplier") && safeRole !== "supplier" && safeRole !== "admin") {
    return NextResponse.redirect(new URL("/dashboard/customer", request.url));
  }

  if (pathname.startsWith("/dashboard/driver") && safeRole !== "driver" && safeRole !== "admin") {
    return NextResponse.redirect(new URL("/dashboard/customer", request.url));
  }

  if (pathname.startsWith("/dashboard/customer") && safeRole !== "customer" && safeRole !== "admin") {
    return NextResponse.redirect(new URL(getDashboardPath(safeRole), request.url));
  }

  // ✅ Catch-all for other specific dashboard routes to ensure correct role mapping
  if (pathname.startsWith("/dashboard/") && safeRole !== "admin") {
    const expectedPath = getDashboardPath(safeRole);
    if (pathname !== expectedPath && !pathname.startsWith(expectedPath)) {
       return NextResponse.redirect(new URL(expectedPath, request.url));
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};