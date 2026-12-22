import "./style.css";
export const metadata = {
  title: "GreenLoop | Waste collection & recycling",
  description:
    "Book local waste collection, track your pickup and follow your materials through recycling.",
};
export default function Layout({ children }) {
  return (
    <html lang="en" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
