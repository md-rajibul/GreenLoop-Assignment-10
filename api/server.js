import express from "express";
import { toNodeHandler } from "better-auth/node";
import { ObjectId } from "mongodb";
import { createLocalJWKSet, jwtVerify } from "jose";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import multer from "multer";
import { v2 as cloud } from "cloudinary";
import Stripe from "stripe";
import {
  db,
  auth,
  users,
  jobs,
  catalog,
  payments,
  alerts,
  transaction,
  origin,
} from "./db.js";
import { demand, grams, fee, split, early, nextDate } from "./rules.js";
const app = express(),
  stripe = process.env.STRIPE_SECRET_KEY
    ? new Stripe(process.env.STRIPE_SECRET_KEY)
    : null;
const id = (s) => {
  demand(
    typeof s === "string" && /^[a-f\d]{24}$/i.test(s),
    "Invalid record ID.",
  );
  return new ObjectId(s);
};
const str = (v, max = 300) => z.string().trim().min(1).max(max).parse(v);
const optional = (v) => (v ? str(v, 2000) : "");
function role(r, ...allowed) {
  demand(allowed.includes(r.user.role), "Access denied.", 403);
}
const owner = (u) =>
  u.role === "admin"
    ? {}
    : u.role === "operator"
      ? { operator: String(u._id) }
      : { customer: String(u._id) };
const visible = { name: 1, email: 1, phone: 1, image: 1, role: 1, active: 1 };
async function event(job, status, session, more = []) {
  const recipients = [
    ...new Set([job.customer, job.operator, ...more].filter(Boolean)),
  ];
  if (recipients.length)
    await alerts.insertMany(
      recipients.map((recipient) => ({
        recipient,
        number: job.number,
        job: String(job._id),
        status,
        at: new Date(),
      })),
      { session },
    );
}
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (r, res) => {
    demand(
      stripe && process.env.STRIPE_WEBHOOK_SECRET,
      "Payment gateway unavailable.",
      503,
    );
    let e;
    try {
      e = stripe.webhooks.constructEvent(
        r.body,
        r.headers["stripe-signature"],
        process.env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw Object.assign(Error("Invalid webhook signature."), { status: 400 });
    }
    const obj = e.data.object;
    if (
      e.type === "payment_intent.payment_failed" &&
      obj.metadata?.greenloopAttempt
    ) {
      await transaction(async (session) => {
        const failed = await payments.findOne(
          { attempt: obj.metadata.greenloopAttempt },
          { session },
        );
        demand(failed, "Payment setup pending.", 503);
        if (failed.state !== "PAID") {
          await payments.updateOne(
            { _id: failed._id },
            { $set: { state: "FAILED" } },
            { session },
          );
          await jobs.updateOne(
            {
              _id: id(failed.job),
              attempt: failed.attempt,
              status: "AWAITING_PAYMENT",
            },
            { $set: { payment: "FAILED" } },
            { session },
          );
        }
      });
    }
    if (
      [
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
        "checkout.session.expired",
        "checkout.session.async_payment_failed",
      ].includes(e.type) && obj.metadata?.platform === "greenloop"
    ) {
      await transaction(async (session) => {
        const p = await payments.findOne({ session: obj.id }, { session });
        demand(p, "Payment setup pending. Retry delivery.", 503);
        if (p.state === "PAID") return;
        const job = await jobs.findOne({ _id: id(p.job) }, { session });
        demand(
          obj.client_reference_id === p.job &&
            obj.currency === "bdt" &&
            obj.amount_total === job.final &&
            p.amount === job.final,
          "Payment details mismatch.",
        );
        if (obj.payment_status === "paid") {
          demand(
            job.status === "AWAITING_PAYMENT",
            "Unexpected collection status.",
            409,
          );
          await payments.updateOne(
            { _id: p._id },
            {
              $set: {
                state: "PAID",
                transaction: obj.payment_intent,
                paidAt: new Date(),
              },
            },
            { session },
          );
          await jobs.updateOne(
            { _id: job._id },
            {
              $set: { status: "PAID", payment: "PAID" },
              $push: { timeline: { status: "PAID", at: new Date() } },
            },
            { session },
          );
          await event(job, "PAID", session);
        } else if (e.type.endsWith("expired") || e.type.endsWith("failed")) {
          await payments.updateOne(
            { _id: p._id },
            { $set: { state: "FAILED" } },
            { session },
          );
          await jobs.updateOne(
            { _id: job._id, attempt: p.attempt, status: "AWAITING_PAYMENT" },
            { $set: { payment: "FAILED" }, $unset: { attempt: "" } },
            { session },
          );
        }
      });
    }
    res.json({ received: true });
  },
);
app.all("/api/auth/{*any}", toNodeHandler(auth));
app.use(express.json({ limit: "150kb" }));
app.get("/", (_, res) => res.json({ service: "GreenLoop collection API", health: "/api/health" }));
app.get("/api/health", (_, res) => res.json({ ready: true }));
const kinds = ["categories", "areas", "centers"];
app.get("/api/catalog/:kind", async (r, res) => {
  demand(kinds.includes(r.params.kind), "Unknown catalog.");
  res.json(
    await catalog
      .find({ kind: r.params.kind, active: true })
      .sort({ name: 1 })
      .toArray(),
  );
});
app.use("/api", async (r, res, next) => {
  const token = (r.headers.authorization || "").match(/^Bearer (.+)$/)?.[1];
  demand(token, "Please sign in.", 401);
  let sub;
  try {
    const keys = await auth.api.getJwks();
    ({
      payload: { sub },
    } = await jwtVerify(token, createLocalJWKSet(keys), {
      issuer: origin,
      audience: origin,
    }));
  } catch {
    demand(false, "Session expired. Sign in again.", 401);
  }
  r.user = await users.findOne(
    { _id: id(sub), active: { $ne: false } },
    { projection: visible },
  );
  demand(r.user, "Account disabled.", 403);
  next();
});
app.get("/api/me", (r, res) => res.json(r.user));
app.patch("/api/me", async (r, res) => {
  const fields = { name: str(r.body.name), phone: str(r.body.phone, 35) };
  if (r.body.image) fields.image = imageUrl(r.body.image);
  await users.updateOne({ _id: r.user._id }, { $set: fields });
  res.json(fields);
});
app.get("/api/notifications", async (r, res) =>
  res.json(
    await alerts
      .find({ recipient: String(r.user._id) })
      .sort({ at: -1 })
      .limit(100)
      .toArray(),
  ),
);
function imageUrl(v) {
  return z
    .string()
    .url()
    .regex(/^https:\/\//)
    .parse(v);
}
app.post(
  "/api/upload",
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  }).single("image"),
  async (r, res) => {
    const buf = r.file?.buffer;
    demand(buf, "Choose an image.");
    const ok =
      buf.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
      buf.subarray(0, 3).toString("hex") === "ffd8ff" ||
      (buf.toString("ascii", 0, 4) === "RIFF" &&
        buf.toString("ascii", 8, 12) === "WEBP");
    demand(ok, "Use a PNG, JPEG or WebP image.");
    demand(process.env.CLOUDINARY_URL, "Image hosting is not configured.", 503);
    const result = await new Promise((resolve, reject) =>
      cloud.uploader
        .upload_stream(
          {
            folder: "greenloop",
            resource_type: "image",
            allowed_formats: ["png", "jpg", "jpeg", "webp"],
          },
          (e, v) => (e ? reject(e) : resolve(v)),
        )
        .end(buf),
    );
    res.json({ url: result.secure_url });
  },
);
app.use("/api/admin", (r, res, next) => {
  role(r, "admin");
  next();
});
app.get("/api/admin/catalog/:kind", async (r, res) =>
  res.json(
    await catalog.find({ kind: r.params.kind }).sort({ name: 1 }).toArray(),
  ),
);
app.post("/api/admin/catalog/:kind", async (r, res) => {
  const kind = r.params.kind,
    b = r.body;
  demand(kinds.includes(kind), "Unknown catalog.");
  const data = {
    kind,
    name: str(b.name),
    description: str(b.description, 2000),
    active: z.boolean().parse(b.active),
  };
  if (kind === "categories") {
    const existing = b._id && (await catalog.findOne({ _id: id(b._id), kind }));
    Object.assign(data, {
      examples: str(b.examples),
      image:
        existing && existing.image === b.image ? b.image : imageUrl(b.image),
      price: z.number().int().positive().max(1000000).parse(b.price),
    });
  }
  if (kind === "areas") data.district = str(b.district);
  if (b._id) {
    const upd = await catalog.updateOne(
      { _id: id(b._id), kind },
      { $set: data },
    );
    demand(upd.matchedCount, "Record missing.", 404);
  } else await catalog.insertOne(data);
  res.json({ ok: true });
});
app.delete("/api/admin/catalog/:kind/:id", async (r, res) => {
  const _id = id(r.params.id);
  await transaction(async (session) => {
    const filter = {
      categories: "items.category",
      areas: "area",
      centers: "items.center",
    }[r.params.kind];
    demand(filter, "Unknown catalog.");
    if (await jobs.findOne({ [filter]: String(_id) }, { session }))
      await catalog.updateOne(
        { _id },
        { $set: { active: false } },
        { session },
      );
    else await catalog.deleteOne({ _id, kind: r.params.kind }, { session });
  });
  res.json({ ok: true });
});
app.get("/api/admin/operators", async (r, res) => {
  const operators = await users
    .find({ role: "operator" }, { projection: visible })
    .sort({ name: 1 })
    .toArray();
  const stats = await jobs
    .aggregate([
      { $match: { operator: { $type: "string" } } },
      {
        $group: {
          _id: "$operator",
          assigned: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
          },
        },
      },
    ])
    .toArray();
  const counts = new Map(stats.map((row) => [row._id, row]));
  res.json(
    operators.map((op) => ({
      ...op,
      assigned: counts.get(String(op._id))?.assigned || 0,
      completed: counts.get(String(op._id))?.completed || 0,
    })),
  );
});
app.post("/api/admin/operators", async (r, res) => {
  const b = r.body,
    name = str(b.name),
    phone = str(b.phone, 35);
  if (b._id)
    await users.updateOne(
      { _id: id(b._id), role: "operator" },
      { $set: { name, phone, active: z.boolean().parse(b.active) } },
    );
  else {
    const email = z.email().parse(b.email).toLowerCase(),
      password = z.string().min(10).max(128).parse(b.password);
    demand(
      !(await users.findOne({ email })),
      "Email is already registered.",
      409,
    );
    const result = await auth.api.signUpEmail({
      body: { email, password, name, phone },
    });
    const promoted = await users.updateOne(
      { _id: id(result.user.id), email },
      { $set: { role: "operator", active: b.active !== false } },
    );
    demand(promoted.matchedCount, "Account creation failed.", 409);
  }
  res.json({ ok: true });
});
app.delete("/api/admin/operators/:id", async (r, res) => {
  const _id = id(r.params.id);
  await transaction(async (session) => {
    demand(
      await users.findOne({ _id, role: "operator" }, { session }),
      "Operator not found.",
      404,
    );
    if (
      await jobs.findOne(
        { $or: [{ operator: String(_id) }, { operatorHistory: String(_id) }] },
        { session },
      )
    )
      await users.updateOne({ _id }, { $set: { active: false } }, { session });
    else {
      for (const name of ["session", "account"])
        await db
          .collection(name)
          .deleteMany({ userId: { $in: [_id, String(_id)] } }, { session });
      await users.deleteOne({ _id }, { session });
    }
  });
  res.json({ ok: true });
});
const slots = ["09:00–12:00", "12:00–15:00", "15:00–18:00"];
const slot = (s) => z.enum(slots).parse(s);
async function activeRecord(kind, key, session) {
  const record = await catalog.findOneAndUpdate(
    { _id: id(key), kind, active: true },
    { $inc: { uses: 1 } },
    { session, returnDocument: "after" },
  );
  demand(record, "That option is no longer active.");
  return record;
}
app.post("/api/requests", async (r, res) => {
  role(r, "customer");
  const b = r.body,
    customer = String(r.user._id);
  const items = z
    .array(
      z.object({
        category: z.string(),
        kg: z.number(),
        description: z.string().optional(),
        image: z.string().optional(),
      }),
    )
    .min(1)
    .max(30)
    .parse(b.items);
  demand(
    new Set(items.map((i) => i.category)).size === items.length,
    "Duplicate category.",
  );
  const submission = z.uuid().parse(b.submission);
  const row = await transaction(async (session) => {
    const prior = await jobs.findOne({ customer, submission }, { session });
    if (prior) return prior;
    const area = await activeRecord("areas", b.area, session),
      lines = [];
    for (const i of items) {
      const cat = await activeRecord("categories", i.category, session);
      lines.push({
        category: i.category,
        name: cat.name,
        price: cat.price,
        estimated: grams(i.kg),
        description: optional(i.description),
        image: i.image ? imageUrl(i.image) : "",
        processing: "PENDING",
      });
    }
    const at = new Date(),
      job = {
        _id: new ObjectId(),
        submission,
        number: "GL-" + randomUUID().slice(0, 8).toUpperCase(),
        customer,
        customerName: r.user.name,
        address: str(b.address),
        area: b.area,
        areaName: area.name,
        day: nextDate(b.day),
        slot: slot(b.slot),
        instructions: optional(b.instructions),
        items: lines,
        estimate: fee(lines, "estimated"),
        created: at,
        status: "REQUESTED",
        payment: "UNPAID",
        timeline: [{ status: "REQUESTED", at }],
      };
    await jobs.insertOne(job, { session });
    const admins = await users
      .find({ role: "admin", active: { $ne: false } }, { session })
      .toArray();
    await event(
      job,
      "REQUESTED",
      session,
      admins.map((a) => String(a._id)),
    );
    return job;
  });
  res.status(201).json(row);
});
app.get("/api/requests", async (r, res) => {
  const q = r.query,
    filter = owner(r.user);
  if (q.status) filter.status = str(q.status);
  if (q.payment) filter.payment = str(q.payment);
  if (q.operator && r.user.role === "admin") filter.operator = str(q.operator);
  if (q.search) {
    const escaped = str(q.search, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = ["number", "customerName"].map((k) => ({
      [k]: { $regex: escaped, $options: "i" },
    }));
  }
  const page = Math.max(1, Math.min(100000, Number.parseInt(q.page) || 1));
  const [rows, total] = await Promise.all([
    jobs
      .find(filter)
      .sort({ created: q.sort === "oldest" ? 1 : -1, _id: 1 })
      .skip((page - 1) * 10)
      .limit(10)
      .toArray(),
    jobs.countDocuments(filter),
  ]);
  res.json({ rows, total, page });
});
app.get("/api/requests/:id", async (r, res) => {
  const job = await jobs.findOne({ _id: id(r.params.id), ...owner(r.user) });
  demand(job, "Request not found.", 404);
  res.json(job);
});
app.post("/api/requests/:id/action", async (r, res) => {
  const b = r.body;
  await transaction(async (session) => {
    const job = await jobs.findOne(
      { _id: id(r.params.id), ...owner(r.user) },
      { session },
    );
    demand(job, "Request not found.", 404);
    const set = {},
      at = new Date();
    const requireState = (...states) =>
      demand(
        states.includes(job.status),
        "Request has changed. Refresh and try again.",
        409,
      );
    switch (b.action) {
      case "approve":
      case "reassign": {
        role(r, "admin");
        if (b.action === "approve") requireState("REQUESTED");
        else requireState("APPROVED", "SCHEDULED");
        const op = await users.findOneAndUpdate(
          { _id: id(b.operator), role: "operator", active: { $ne: false } },
          { $inc: { assignments: 1 } },
          { session, returnDocument: "after" },
        );
        demand(op, "Choose an active operator.");
        Object.assign(set, {
          operator: String(op._id),
          operatorHistory: [
            ...new Set([...(job.operatorHistory || []), String(op._id)]),
          ],
          operatorName: op.name,
          status: "APPROVED",
          scheduledDay: null,
          scheduledSlot: null,
        });
        break;
      }
      case "reject":
        role(r, "admin");
        requireState(...early);
        Object.assign(set, { status: "REJECTED", reason: str(b.reason) });
        break;
      case "cancel":
        role(r, "admin", "customer");
        requireState(...early);
        set.status = "CANCELLED";
        break;
      case "schedule":
        role(r, "operator");
        requireState("APPROVED");
        Object.assign(set, {
          status: "SCHEDULED",
          scheduledDay: nextDate(b.day),
          scheduledSlot: slot(b.slot),
        });
        break;
      case "collect":
        role(r, "operator");
        requireState("SCHEDULED");
        set.items = job.items.map((i) => ({
          ...i,
          actual: grams(b.weights?.[i.category], true),
        }));
        demand(
          set.items.some((i) => i.actual > 0),
          "Enter the collected weight.",
        );
        Object.assign(set, {
          status: "COLLECTED",
          collectedAt: at,
          notes: optional(b.notes),
          proof: b.proof ? imageUrl(b.proof) : "",
          final: fee(set.items, "actual"),
        });
        break;
      case "invoice":
        role(r, "operator");
        requireState("COLLECTED");
        set.status = "AWAITING_PAYMENT";
        break;
      case "process": {
        role(r, "operator");
        requireState("PAID");
        demand(job.payment === "PAID", "Payment verification required.");
        const part = job.items.find((i) => i.category === b.category);
        demand(
          part && part.processing === "PENDING",
          "Category already processed or missing.",
        );
        const center = b.center
          ? await activeRecord("centers", b.center, session)
          : null;
        Object.assign(part, split(part.actual, b.recycled, b.residual), {
          center: b.center || null,
          centerName: center?.name || "",
          processing: "PROCESSED",
          processingNotes: optional(b.notes),
        });
        set.items = job.items;
        break;
      }
      case "complete":
        role(r, "operator");
        requireState("PAID");
        demand(
          job.items.every((i) => i.processing === "PROCESSED"),
          "Process every category first.",
        );
        set.status = "COMPLETED";
        break;
      default:
        demand(false, "Unknown action.");
    }
    const update = { $set: set };
    if (set.status) update.$push = { timeline: { status: set.status, at } };
    await jobs.updateOne({ _id: job._id }, update, { session });
    if (set.status) await event({ ...job, ...set }, set.status, session);
  });
  res.json({ ok: true });
});
app.post("/api/requests/:id/checkout", async (r, res) => {
  role(r, "customer");
  demand(stripe, "Stripe is not configured.", 503);
  const query = {
    _id: id(r.params.id),
    ...owner(r.user),
    status: "AWAITING_PAYMENT",
  };
  let job = await jobs.findOneAndUpdate(
    { ...query, attempt: { $exists: false } },
    { $set: { attempt: randomUUID(), payment: "PENDING" } },
    { returnDocument: "after" },
  );
  job ||= await jobs.findOne(query);
  demand(job, "Request is not awaiting payment.", 409);
  const key = String(job._id),
    back = origin + "/dashboard/requests/" + key;
  const previous = await payments.findOne({ attempt: job.attempt });
  let session = previous
    ? await stripe.checkout.sessions.retrieve(previous.session)
    : await stripe.checkout.sessions.create(
        {
          mode: "payment",
          metadata: { platform: "greenloop" },
          payment_method_types: ["card"],
          client_reference_id: key,
          payment_intent_data: { metadata: { greenloopAttempt: job.attempt } },
          line_items: [
            {
              price_data: {
                currency: "bdt",
                unit_amount: job.final,
                product_data: { name: "Waste collection " + job.number },
              },
              quantity: 1,
            },
          ],
          success_url: back + "?checkout=returned",
          cancel_url: back + "?checkout=cancelled",
        },
        { idempotencyKey: job.attempt },
      );
  if (!previous)
    await payments.updateOne(
      { session: session.id },
      {
        $setOnInsert: {
          attempt: job.attempt,
          job: key,
          customer: job.customer,
          number: job.number,
          state: "PENDING",
          amount: job.final,
          method: "Stripe card",
          at: new Date(),
        },
      },
      { upsert: true },
    );
  if (session.status === "expired") {
    await transaction(async (s) => {
      await payments.updateOne(
        { session: session.id, state: "PENDING" },
        { $set: { state: "FAILED" } },
        { session: s },
      );
      await jobs.updateOne(
        { ...query, attempt: job.attempt },
        { $unset: { attempt: "" }, $set: { payment: "FAILED" } },
        { session: s },
      );
    });
    demand(false, "Checkout expired. Click Pay again.", 409);
  }
  demand(
    session.url && session.status === "open",
    "Waiting for payment confirmation. Refresh shortly.",
    409,
  );
  res.json({ url: session.url });
});
app.get("/api/payments", async (r, res) => {
  role(r, "customer");
  res.json(
    await payments
      .find({ customer: String(r.user._id) })
      .sort({ at: -1 })
      .toArray(),
  );
});
app.get("/api/stats", async (r, res) => {
  const scope = owner(r.user);
  const group = (key, values) => ({ $group: { _id: key, ...values } });
  const sum = { $sum: 1 },
    wt = { $sum: "$items.actual" },
    recycled = { $sum: "$items.recycled" },
    residual = { $sum: "$items.residual" };
  const month = {
    $dateToString: {
      format: "%Y-%m",
      date: "$created",
      timezone: "Asia/Dhaka",
    },
  };
  const [data] = await jobs
    .aggregate([
      { $match: scope },
      {
        $facet: {
          status: [group("$status", { count: sum })],
          months: [group(month, { count: sum }), { $sort: { _id: 1 } }],
          monthlyWeight: [
            { $match: { collectedAt: { $type: "date" } } },
            { $unwind: "$items" },
            group(
              {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$collectedAt",
                  timezone: "Asia/Dhaka",
                },
              },
              { grams: wt },
            ),
            { $sort: { _id: 1 } },
          ],
          categories: [
            { $unwind: "$items" },
            group("$items.name", { grams: wt, recycled, residual }),
          ],
          areas: [group("$areaName", { count: sum })],
          centers: [
            { $unwind: "$items" },
            { $match: { "items.centerName": { $nin: ["", null] } } },
            group("$items.centerName", { recycled }),
          ],
        },
      },
    ])
    .toArray();
  const payFilter =
    r.user.role === "customer" ? { customer: String(r.user._id) } : {};
  data.revenue =
    r.user.role === "operator"
      ? []
      : await payments
          .aggregate([
            { $match: { ...payFilter, state: "PAID" } },
            group(
              {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$paidAt",
                  timezone: "Asia/Dhaka",
                },
              },
              { amount: { $sum: "$amount" } },
            ),
            { $sort: { _id: 1 } },
          ])
          .toArray();
  if (r.user.role === "admin") {
    data.customers = await users.countDocuments({ role: "customer" });
    data.operators = await users.countDocuments({ role: "operator" });
  }
  res.json(data);
});
app.post("/api/assistant", async (r, res) => {
  role(r, "customer");
  demand(
    process.env.GEMINI_API_KEY,
    "Recycling assistant is not configured.",
    503,
  );
  const messages = z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().min(1).max(4000),
      }),
    )
    .min(1)
    .max(16)
    .parse(r.body.messages);
  const cats = await catalog
    .find(
      { kind: "categories", active: true },
      { projection: { name: 1, examples: 1 } },
    )
    .toArray();
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const result = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text:
                "You are the GreenLoop recycling guide. Answer questions on sorting, recycling, reduction and pickup only. Respond in the user’s language. Accepted categories: " +
                JSON.stringify(cats) +
                ". Customers request pickup, admin assigns it, operator schedules and weighs it, customer pays, operator sorts. Never claim access to private records, payments or statistics or invent them.",
            },
          ],
        },
        contents: messages.map((m) => ({
          role: m.role,
          parts: [{ text: m.text }],
        })),
      }),
      signal: AbortSignal.timeout(25000),
    },
  );
  demand(result.ok, "Assistant is unavailable. Try again later.", 503);
  const data = await result.json(),
    reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("");
  demand(reply, "Please rephrase the question.", 502);
  res.json({ reply });
});
app.use("/api", (r, res) =>
  res.status(404).json({ error: "Endpoint not found." }),
);
app.use((e, r, res, next) => {
  const code =
    e instanceof z.ZodError
      ? 400
      : e.code === 11000
        ? 409
        : e.code === "LIMIT_FILE_SIZE"
          ? 413
          : Number(e.status) || 500;
  if (code >= 500) console.error(e.name, e.code || "");
  res
    .status(code >= 400 && code <= 599 ? code : 500)
    .json({
      error:
        e instanceof z.ZodError
          ? "Check the required fields."
          : e.code === 11000
            ? "This record already exists."
            : code >= 500
              ? "Service unavailable. Check server configuration or try again."
              : e.message,
    });
});
app.listen(Number(process.env.PORT) || 4000, () =>
  console.log("GreenLoop API ready"),
);
