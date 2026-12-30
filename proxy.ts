import { NextResponse, type NextRequest } from "next/server";
import { accountConfig } from "./app/auth/config";
import { isPlatformOwner } from "./app/auth/platform-owner";
import { usebydevAuth, workspaceDatabase } from "./app/auth/server";

const privateHeaders = { "Cache-Control": "private, no-store" };

// Next.js 16 page middleware. APIs enforce their own permissions independently.
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const site = accountConfig();
  const homepage = pathname === "/";
  const publicPage = () => NextResponse.next({ headers: privateHeaders });
  // Old bookmarks can point at the sign-in screen that used to be the entry page.
  // Account callbacks and links with a return destination still need the full form.
  if (pathname === "/login") {
    const signedOut = searchParams.size === 1 && searchParams.get("signedOut") === "1";
    if (!site || (searchParams.size && !signedOut)) return publicPage();
    return NextResponse.redirect(new URL(signedOut ? "/?signedOut=1" : "/", site.baseURL), {
      status: 307, headers: privateHeaders,
    });
  }
  const unavailable = () => homepage ? publicPage() : new NextResponse("Sign-in is temporarily unavailable. Please try again.", {
    status: 503, headers: { ...privateHeaders, "Retry-After": "30" },
  });
  if (!site) return unavailable();
  try {
    const auth = await usebydevAuth();
    if (!auth) return unavailable();
    const session = await auth.api.getSession({
      headers: request.headers, query: { disableCookieCache: true, disableRefresh: true },
    });
    if (homepage) {
      if (!session?.user.emailVerified) return publicPage();
      return NextResponse.redirect(new URL("/build", site.baseURL), { status: 307, headers: privateHeaders });
    }
    if (!session && pathname === "/build") {
      return NextResponse.redirect(new URL("/", site.baseURL), { status: 307, headers: privateHeaders });
    }
    if (!session?.user.emailVerified) {
      const login = new URL(session ? "/verify-email" : "/login", site.baseURL);
      const destination = new URL(pathname, site.baseURL);
      // Only navigation context can survive a login, never arbitrary query strings.
      for (const key of ["provider", "ticket", "section", "project", "source"]) {
        const value = searchParams.get(key);
        if (value && /^[a-zA-Z0-9_-]{1,100}$/.test(value)) destination.searchParams.set(key, value);
      }
      if (pathname !== "/build") login.searchParams.set("next", destination.pathname + destination.search);
      return NextResponse.redirect(login, { status: 307, headers: privateHeaders });
    }
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      const db = await workspaceDatabase();
      if (!db || !isPlatformOwner(db, session.user.id)) {
        return new NextResponse("Page unavailable.", { status: 404, headers: privateHeaders });
      }
    }
    return NextResponse.next({ headers: privateHeaders });
  } catch {
    return unavailable();
  }
}

export const config = {
  matcher: ["/", "/login", "/build/:path*", "/projects/:path*", "/settings/:path*", "/admin/:path*", "/change-password", "/change-email"],
};
