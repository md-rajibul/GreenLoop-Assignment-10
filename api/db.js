import mongoose from "mongoose";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
if (
  !process.env.MONGODB_URI ||
  !process.env.APP_URL ||
  (process.env.BETTER_AUTH_SECRET || "").length < 32
)
  throw Error(
    "Configure MONGODB_URI, APP_URL and a random BETTER_AUTH_SECRET (32+ characters).",
  );
await mongoose.connect(process.env.MONGODB_URI);
export const db = mongoose.connection.db;
export const client = mongoose.connection.getClient();
export const origin = new URL(process.env.APP_URL).origin;
export const auth = betterAuth({
  baseURL: origin,
  secret: process.env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db, { client }),
  trustedOrigins: [origin],
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  user: {
    additionalFields: {
      phone: { type: "string", required: false },
      role: { type: "string", input: false, defaultValue: "customer" },
      active: { type: "boolean", input: false, defaultValue: true },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (
        ctx.path === "/sign-up/email" &&
        (typeof ctx.body?.phone !== "string" ||
          !ctx.body.phone.trim() ||
          ctx.body.phone.length > 35)
      )
        throw new APIError("BAD_REQUEST", { message: "Enter a phone number." });
    }),
  },
  socialProviders: process.env.GOOGLE_CLIENT_ID
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {},
  plugins: [
    jwt({ jwt: { issuer: origin, audience: origin, expirationTime: "10m" } }),
  ],
});
export const users = db.collection("user"),
  jobs = db.collection("requests"),
  catalog = db.collection("catalog"),
  payments = db.collection("payments"),
  alerts = db.collection("notifications");
await Promise.all([
  users.createIndex({ email: 1 }, { unique: true, name: "user_email_uidx" }),
  db.collection("session").createIndex({ token: 1 }, { unique: true, name: "session_token_uidx" }),
  jobs.createIndex(
    { customer: 1, submission: 1 },
    {
      unique: true,
      partialFilterExpression: { submission: { $type: "string" } },
    },
  ),
  jobs.createIndex({ number: 1 }, { unique: true }),
  jobs.createIndex({ customer: 1, created: -1 }),
  jobs.createIndex({ operator: 1, created: -1 }),
  payments.createIndex({ session: 1 }, { unique: true }),
  payments.createIndex(
    { job: 1 },
    { unique: true, partialFilterExpression: { state: "PAID" } },
  ),
  catalog.createIndex({ kind: 1, name: 1 }, { unique: true }),
  alerts.createIndex({ recipient: 1, at: -1 }),
]);
export function transaction(fn) {
  return client.withSession((s) => s.withTransaction(() => fn(s)));
}
