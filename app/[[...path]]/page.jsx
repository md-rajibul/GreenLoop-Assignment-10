import { notFound } from "next/navigation";
import Site from "../../ui/Site";
const publicPages = [
  "/",
  "/about",
  "/services",
  "/waste-categories",
  "/login",
  "/register",
  "/continue",
  "/terms",
  "/privacy",
  "/unauthorized",
  "/access-denied",
];
const privatePages = {
  dashboard: [
    "",
    "requests",
    "payments",
    "profile",
    "notifications",
    "assistant",
    "request-pickup",
  ],
  operator: ["dashboard", "requests", "recycling", "profile", "notifications"],
  admin: [
    "dashboard",
    "requests",
    "categories",
    "operators",
    "areas",
    "centers",
    "profile",
    "notifications",
  ],
};
export default async function Page({ params }) {
  const parts = (await params).path || [],
    path = "/" + parts.join("/"),
    [area, page = "", id] = parts;
  const known =
    privatePages[area]?.includes(page) &&
    (parts.length <= 2 ||
      (page === "requests" && parts.length === 3 && /^[a-f\d]{24}$/i.test(id)));
  if (!publicPages.includes(path) && !known) notFound();
  return <Site path={path} />;
}
