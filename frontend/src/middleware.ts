import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";

type SessionResponse = {
  required: boolean;
  username: string | null;
};

export async function middleware(request: NextRequest) {
  const cookie = request.headers.get("cookie") ?? "";

  let session: SessionResponse;
  try {
    const res = await fetch(`${API_INTERNAL_URL}/auth/session`, {
      headers: { cookie },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    session = (await res.json()) as SessionResponse;
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!session.required) {
    return NextResponse.next();
  }
  if (session.username !== null) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: [
    "/((?!login|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
