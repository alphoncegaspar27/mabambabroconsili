
import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { Menu, X, GraduationCap } from "lucide-react";
import "./Navbar.css";

const navLinks = [
  { name: "Home", path: "/" },
  { name: "About our School", path: "/about" },
  { name: "Student Portal", path: "/student/login" },
  { name: "Staff Portal", path: "/staff/login" },
  { name: "News & Events", path: "/events" },
  { name: "Parent Feedback", path: "/feedback" },
  { name: "Contact", path: "/contact" },
];

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <Link to="/" className="navbar-brand" onClick={closeMenu}>
          <span className="brand-icon">
            <GraduationCap size={29} strokeWidth={1.8} />
          </span>

          <span className="brand-text">
            <span className="brand-name">BONCONSCILI MABAMBA</span>
            <span className="brand-subtitle">GIRLS SECONDARY SCHOOL</span>
          </span>
        </Link>

        <button
          className="mobile-menu-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={25} /> : <Menu size={25} />}
        </button>

        <div className={`navbar-menu ${menuOpen ? "menu-open" : ""}`}>
          <div className="navbar-links">
            {navLinks.map((link) => (
              <NavLink
                key={link.path}
                to={link.path}
                end={link.path === "/"}
                className={({ isActive }) =>
                  `navbar-link ${isActive ? "active" : ""}`
                }
                onClick={closeMenu}
              >
                {link.name}
              </NavLink>
            ))}
          </div>

        </div>
      </nav>
    </header>
  );
}

export default Navbar;
