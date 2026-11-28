import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { sessionKind } from "@/lib/auth/identity";
import { allowedOrigins, isMutating, isSameOrigin } from "@/lib/security/origin";

/**
 * Coarse, optimistic guard. It is NOT the security boundary: every page and route
 * handler re-checks the session, role and MFA through lib/auth/session.ts, and the
 * database enforces Row Level Security underneath.
 *
 * Here: (1) CSRF origin check on mutating /api requests, (2) refresh the session
 * cookies, (3) keep students out of /admin and admins out of /student areas.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && isMutating(request.method)) {
    const ok = isSameOrigin(request.headers, allowedOrigins(process.env, request.headers.get("host")));
    if (!ok) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let response = NextResponse.next({ request });
  let kind: "student" | "admin" | null = null;

  if (url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, { ...options, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" }));
        },
      },
    });
    const { data: { user } } = await supabase.auth.getUser();
    kind = sessionKind(user);
    if (!user) kind = null;
  }

  const inAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const adminPublic = pathname === "/admin/login";
  const inStudent = pathname === "/student" || pathname.startsWith("/student/");
  const apiAdmin = pathname.startsWith("/api/admin/");
  const apiStudent = pathname.startsWith("/api/student/");

  if (apiAdmin || apiStudent) {
    if (!kind) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    if ((apiAdmin && kind !== "admin") || (apiStudent && kind !== "student")) {
      return NextResponse.json({ error: "You do not have permission to do this." }, { status: 403 });
    }
  }

  if (inAdmin && !adminPublic && kind !== "admin") {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  if (inStudent && kind !== "student") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
