import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <section className="container section-pad">
      <span className="eyebrow">404 — PAGE NOT FOUND</span>
      <h1>This page could not be found.</h1>
      <p>The page may have moved or the address may be incorrect.</p>
      <Link className="button button-gold" to="/">
        Return to homepage
      </Link>
    </section>
  );
}