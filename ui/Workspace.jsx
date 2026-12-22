"use client";
import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  LayoutDashboard,
  List,
  MapPin,
  Users,
  Package,
  Recycle,
  Wallet,
  UserRound,
  Bell,
  MessageCircle,
  Truck,
  Layers,
} from "lucide-react";
import { api, home, base, label, money, kg, states } from "./client";
import {
  Resource,
  Form,
  Field,
  Select,
  Pickup,
  Manage,
  Pager,
  Detail,
} from "./forms";
import { Upload, Notice } from "./Site";
import { createAuthClient } from "better-auth/react";
const pages = {
  customer: ["request-pickup", "requests", "payments", "assistant"],
  operator: ["requests", "recycling"],
  admin: ["requests", "categories", "operators", "areas", "centers"],
};
const nav = {
  "request-pickup": ["Request pickup", Truck],
  requests: ["Collection requests", List],
  categories: ["Waste categories", Layers],
  operators: ["Operators", Users],
  areas: ["Service areas", MapPin],
  centers: ["Recycling centers", Recycle],
  payments: ["Payment history", Wallet],
  recycling: ["Recycling queue", Recycle],
  assistant: ["Recycling assistant", MessageCircle],
  profile: ["My profile", UserRound],
  notifications: ["Notifications", Bell],
};
function Chart({ title, data, field, format = (x) => x }) {
  return (
    <div className="chart">
      <h3>{title}</h3>
      {data.length ? (
        <ResponsiveContainer width="100%" height={190}>
          <BarChart
            data={data}
            margin={{ left: 0, right: 12, top: 10, bottom: 0 }}
          >
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="_id" tick={{ fontSize: 10 }} />
            <YAxis width={42} tick={{ fontSize: 10 }} tickFormatter={format} />
            <Tooltip formatter={format} />
            <Bar dataKey={field} fill="#427857" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <p>No records yet.</p>
      )}
    </div>
  );
}
function Overview({ user }) {
  return (
    <Resource url="stats">
      {(s) => {
        const val = (key) => s.status.find((a) => a._id === key)?.count || 0,
          total = s.status.reduce((a, b) => a + b.count, 0),
          weight = (f) => s.categories.reduce((a, b) => a + b[f], 0);
        const cards = [
          ["Total requests", total],
          [
            user.role === "operator" ? "New assignments" : "Pending requests",
            val(user.role === "operator" ? "APPROVED" : "REQUESTED"),
          ],
          ["Scheduled pickups", val("SCHEDULED")],
          ["Completed collections", val("COMPLETED")],
          ["Collected waste", kg(weight("grams"))],
        ];
        if (user.role === "operator")
          cards.push([
            "Collected requests",
            s.status
              .filter((v) =>
                ["COLLECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED"].includes(
                  v._id,
                ),
              )
              .reduce((a, v) => a + v.count, 0),
          ]);
        else
          cards.push([
            user.role === "admin" ? "Revenue" : "Amount paid",
            money(s.revenue.reduce((a, b) => a + b.amount, 0)),
          ]);
        if (user.role === "admin")
          cards.push(
            ["Customers", s.customers],
            ["Operators", s.operators],
            ["Recycled waste", kg(weight("recycled"))],
          );
        return (
          <>
            <div className="metrics">
              {cards.map(([t, v]) => (
                <div key={t}>
                  <small>{t}</small>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <div className="charts">
              <Chart title="Request status" data={s.status} field="count" />
              <Chart
                title="Collected by material"
                data={s.categories}
                field="grams"
                format={kg}
              />
              {user.role === "admin" && (
                <>
                  <Chart
                    title="Monthly requests"
                    data={s.months}
                    field="count"
                  />
                  <Chart
                    title="Monthly collected weight"
                    data={s.monthlyWeight}
                    field="grams"
                    format={kg}
                  />
                  <Chart
                    title="Monthly revenue"
                    data={s.revenue}
                    field="amount"
                    format={money}
                  />
                  <Chart
                    title="Material recovery"
                    data={[
                      { _id: "Recycled", grams: weight("recycled") },
                      { _id: "Residual", grams: weight("residual") },
                    ]}
                    field="grams"
                    format={kg}
                  />
                  <Chart
                    title="Requests by area"
                    data={s.areas}
                    field="count"
                  />
                  <Chart
                    title="Center performance"
                    data={s.centers}
                    field="recycled"
                    format={kg}
                  />
                </>
              )}
            </div>
            <h3>Recent collection requests</h3>
            <Requests user={user} recent />
          </>
        );
      }}
    </Resource>
  );
}
function Requests({ user, recent = false, recycling = false }) {
  const [q, set] = useState({
      search: "",
      status: recycling ? "PAID" : "",
      payment: "",
      sort: "newest",
      page: 1,
    }),
    [operator, op] = useState("");
  useEffect(() => {
    if (user.role === "admin")
      op(new URLSearchParams(location.search).get("operator") || "");
  }, [user.role]);
  const patch = (k, v) => set({ ...q, [k]: v, page: 1 });
  return (
    <>
      {!recent && (
        <div className="filters">
          <Field
            title="Search requests"
            value={q.search}
            placeholder="Number or customer"
            onChange={(e) => patch("search", e.target.value)}
          />
          {!recycling && (
            <Select
              title="Status"
              value={q.status}
              choices={[
                ["", "All statuses"],
                ...states.map((s) => [s, label(s)]),
              ]}
              onChange={(e) => patch("status", e.target.value)}
            />
          )}
          <Select
            title="Payment"
            value={q.payment}
            choices={[["", "Any"], ...["UNPAID", "PENDING", "PAID", "FAILED"]]}
            onChange={(e) => patch("payment", e.target.value)}
          />
          <Select
            title="Sort by date"
            value={q.sort}
            choices={[
              ["newest", "Newest first"],
              ["oldest", "Oldest first"],
            ]}
            onChange={(e) => patch("sort", e.target.value)}
          />
        </div>
      )}
      <Resource url={"requests?" + new URLSearchParams({ ...q, operator })}>
        {(data) => (
          <>
            <div className="records">
              {(recent ? data.rows.slice(0, 5) : data.rows).map((r) => (
                <a
                  className="row"
                  key={r._id}
                  href={base(user) + "/requests/" + r._id}
                >
                  <div>
                    <b>
                      {r.number} · {r.customerName}
                    </b>
                    <p>
                      {r.address} · {r.day}
                    </p>
                    <small>
                      {r.items
                        .map((i) => i.name + " " + kg(i.estimated))
                        .join(", ")}
                    </small>
                  </div>
                  <span className="badge">{label(r.status)}</span>
                </a>
              ))}
              {!data.rows.length && <p>No matching requests.</p>}
            </div>
            {!recent && (
              <Pager
                page={q.page}
                total={data.total}
                set={(page) => set({ ...q, page })}
              />
            )}
          </>
        )}
      </Resource>
    </>
  );
}
function Assistant() {
  const [msgs, set] = useState([]),
    [input, type] = useState(""),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  return (
    <div className="panel">
      <h3>Ask about recycling</h3>
      <p>Describe an item to find a category or ask how pickup works.</p>
      <div aria-live="polite">
        {msgs.map((m, i) => (
          <p key={i} className="bubble">
            <b>{m.role === "user" ? "You" : "GreenLoop"}</b>
            {m.text}
          </p>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const text = input.trim();
          if (!text) return;
          const all = [...msgs, { role: "user", text }];
          set(all);
          type("");
          wait(true);
          err("");
          try {
            const data = await api("assistant", "POST", {
              messages: all.slice(-15),
            });
            set([...all, { role: "model", text: data.reply }]);
          } catch (e) {
            err(e.message);
            set(msgs);
            type(text);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Your question
          <textarea
            maxLength={4000}
            value={input}
            onChange={(e) => type(e.target.value)}
            required
          />
        </label>
        <button disabled={busy}>
          {busy ? "Getting a response…" : "Send message"}
        </button>
      </form>
      <Notice>{error}</Notice>
    </div>
  );
}
const profileAuth = createAuthClient();
function Profile({ user }) {
  const [image, set] = useState(user.image || "");
  return (
    <Form
      title="Update profile"
      onSave={(b) => api("me", "PATCH", { ...b, image })}
    >
      {image && <img className="avatar" src={image} alt="Profile" />}
      <Field title="Name" name="name" defaultValue={user.name} />
      <Field title="Phone" name="phone" defaultValue={user.phone} />
      <Field title="Email" defaultValue={user.email} disabled />
      <Upload onChange={set} />
      <button
  type="button"
  onClick={async () => {
    try {
      const result = await profileAuth.linkSocial({
        provider: "google",
        callbackURL: window.location.pathname,
      });
      if (result.error) {
        window.alert(result.error.message || "Could not link Google.");
      }
    } catch {
      window.alert("Could not connect to Google. Please try again.");
    }
  }}
>
  Link Google account
</button>
    </Form>
  );
}
export default function Dashboard({ path, user }) {
  const root = base(user),
    p = path === home(user) ? "overview" : path.slice(root.length + 1),
    [part, key] = p.split("/"),
    [version, set] = useState(0),
    refresh = () => set((v) => v + 1);
  const entries = [...pages[user.role], "notifications", "profile"],
    title = key ? "Request details" : nav[part]?.[0] || "Overview";
  return (
    <div className="desk wrap">
      <aside>
        <p className="eyebrow">{user.role.toUpperCase()} WORKSPACE</p>
        <a className={p === "overview" ? "selected" : ""} href={home(user)}>
          <LayoutDashboard size={18} />
          Overview
        </a>
        {entries.map((n) => {
          const [t, Icon] = nav[n];
          return (
            <a
              className={part === n ? "selected" : ""}
              key={n}
              href={root + "/" + n}
            >
              <Icon size={18} />
              {t}
            </a>
          );
        })}
      </aside>
      <section className="workspace">
        <h1>{title}</h1>
        {part === "overview" ? (
          <Overview user={user} />
        ) : !entries.includes(part) ? (
          <p>Page not found.</p>
        ) : part === "requests" && key ? (
          <Resource url={"requests/" + key} version={version}>
            {(j) => <Detail job={j} user={user} refresh={refresh} />}
          </Resource>
        ) : part === "request-pickup" ? (
          <Pickup />
        ) : ["requests", "recycling"].includes(part) ? (
          <Requests user={user} recycling={part === "recycling"} />
        ) : part === "profile" ? (
          <Profile user={user} />
        ) : part === "assistant" ? (
          <Assistant />
        ) : part === "notifications" ? (
          <Resource url="notifications">
            {(rows) =>
              rows.length ? (
                rows.map((r) => (
                  <a
                    className="row"
                    href={root + "/requests/" + r.job}
                    key={r._id}
                  >
                    {r.number} · {label(r.status)}
                    <small>{new Date(r.at).toLocaleString()}</small>
                  </a>
                ))
              ) : (
                <p>No notifications yet.</p>
              )
            }
          </Resource>
        ) : part === "payments" ? (
          <Resource url="payments">
            {(rows) =>
              rows.length ? (
                rows.map((r) => (
                  <details key={r._id}>
                    <summary>
                      {r.number} · {money(r.amount)} · {label(r.state)}
                    </summary>
                    <p>
                      {r.method} · {new Date(r.paidAt || r.at).toLocaleString()}
                    </p>
                    <p>Transaction · {r.transaction || r.session}</p>
                    <a href={root + "/requests/" + r.job}>View collection</a>
                  </details>
                ))
              ) : (
                <p>No payments yet.</p>
              )
            }
          </Resource>
        ) : (
          <Manage key={part} kind={part} version={version} refresh={refresh} />
        )}
      </section>
    </div>
  );
}
