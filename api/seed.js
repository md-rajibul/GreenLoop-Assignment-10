import { auth, users, catalog } from "./db.js";
import { ObjectId } from "mongodb";
import mongoose from "mongoose";
for (const role of ["admin", "operator", "customer"]) {
  const prefix = role.toUpperCase(),
    email = process.env[prefix + "_EMAIL"]?.trim().toLowerCase(),
    password = process.env[prefix + "_PASSWORD"];
  if (!email && role !== "admin") continue;
  if (!email || !password || password.length < 12)
    throw Error("Set " + prefix + "_EMAIL and a 12+ character password.");
  const existing = await users.findOne({ email });
  if (existing) {
    if (existing.role !== role)
      throw Error("Existing account has a different role. Choose a new email.");
    continue;
  }
  const result = await auth.api.signUpEmail({
    body: {
      name: "GreenLoop " + prefix,
      email,
      password,
      phone: "Demo account",
    },
  });
  await users.updateOne(
    { _id: new ObjectId(result.user.id), email: result.user.email },
    { $set: { role, active: true } },
  );
}
const rows = [
  ...[
    [
      "Paper",
      "Dry newspapers, notebooks and cardboard",
      "Newspapers, cartons",
      400,
      "paper",
    ],
    [
      "Plastic",
      "Clean, empty rigid plastic containers",
      "PET bottles, food tubs",
      600,
      "plastic",
    ],
    [
      "Metal",
      "Rinsed metal packaging and scrap",
      "Aluminium cans, steel tins",
      800,
      "metal",
    ],
    ["Glass", "Clean glass bottles and jars", "Bottles, jars", 500, "glass"],
  ].map(([name, description, examples, price, icon]) => ({
    kind: "categories",
    name,
    description,
    examples,
    price,
    image: "/materials/" + icon + ".svg",
  })),
  {
    kind: "areas",
    name: "Barishal Sadar",
    district: "Barishal",
    description: "Central service area",
  },
  {
    kind: "centers",
    name: "Central sorting station",
    description: "Demo sorting destination",
  },
];
for (const row of rows)
  await catalog.updateOne(
    { kind: row.kind, name: row.name },
    { $setOnInsert: { ...row, active: true } },
    { upsert: true },
  );
console.log("Setup complete. Sign in using the accounts configured in .env.");
await mongoose.disconnect();
