"use client";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Recycle,
  Menu,
  X,
  Leaf,
  Truck,
  Scale,
  MapPin,
  ClipboardList,
  CheckCircle,
  Wallet,
} from "lucide-react";
import { motion } from "motion/react";
import { api, auth, home, base, money } from "./client";
import Dashboard from "./Workspace";
export function Logo() {
  return (
    <a className="logo" href="/">
      <span>
        <Recycle size={25} />
      </span>
      GreenLoop
    </a>
  );
}
export function Notice({ children }) {
  return children ? (
    <p role="status" className="notice">
      {children}
    </p>
  ) : null;
}
export function Upload({ onChange, required = false }) {
  const [msg, set] = useState("");
  return (
    <label>
      Image {required ? "(required)" : "(optional)"}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required={required}
        onChange={async (e) => {
          const input = e.currentTarget,
            f = input.files[0];
          if (!f) return;
          input.setCustomValidity("Wait for the image upload.");
          set("Uploading…");
          try {
            if (f.size > 5242880) throw Error("Maximum file size is 5 MB.");
            const fd = new FormData();
            fd.set("image", f);
            onChange((await api("upload", "POST", fd)).url);
            input.setCustomValidity("");
            set("Uploaded");
          } catch (err) {
            input.value = "";
            input.setCustomValidity("");
            set(err.message);
          }
        }}
      />
      <small>{msg}</small>
    </label>
  );
}
export function Cards({ compact = false, refresh = 0 }) {
  const [rows, set] = useState(null),
    [msg, err] = useState(""),
    [detail, open] = useState(null);
  useEffect(() => {
    api("catalog/categories", "GET", null, false)
      .then((data) => {
        set(data);
        const selected = new URLSearchParams(location.search).get("material");
        if (selected) open(data.find((c) => c._id === selected) || null);
      })
      .catch((e) => err(e.message));
  }, [refresh]);
  return (
    <>
      <Notice>{msg}</Notice>
      <div className="cards">
        {(compact ? rows?.slice(0, 4) : rows)?.map((c) => (
          <article className="material" key={c._id}>
            <img src={c.image} alt={c.name} />
            <div>
              <h3>{c.name}</h3>
              <p>{c.description}</p>
              <button className="textBtn" onClick={() => open(c)}>
                View material <ArrowUpRight size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!rows && !msg && <p>Loading materials…</p>}
      {rows?.length === 0 && <p>No active materials available.</p>}
      {detail && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={detail.name}
          >
            <button
              className="close"
              onClick={() => open(null)}
              aria-label="Close"
            >
              <X />
            </button>
            <h2>{detail.name}</h2>
            <p>{detail.description}</p>
            <p>Accepted items · {detail.examples}</p>
            <b>{money(detail.price)} / kg</b>
            <p>
              <a className="primary" href="/dashboard/request-pickup">
                Request pickup <ArrowRight size={16} />
              </a>
            </p>
          </section>
        </div>
      )}
    </>
  );
}
function Landing() {
  return (
    <>
      <section className="hero wrap">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <p className="eyebrow">
            <span /> LOCAL WASTE COLLECTION
          </p>
          <h1>
            Less waste.
            <br />
            <em>More possibility.</em>
          </h1>
          <p className="lead">
            Book a pickup for your sorted materials and follow their journey
            from your doorstep to recycling.
          </p>
          <div className="actions">
            <a className="primary" href="/dashboard/request-pickup">
              Request a pickup <ArrowUpRight size={19} />
            </a>
            <a className="secondary" href="/services">
              Explore services
            </a>
          </div>
        </motion.div>
        <figure className="heroImage">
          <img
            src="/collection.jpg"
            alt="Collection bins for separated recyclable materials"
          />
          <figcaption>
            <Recycle size={18} /> Material recovery
          </figcaption>
        </figure>
      </section>
      <section className="tint section">
        <div className="wrap">
          <div className="sectionTitle">
            <div>
              <p className="eyebrow">WHAT WE COLLECT</p>
              <h2>Waste categories</h2>
            </div>
            <a href="/waste-categories">
              All materials <ArrowRight size={17} />
            </a>
          </div>
          <Cards compact />
        </div>
      </section>
      <section className="section wrap">
        <p className="eyebrow">YOUR PICKUP</p>
        <h2>How it works</h2>
        <div className="steps">
          {[
            "Request a pickup",
            "Get your approval",
            "Meet your operator",
            "Pay by actual weight",
            "Track your recycling",
          ].map((s, i) => (
            <article key={s}>
              <span className="stepIcon">
                {
                  [
                    <ClipboardList />,
                    <CheckCircle />,
                    <Truck />,
                    <Wallet />,
                    <Recycle />,
                  ][i]
                }
              </span>
              <h3>
                {i + 1}. {s}
              </h3>
            </article>
          ))}
        </div>
      </section>
      <section className="tint section">
        <div className="wrap">
          <h2>Why choose GreenLoop?</h2>
          <div className="features">
            {[
              [
                Truck,
                "Pickup at your door",
                "Choose a preferred date and service area.",
              ],
              [
                Scale,
                "Clear collection fees",
                "Review estimated pricing and see the final weight before you pay.",
              ],
              [
                Leaf,
                "Recycling you can track",
                "See how much of each material was recovered.",
              ],
            ].map(([Icon, t, d]) => (
              <article key={t}>
                <Icon />
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="section wrap">
        <h2>Prepare your materials</h2>
        <p>
          Empty and dry your containers. Keep paper separate from wet items and
          check accepted examples before booking.
        </p>
      </section>
      <section className="tint section">
        <div className="wrap">
          <p className="eyebrow">
            <MapPin size={15} /> SERVICE COVERAGE
          </p>
          <h2>Pickup in your area</h2>
          <Areas />
        </div>
      </section>
      <section className="section wrap">
        <h2>Common pickup questions</h2>
        <details>
          <summary>Can I cancel a pickup?</summary>
          <p>Open your request and choose Cancel before collection starts.</p>
        </details>
        <details>
          <summary>How is my bill calculated?</summary>
          <p>
            Each material’s measured weight is multiplied by the price saved
            when you booked.
          </p>
        </details>
      </section>
    </>
  );
}
function Areas() {
  const [msg, set] = useState("Loading service areas…");
  useEffect(() => {
    api("catalog/areas", "GET", null, false)
      .then((a) =>
        set(
          a.map((x) => x.name + " · " + x.district).join(", ") ||
            "No active areas.",
        ),
      )
      .catch((e) => set(e.message));
  }, []);
  return <p>{msg}</p>;
}
function MaterialLinks() {
  const [items, set] = useState([]);
  useEffect(() => {
    api("catalog/categories", "GET", null, false)
      .then(set)
      .catch(() => {});
  }, []);
  return (
    <div>
      <strong>Materials</strong>
      {items.slice(0, 4).map((c) => (
        <a key={c._id} href={"/waste-categories?material=" + c._id}>
          {c.name}
        </a>
      ))}
      <a href="/waste-categories">All categories</a>
    </div>
  );
}
function Contact() {
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE,
    email = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@greenloop.example",
    social = process.env.NEXT_PUBLIC_SOCIAL_URL;
  return (
    <div>
      <strong>Contact</strong>
      <a href={"mailto:" + email}>{email}</a>
      {phone && <a href={"tel:" + phone}>{phone}</a>}
      {social && <a href={social}>Social updates</a>}
    </div>
  );
}
function Account({ register }) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    wait(true);
    set("");
    try {
      const result = register
        ? await auth.signUp.email(b)
        : await auth.signIn.email(b);
      if (result.error) throw Error(result.error.message);
      location.assign("/continue");
    } catch (err) {
      set(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="authBox">
      <p className="eyebrow">GREENLOOP ACCOUNT</p>
      <h2>{register ? "Create an account" : "Welcome back"}</h2>
      <form onSubmit={submit}>
        {register && (
          <>
            <label>
              Full name
              <input name="name" required autoComplete="name" />
            </label>
            <label>
              Phone number
              <input name="phone" type="tel" required />
            </label>
          </>
        )}
        <label>
          Email
          <input type="email" name="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            minLength={register ? 10 : 1}
            required
            autoComplete={register ? "new-password" : "current-password"}
          />
        </label>
        <button disabled={busy}>
          {busy ? "Please wait…" : register ? "Register" : "Log in"}
        </button>
      </form>
      <button
        className="secondary wide"
        onClick={async () => {
          try {
            const result = await auth.signIn.social({
              provider: "google",
              callbackURL: "/continue",
            });
            if (result.error) set(result.error.message);
          } catch (e) {
            set(e.message);
          }
        }}
      >
        Continue with Google
      </button>
      <Notice>{msg}</Notice>
      <a href={register ? "/login" : "/register"}>
        {register
          ? "Already registered? Log in"
          : "New here? Create an account"}
      </a>
    </section>
  );
}
export default function Site({ path }) {
  const [user, set] = useState(undefined),
    [issue, error] = useState(""),
    [menu, toggle] = useState(false);
  const restricted =
    /^\/(dashboard|admin|operator)(\/|$)/.test(path) || path === "/continue";
  useEffect(() => {
    (async () => {
      try {
        const s = await auth.getSession();
        if (s.error) throw Error(s.error.message);
        if (!s.data) {
          set(null);
          if (restricted) {
            if (path !== "/continue")
              sessionStorage.setItem("greenloop-next", path);
            location.replace("/login");
          }
          return;
        }
        const u = await api("me");
        set(u);
        if (path === "/continue") {
          const n = sessionStorage.getItem("greenloop-next");
          sessionStorage.removeItem("greenloop-next");
          location.replace(n?.startsWith(base(u) + "/") ? n : home(u));
        }
      } catch (e) {
        error(e.message);
      }
    })();
  }, [path, restricted]);
  const must = path.startsWith("/admin")
    ? "admin"
    : path.startsWith("/operator")
      ? "operator"
      : "customer";
  const footer = (
    <footer>
      <div className="wrap foot">
        <div>
          <Logo />
          <p>Local waste collection and recycling.</p>
        </div>
        <div>
          <a href="/about">About us</a>
          <a href="/services">Services</a>
          <a href="/waste-categories">Waste categories</a>
        </div>
        <MaterialLinks />
        <Contact />
        <div>
          <a href="/privacy">Privacy policy</a>
          <a href="/terms">Terms of service</a>
          <small>© {new Date().getFullYear()} GreenLoop</small>
        </div>
      </div>
    </footer>
  );
  return (
    <>
      <header>
        <div className="wrap nav">
          <Logo />
          <button
            className="hamb"
            aria-label="Toggle navigation"
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
          <nav className={menu ? "opened" : ""}>
            {[
              ["/", "Home"],
              ["/about", "About us"],
              ["/services", "Services"],
              ["/waste-categories", "Categories"],
            ].map(([h, t]) => (
              <a key={h} className={path === h ? "current" : ""} href={h}>
                {t}
              </a>
            ))}
          </nav>
          <div className="accountLinks">
            {user ? (
              <>
                <a href={home(user)}>Dashboard</a>
                <details>
                  <summary>{user.name.split(" ")[0]} ▾</summary>
                  <div>
                    <a href={base(user) + "/profile"}>Profile</a>
                    <button
                      onClick={async () => {
                        await auth.signOut();
                        location.assign("/");
                      }}
                    >
                      Log out
                    </button>
                  </div>
                </details>
              </>
            ) : (
              <>
                <a href="/login">Log in</a>
                <a className="primary" href="/register">
                  Register <ArrowUpRight size={15} />
                </a>
              </>
            )}
          </div>
        </div>
      </header>
      <main>
        {restricted ? (
          issue ? (
            <div className="wrap section">
              <Notice>{issue}</Notice>
              <a href="/login">Sign in</a>
            </div>
          ) : !user || path === "/continue" ? (
            <div className="wrap section">Loading your workspace…</div>
          ) : must !== user.role ? (
            <div className="wrap section">
              <h2>Access denied</h2>
              <a href={home(user)}>Open my dashboard</a>
            </div>
          ) : (
            <Dashboard user={user} path={path} />
          )
        ) : path === "/" ? (
          <Landing />
        ) : ["/login", "/register"].includes(path) ? (
          <Account register={path === "/register"} />
        ) : ["/services", "/waste-categories"].includes(path) ? (
          <section className="wrap section">
            <p className="eyebrow">COLLECTION GUIDE</p>
            <h1>
              {path === "/services"
                ? "Collection services"
                : "Waste categories"}
            </h1>
            <p className="lead">
              Explore accepted materials, collection prices and preparation
              details.
            </p>
            <Cards />
            <a className="primary" href="/dashboard/request-pickup">
              Request a pickup <ArrowUpRight size={16} />
            </a>
          </section>
        ) : (
          <section className="wrap section">
            <h1>
              {{
                "/about": "About GreenLoop",
                "/terms": "Terms of service",
                "/privacy": "Privacy policy",
                "/unauthorized": "Sign in required",
                "/access-denied": "Access denied",
              }[path] || "Page not found"}
            </h1>
            <p>
              {
                {
                  "/about":
                    "GreenLoop connects households and businesses to local collection operators. Track your materials from pickup through sorting and recycling.",
                  "/terms":
                    "Submit accurate pickup information and sort the materials you select. Collection charges use measured weights and the rates saved at booking.",
                  "/privacy":
                    "Your account, pickup details and transaction references support collection, payment verification and recycling reports. Assigned operators receive the details needed for your pickup.",
                }[path]
              }
            </p>
            <a href="/">Return home</a>
          </section>
        )}
      </main>
      {footer}
    </>
  );
}
