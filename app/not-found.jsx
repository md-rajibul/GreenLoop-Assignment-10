import Link from "next/link";
export default function NotFound() {
  return (
    <main className="wrap section">
      <p className="eyebrow">404</p>
      <h1>Page not found</h1>
      <p>This address does not match a GreenLoop page.</p>
      <Link href="/">Return home</Link>
    </main>
  );
}
