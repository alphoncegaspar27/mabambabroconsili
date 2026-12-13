
import { useEffect, useState } from "react";
import api from "../api/client";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  MapPin,
  Newspaper,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import "./Events.css";

function Events() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchEvents() {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("events/");
      const data = response.data;

      const eventList = Array.isArray(data)
        ? data
        : data.results || [];

      setEvents(eventList);
    } catch (err) {
      console.error("Failed to load school events:", err);
      setError(
        "We could not load school events. Please check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEvents();
  }, []);

  function formatDate(dateValue) {
    if (!dateValue) return "Date to be announced";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "Date to be announced";
    }

    return new Intl.DateTimeFormat("en-TZ", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  }

  return (
    <div className="events-page">
      <section className="events-hero">
        <div className="events-hero-overlay"></div>

        <div className="events-hero-content">
          <span className="events-eyebrow">
            LIFE AT OUR SCHOOL
          </span>

          <h1>News & Events</h1>

          <p>
            Discover the activities, achievements, and special
            moments that bring our school community together.
          </p>

          <a href="#school-events" className="events-hero-button">
            Explore Events
            <CalendarDays size={18} />
          </a>
        </div>

        <div className="events-hero-decoration">
          <CalendarDays size={110} strokeWidth={0.8} />
        </div>
      </section>

      <section className="events-intro">
        <div>
          <span className="events-section-label">
            OUR SCHOOL COMMUNITY
          </span>

          <h2>Every Moment Tells a Story</h2>
        </div>

        <p>
          From academic activities to celebrations and community
          programmes, our school creates opportunities for students
          to learn, participate, and grow.
        </p>
      </section>

      <section className="events-list-section" id="school-events">
        <div className="events-section-heading">
          <div>
            <span className="events-section-label">
              SCHOOL HIGHLIGHTS
            </span>
            <h2>Latest Events</h2>
          </div>

          {!loading && !error && (
            <span className="events-count">
              {events.length} {events.length === 1 ? "event" : "events"}
            </span>
          )}
        </div>

        {loading && (
          <div className="events-message">
            <RefreshCw className="events-spin" size={30} />
            <h3>Loading school events...</h3>
            <p>Please wait while we retrieve the latest updates.</p>
          </div>
        )}

        {!loading && error && (
          <div className="events-message events-error">
            <AlertCircle size={32} />
            <h3>Unable to load events</h3>
            <p>{error}</p>

            <button onClick={fetchEvents} className="events-retry">
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && events.length === 0 && (
          <div className="events-message">
            <CalendarDays size={36} />
            <h3>No published events yet</h3>
            <p>
              School events will appear here when they are published
              by the school administrator.
            </p>
          </div>
        )}

        {!loading && !error && events.length > 0 && (
          <div className="events-grid">
            {events.map((event) => (
              <Link className="event-card" key={event.id} to={`/events/${event.id}`}>
                {event.image ? (
                  <div className="event-card-image">
                    <img src={event.image} alt={event.title} loading="lazy" />
                    <span className="event-status">
                      {event.announcement ? "Announcement" : "School Event"}
                    </span>
                  </div>
                ) : (
                  <div className="event-card-top">
                    <div className="event-date-icon">
                      <CalendarDays size={27} />
                    </div>
                    <span className="event-status">
                      {event.announcement ? "Announcement" : "School Event"}
                    </span>
                  </div>
                )}

                <div className="event-card-content">
                  <span className="event-date">
                    <Clock size={15} />
                    {formatDate(event.event_date)}
                  </span>

                  <h3>{event.title}</h3>

                  <p>
                    {event.summary || event.description ||
                      "More information about this school event will be announced."}
                  </p>

                  {event.announcement && (
                    <div className="event-announcement">
                      <Newspaper size={17} />
                      <div>
                        <strong>Announcement</strong>
                        <p>{event.announcement}</p>
                      </div>
                    </div>
                  )}

                  <div className="event-card-footer">
                    <span>
                      <MapPin size={15} />
                      School community
                    </span>

                    <span className="event-read-link">
                      Read story
                      <ArrowRight size={17} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="events-bottom-banner">
        <div>
          <span>BONCONSCILI MABAMBA GIRLS SECONDARY SCHOOL</span>
          <h2>Learning, Growing, Achieving Together.</h2>
        </div>

        <CalendarDays size={48} strokeWidth={1.2} />
      </section>
    </div>
  );
}

export default Events;
