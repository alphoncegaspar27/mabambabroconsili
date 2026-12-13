
import { Link } from "react-router-dom";
import {
  ArrowRight,

  Mail,
  MapPin,
  Phone,
} from "lucide-react";
import useSchoolInfo from "../hooks/useSchoolInfo";
import "./Footer.css";

const quickLinks = [
  { label: "Home", path: "/" },
  { label: "Our School", path: "/about" },
  { label: "News & Events", path: "/events" },
  { label: "Parent Feedback", path: "/feedback" },
  { label: "Contact Us", path: "/contact" },
];

function Footer() {
  const { school } = useSchoolInfo();
  const schoolName = school?.name || "Bonconscili Mabamba Girls Secondary School";
  const address = school?.address?.trim();
  const phone = school?.phone?.trim();
  const email = school?.email?.trim();

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand-column">
          <Link to="/" className="footer-brand">
            <span className="footer-brand-icon">BM</span>
            <span>
              <strong>{schoolName}</strong>
              <small>OFFICIAL SCHOOL WEBSITE</small>
            </span>
          </Link>

          <p className="footer-description">
            {school?.mission || "Empowering girls through quality education, strong values, discipline, and a commitment to a brighter future."}
          </p>

          
<div className="footer-socials">
  <a
    href="https://www.facebook.com/"
    target="_blank"
    rel="noreferrer"
    aria-label="Facebook"
    className="footer-social-link"
  >
    f
  </a>

  <a
    href="https://www.instagram.com/"
    target="_blank"
    rel="noreferrer"
    aria-label="Instagram"
    className="footer-social-link"
  >
    ◎
  </a>
</div>

        </div>

        <div className="footer-links-column">
          <h3>Quick Links</h3>
          <ul>
            {quickLinks.map((link) => (
              <li key={link.path}>
                <Link to={link.path}>
                  <ArrowRight size={14} />
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-contact-column">
          <h3>Get in Touch</h3>

          <div className="footer-contact-item">
            <span className="footer-contact-icon">
              <MapPin size={18} />
            </span>
            <p>
              <strong>Visit Our School</strong>
              <span>{[schoolName, address, "Tanzania"].filter(Boolean).join(", ")}</span>
            </p>
          </div>

          <div className="footer-contact-item">
            <span className="footer-contact-icon">
              <Phone size={18} />
            </span>
            <p>
              <strong>Phone</strong>
              {phone ? <a href={`tel:${phone}`}>{phone}</a> : <span>Phone number not added yet</span>}
            </p>
          </div>

          <div className="footer-contact-item">
            <span className="footer-contact-icon">
              <Mail size={18} />
            </span>
            <p>
              <strong>Email</strong>
              {email ? <a href={`mailto:${email}`}>{email}</a> : <span>Email address not added yet</span>}
            </p>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <p>
          © {new Date().getFullYear()} Bonconscili Mabamba Girls Secondary
          School. All rights reserved.
        </p>

        <span className="footer-bottom-motto">
          {school?.motto || "Education • Discipline • Excellence"}
        </span>
      </div>
    </footer>
  );
}

export default Footer;
