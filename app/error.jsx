"use client";
export default function ErrorPage({ reset }) {
  return (
    <main className="wrap section">
      <h1>Something went wrong</h1>
      <p>The page could not load.</p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
