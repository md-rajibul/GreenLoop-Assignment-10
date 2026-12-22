"use client";
import { useState, useEffect } from "react";
import { api, base, money, kg, slots, label } from "./client";
import { Upload, Notice } from "./Site";
export function Resource({ url, version = 0, children }) {
  const [state, set] = useState({});
  useEffect(() => {
    let alive = true;
    set({});
    api(url)
      .then((data) => alive && set({ data }))
      .catch((e) => alive && set({ error: e.message }));
    return () => {
      alive = false;
    };
  }, [url, version]);
  return state.error ? (
    <Notice>{state.error}</Notice>
  ) : state.data === undefined ? (
    <p className="loading">Loading…</p>
  ) : (
    children(state.data)
  );
}
export function Form({ onSave, children, title = "Save", className = "" }) {
  const [busy, wait] = useState(false),
    [msg, set] = useState("");
  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        const b = Object.fromEntries(new FormData(e.currentTarget));
        wait(true);
        set("");
        try {
          await onSave(b);
          set("Saved successfully.");
        } catch (err) {
          set(err.message);
        } finally {
          wait(false);
        }
      }}
    >
      {children}
      <button disabled={busy}>{busy ? "Please wait…" : title}</button>
      <Notice>{msg}</Notice>
    </form>
  );
}
export function Field({ title, name, type = "text", ...props }) {
  return (
    <label>
      {title}
      <input name={name} type={type} required {...props} />
    </label>
  );
}
export function Select({ title, name, choices, ...props }) {
  return (
    <label>
      {title}
      <select name={name} required {...props}>
        {choices.map((c) => {
          const [v, t] = Array.isArray(c) ? c : [c, c];
          return (
            <option key={v} value={v}>
              {t}
            </option>
          );
        })}
      </select>
    </label>
  );
}
export function Pickup() {
  return (
    <Resource url="catalog/categories">
      {(cats) => (
        <Resource url="catalog/areas">
          {(areas) => <RequestForm cats={cats} areas={areas} />}
        </Resource>
      )}
    </Resource>
  );
}
function RequestForm({ cats, areas }) {
  const [lines, set] = useState({}),
    [review, preview] = useState(null),
    [busy, wait] = useState(false),
    [msg, error] = useState("");
  const [submission] = useState(() => globalThis.crypto.randomUUID());
  const patch = (id, b) =>
    set((prev) => ({ ...prev, [id]: { ...prev[id], ...b } }));
  return (
    <>
      <form
        hidden={!!review}
        onSubmit={(e) => {
          e.preventDefault();
          const entries = cats.filter((c) => lines[c._id]);
          if (!entries.length) {
            error("Select at least one material.");
            return;
          }
          preview({
            submission,
            ...Object.fromEntries(new FormData(e.currentTarget)),
            items: entries.map((c) => ({
              ...lines[c._id],
              category: c._id,
              kg: Number(lines[c._id].kg),
            })),
          });
          error("");
        }}
      >
        <h3>1. Materials and estimated weights</h3>
        {cats.map((c) => (
          <div className="line" key={c._id}>
            <label className="check">
              <input
                type="checkbox"
                checked={!!lines[c._id]}
                onChange={(e) => {
                  if (e.target.checked) patch(c._id, { kg: 1 });
                  else
                    set((prev) => {
                      const n = { ...prev };
                      delete n[c._id];
                      return n;
                    });
                }}
              />
              {c.name} · {money(c.price)} / kg
            </label>
            {lines[c._id] && (
              <div className="grid2">
                <Field
                  title="Estimated kg"
                  type="number"
                  min=".001"
                  step=".001"
                  value={lines[c._id].kg}
                  onChange={(e) => patch(c._id, { kg: e.target.value })}
                />
                <Field
                  title="Description (optional)"
                  required={false}
                  onChange={(e) =>
                    patch(c._id, { description: e.target.value })
                  }
                />
                <Upload onChange={(image) => patch(c._id, { image })} />
              </div>
            )}
          </div>
        ))}
        <h3>2. Pickup information</h3>
        <Field title="Street address" name="address" />
        <div className="grid2">
          <Select
            title="Service area"
            name="area"
            choices={areas.map((a) => [a._id, a.name])}
          />
          <Field
            title="Preferred date"
            type="date"
            name="day"
            min={new Date().toLocaleDateString("en-CA", {
              timeZone: "Asia/Dhaka",
            })}
          />
          <Select title="Time slot" name="slot" choices={slots} />
        </div>
        <Field
          title="Instructions (optional)"
          name="instructions"
          required={false}
        />
        <button disabled={!areas.length || !cats.length}>Review request</button>
      </form>
      {review && (
        <article className="panel">
          <h3>3. Review pickup</h3>
          {review.items.map((i) => {
            const c = cats.find((c) => c._id === i.category);
            return (
              <p key={c._id}>
                {c.name} · {i.kg} kg × {money(c.price)} ={" "}
                {money(Math.round(i.kg * c.price))}
              </p>
            );
          })}
          <h3>
            Estimate ·{" "}
            {money(
              review.items.reduce(
                (a, i) =>
                  a +
                  Math.round(
                    i.kg * cats.find((c) => c._id === i.category).price,
                  ),
                0,
              ),
            )}
          </h3>
          <p>
            {review.address} · {areas.find((a) => a._id === review.area)?.name}
          </p>
          <p>
            {review.day} · {review.slot}
          </p>
          <div className="actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => preview(null)}
            >
              Edit
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                wait(true);
                try {
                  const job = await api("requests", "POST", review);
                  location.assign("/dashboard/requests/" + job._id);
                } catch (e) {
                  error(e.message);
                  wait(false);
                }
              }}
            >
              {busy ? "Submitting…" : "Submit request"}
            </button>
          </div>
        </article>
      )}
      <Notice>{msg}</Notice>
    </>
  );
}
export function Manage({ kind, version, refresh }) {
  const [edit, set] = useState(null),
    [image, img] = useState(""),
    [page, turn] = useState(1),
    [query, search] = useState(""),
    [activity, filter] = useState("any"),
    [order, sort] = useState("asc"),
    [msg, err] = useState("");
  const op = kind === "operators",
    cat = kind === "categories",
    url = op ? "admin/operators" : "admin/catalog/" + kind;
  const begin = (row) => {
    set(row);
    img(row.image || "");
  };
  return (
    <>
      <div className="toolbar">
        <input
          placeholder={"Search " + kind}
          aria-label={"Search " + kind}
          value={query}
          onChange={(e) => {
            search(e.target.value);
            turn(1);
          }}
        />
        <button onClick={() => begin({ active: true })}>
          Add{" "}
          {op
            ? "operator"
            : cat
              ? "category"
              : kind === "areas"
                ? "area"
                : "center"}
        </button>
      </div>
      {edit && (
        <Form
          key={edit._id || "new"}
          className="panel"
          title="Save changes"
          onSave={async (b) => {
            const data = { ...b, _id: edit._id, active: b.active === "on" };
            if (cat) {
              if (!image) throw Error("Upload a category image.");
              data.image = image;
              data.price = Math.round(Number(b.price) * 100);
            }
            await api(url, "POST", data);
            set(null);
            refresh();
          }}
        >
          <h3>
            {edit._id ? "Edit" : "Create"}{" "}
            {op
              ? "operator"
              : cat
                ? "category"
                : kind === "areas"
                  ? "area"
                  : "center"}
          </h3>
          <Field name="name" title="Name" defaultValue={edit.name} />
          {op ? (
            <>
              <Field name="phone" title="Phone" defaultValue={edit.phone} />
              {!edit._id && (
                <>
                  <Field title="Email" name="email" type="email" />
                  <Field
                    name="password"
                    type="password"
                    minLength={10}
                    title="Temporary password"
                  />
                </>
              )}
            </>
          ) : (
            <Field
              title="Description"
              name="description"
              defaultValue={edit.description}
            />
          )}
          {cat && (
            <>
              <Field
                name="examples"
                title="Accepted examples"
                defaultValue={edit.examples}
              />
              <Field
                name="price"
                title="Price per kg (৳)"
                type="number"
                step=".01"
                min=".01"
                defaultValue={edit.price / 100 || ""}
              />
              <Upload required={!image} onChange={img} />
            </>
          )}
          {kind === "areas" && (
            <Field
              name="district"
              title="City or district"
              defaultValue={edit.district}
            />
          )}
          <label className="check">
            <input
              name="active"
              type="checkbox"
              defaultChecked={edit.active !== false}
            />
            Active
          </label>
          <button type="button" className="secondary" onClick={() => set(null)}>
            Close editor
          </button>
        </Form>
      )}
      <div className="grid2">
        <Select
          title="Visibility"
          value={activity}
          choices={["any", "active", "inactive"]}
          onChange={(e) => {
            filter(e.target.value);
            turn(1);
          }}
        />
        <Select
          title="Name order"
          value={order}
          choices={[
            ["asc", "A to Z"],
            ["desc", "Z to A"],
          ]}
          onChange={(e) => {
            sort(e.target.value);
            turn(1);
          }}
        />
      </div>
      <Notice>{msg}</Notice>
      <Resource url={url} version={version}>
        {(all) => {
          const rows = all
            .filter(
              (x) =>
                (x.name + " " + (x.email || ""))
                  .toLowerCase()
                  .includes(query.toLowerCase()) &&
                (activity === "any" ||
                  (x.active !== false) === (activity === "active")),
            )
            .sort(
              (a, b) =>
                a.name.localeCompare(b.name) * (order === "asc" ? 1 : -1),
            );
          return (
            <>
              {rows.slice((page - 1) * 10, page * 10).map((row) => (
                <article className="row" key={row._id}>
                  <div>
                    <b>{row.name}</b>
                    <p>
                      {op
                        ? row.email +
                          " · " +
                          row.phone +
                          " · " +
                          row.assigned +
                          " assigned · " +
                          row.completed +
                          " completed"
                        : row.description}
                    </p>
                    <small>
                      {row.active !== false ? "Active" : "Inactive"}{" "}
                      {cat && " · " + money(row.price) + "/kg"}
                    </small>
                  </div>
                  <div className="actions">
                    {op && (
                      <a href={"/admin/requests?operator=" + row._id}>
                        Assignments
                      </a>
                    )}
                    <button className="secondary" onClick={() => begin(row)}>
                      Edit
                    </button>
                    <button
                      className="textBtn"
                      onClick={async () => {
                        if (
                          !confirm(
                            "Remove this record? Records in use will be deactivated.",
                          )
                        )
                          return;
                        try {
                          await api(url + "/" + row._id, "DELETE");
                          refresh();
                        } catch (e) {
                          err(e.message);
                        }
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
              {!rows.length && <p>No matching records.</p>}
              <Pager page={page} total={rows.length} set={turn} />
            </>
          );
        }}
      </Resource>
    </>
  );
}
export function Pager({ page, total, set }) {
  return (
    <div className="pager">
      <button
        className="secondary"
        disabled={page <= 1}
        onClick={() => set(page - 1)}
      >
        Previous
      </button>
      <small>
        Page {page} of {Math.max(1, Math.ceil(total / 10))}
      </small>
      <button
        className="secondary"
        disabled={page * 10 >= total}
        onClick={() => set(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
export function Detail({ job: j, user, refresh }) {
  const [proof, img] = useState("");
  const admin = user.role === "admin",
    op = user.role === "operator",
    early = ["REQUESTED", "APPROVED", "SCHEDULED"].includes(j.status);
  const act = async (action, body = {}) => {
    await api("requests/" + j._id + "/action", "POST", { ...body, action });
    refresh();
  };
  return (
    <>
      <div className="panel">
        <span className="badge">{label(j.status)}</span>
        <h2>{j.number}</h2>
        <p>
          {j.customerName} · {j.address}, {j.areaName}
        </p>
        <p>
          Preferred · {j.day} · {j.slot}
        </p>
        {j.scheduledDay && (
          <p>
            Scheduled · {j.scheduledDay} · {j.scheduledSlot}
          </p>
        )}
        <p>Operator · {j.operatorName || "Awaiting assignment"}</p>
        {j.instructions && <p>Instructions · {j.instructions}</p>}
        <p>
          Estimate · {money(j.estimate)}　 Final ·{" "}
          {j.final == null ? "Pending" : money(j.final)}　 Payment ·{" "}
          {label(j.payment)}
        </p>
        {j.reason && <p>Rejection reason · {j.reason}</p>}
        {j.notes && <p>Collection notes · {j.notes}</p>}
        {j.proof && <a href={j.proof}>View collection proof</a>}
        {j.items.map((i) => (
          <div className="line" key={i.category}>
            <b>
              {i.name} · {money(i.price)} / kg
            </b>
            <p>
              Estimated {kg(i.estimated)} · Collected{" "}
              {i.actual == null ? "Pending" : kg(i.actual)}
            </p>
            {i.description && <p>{i.description}</p>}
            {i.image && <a href={i.image}>View material photo</a>}
            {i.processing === "PROCESSED" && (
              <p>
                Recycled {kg(i.recycled)} · Non-recyclable {kg(i.residual)} ·{" "}
                {i.centerName} {i.processingNotes}
              </p>
            )}
          </div>
        ))}
        <details>
          <summary>Status timeline</summary>
          {j.timeline.map((s, n) => (
            <p key={n}>
              {label(s.status)} · {new Date(s.at).toLocaleString()}
            </p>
          ))}
        </details>
      </div>
      {admin && early && (
        <>
          <Resource url="admin/operators">
            {(ops) => (
              <Form
                title={
                  j.status === "REQUESTED"
                    ? "Approve and assign"
                    : "Reassign operator"
                }
                onSave={(b) =>
                  act(j.status === "REQUESTED" ? "approve" : "reassign", b)
                }
              >
                <Select
                  name="operator"
                  title="Active operator"
                  choices={ops
                    .filter((o) => o.active !== false)
                    .map((o) => [o._id, o.name])}
                />
              </Form>
            )}
          </Resource>
          <Form
            title="Reject request"
            onSave={(b) => {
              if (!confirm("Reject this request?"))
                throw Error("No changes made.");
              return act("reject", b);
            }}
          >
            <Field name="reason" title="Rejection reason" />
          </Form>
        </>
      )}
      {!op && early && (
        <Form
          title="Cancel request"
          onSave={() => {
            if (!confirm("Cancel this pickup?"))
              throw Error("No changes made.");
            return act("cancel");
          }}
        />
      )}
      {op && j.status === "APPROVED" && (
        <Form title="Confirm schedule" onSave={(b) => act("schedule", b)}>
          <Field
            title="Confirmed date"
            name="day"
            type="date"
            defaultValue={j.day}
          />
          <Select
            name="slot"
            title="Time"
            choices={slots}
            defaultValue={j.slot}
          />
        </Form>
      )}
      {op && j.status === "SCHEDULED" && (
        <Form
          title="Record collection"
          onSave={(b) =>
            act("collect", {
              weights: Object.fromEntries(
                j.items.map((i) => [i.category, Number(b[i.category])]),
              ),
              notes: b.notes,
              proof,
            })
          }
        >
          {j.items.map((i) => (
            <Field
              key={i.category}
              name={i.category}
              title={i.name + " actual kg"}
              type="number"
              step=".001"
              min="0"
            />
          ))}
          <Field
            name="notes"
            title="Collection notes (optional)"
            required={false}
          />
          <Upload onChange={img} />
        </Form>
      )}
      {op && j.status === "COLLECTED" && (
        <Form
          title={"Confirm final fee · " + money(j.final)}
          onSave={() => act("invoice")}
        />
      )}
      {user.role === "customer" && j.status === "AWAITING_PAYMENT" && (
        <>
          <Notice>
            {typeof window !== "undefined" &&
              {
                cancelled: "Checkout cancelled. You can resume payment.",
                returned: "Payment submitted. Refresh to check verification.",
              }[new URLSearchParams(window.location.search).get("checkout")]}
          </Notice>
          <Form
            title={"Pay " + money(j.final)}
            onSave={async () =>
              location.assign(
                (await api("requests/" + j._id + "/checkout", "POST", {})).url,
              )
            }
          />
        </>
      )}
      {op && j.status === "PAID" && (
        <Resource url="catalog/centers">
          {(centers) => (
            <>
              {j.items
                .filter((i) => i.processing === "PENDING")
                .map((i) => (
                  <Form
                    key={i.category}
                    title="Save sorting record"
                    onSave={(b) =>
                      act("process", {
                        ...b,
                        category: i.category,
                        recycled: Number(b.recycled),
                        residual: Number(b.residual),
                      })
                    }
                  >
                    <h3>
                      {i.name} · {kg(i.actual)}
                    </h3>
                    <div className="grid2">
                      <Field
                        title="Recyclable kg"
                        name="recycled"
                        type="number"
                        min="0"
                        step=".001"
                      />
                      <Field
                        title="Non-recyclable kg"
                        name="residual"
                        type="number"
                        min="0"
                        step=".001"
                      />
                    </div>
                    <Select
                      title="Recycling center"
                      name="center"
                      required={false}
                      choices={[
                        ["", "No center"],
                        ...centers.map((c) => [c._id, c.name]),
                      ]}
                    />
                    <Field
                      title="Processing notes (optional)"
                      name="notes"
                      required={false}
                    />
                  </Form>
                ))}
              {j.items.every((i) => i.processing === "PROCESSED") && (
                <Form
                  title="Complete collection"
                  onSave={() => act("complete")}
                />
              )}
            </>
          )}
        </Resource>
      )}
    </>
  );
}
