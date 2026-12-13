
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import useSchoolInfo from "../hooks/useSchoolInfo";
import "./Contact.css";

function Contact() {
  const { school, loading, error, reload } = useSchoolInfo();

  const address = school?.address?.trim() || "";
  const phone = school?.phone?.trim() || "";
  const email = school?.email?.trim() || "";

  const mapQuery = encodeURIComponent(
    address
      ? `${school?.name || "Bonconscili Mabamba Girls Secondary School"}, ${address}, Tanzania`
      : "Bonconscili Mabamba Girls Secondary School, Tanzania"
  );

  const mapEmbedUrl = `https://maps.google.com/maps?q=${mapQuery}&output=embed`;
  const mapOpenUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  return (
    <div className="contact-page">
      <section className="contact-hero">
        <div className="contact-hero-content">
          <span className="contact-eyebrow">WE ARE HERE TO HELP</span>
          <h1>Contact Our School</h1>
          <p>
            Have a question about our school, academic programmes,
            or results? We welcome communication from parents,
            guardians, and members of our community.
          </p>
          <a href="#contact-details" className="contact-hero-button">
            Get in Touch <MessageCircle size={18} />
          </a>
        </div>
      </section>

      <section className="contact-intro">
        <span className="contact-section-label">LET'S CONNECT</span>
        <h2>We Welcome Your Questions</h2>
        <p>
          Use the contact information below to reach the school
          administration or find the school location.
        </p>
      </section>

      <section className="contact-content" id="contact-details">
        {loading && (
          <div className="contact-state">
            <RefreshCw className="contact-spin" size={28} />
            <p>Loading school contact information...</p>
          </div>
        )}

        {!loading && error && (
          <div className="contact-state contact-error">
            <AlertCircle size={28} />
            <p>{error}</p>
            <button onClick={reload} className="contact-retry">
              Try again
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            <div className="contact-cards">
              <article className="contact-card">
                <div className="contact-card-icon">
                  <MapPin size={25} />
                </div>
                <h3>Visit Our School</h3>
                <p>{address || "School address to be updated."}</p>
                <a
                  href={mapOpenUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="contact-card-link"
                >
                  Open Google Maps <ExternalLink size={15} />
                </a>
              </article>

              <article className="contact-card">
                <div className="contact-card-icon">
                  <Phone size={25} />
                </div>
                <h3>Call Us</h3>
                <p>{phone || "Phone number to be updated."}</p>
                {phone && (
                  <a href={`tel:${phone}`} className="contact-card-link">
                    Call the school <Phone size={15} />
                  </a>
                )}
              </article>

              <article className="contact-card">
                <div className="contact-card-icon">
                  <Mail size={25} />
                </div>
                <h3>Email Us</h3>
                <p>{email || "Email address to be updated."}</p>
                {email && (
                  <a href={`mailto:${email}`} className="contact-card-link">
                    Send an email <Mail size={15} />
                  </a>
                )}
              </article>
            </div>

            <div className="contact-map-section">
              <div className="contact-map-heading">
                <div>
                  <span className="contact-section-label">FIND US</span>
                  <h2>Our School Location</h2>
                  <p>
                    {address || "The school location will be more precise once its official address is added."}
                  </p>
                </div>

                <a
                  href={mapOpenUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="contact-map-link"
                >
                  Open map <ExternalLink size={16} />
                </a>
              </div>

              <div className="contact-map-frame">
                <iframe
                  title="Map showing Bonconscili Mabamba Girls Secondary School"
                  src={mapEmbedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            </div>
          </>
        )}
      </section>

      <section className="contact-bottom">
        <div className="contact-bottom-icon">
          <Clock size={30} />
        </div>
        <div>
          <h2>Need to speak with the administration?</h2>
          <p>
            Please use the official phone number or email address
            displayed on this page when they are available.
          </p>
        </div>
      </section>
    </div>
  );
}

export default Contact;
