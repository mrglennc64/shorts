import type { SessionOptions } from "iron-session";

export type SessionData = { loggedIn?: boolean };

export const sessionOptions: SessionOptions = {
  password:
    process.env.SESSION_SECRET ??
    "dev-only-secret-change-me-dev-only-secret-change-me",
  cookieName: "shortform_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  },
};
