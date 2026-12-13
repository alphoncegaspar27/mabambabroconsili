import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Clock,
  Newspaper,
  RefreshCw,
} from "lucide-react";
import api from "../api/client";
import "./EventDetail.css";

function formatDate(dateValue) {
  if (!dateValue) return "Date to be announced";

  const date = new Date(`${dateValue}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Date to be announced";

  return new Intl.DateTimeFormat("en-TZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getEventCopy(event) {
  const description = (event.description || "").trim();
  const summary = (event.summary || "").trim();

  if (summary) return { summary, moreDescription: description };
  if (description.length <= 260) {
    return { summary: description || "A moment from our school community.", moreDescription: "" };
  }

  const cutAt = description.lastIndexOf(" ", 260);
  const lead = cutAt > 0 ? description.slice(0, cutAt) : description.slice(0, 260);
  return {
    summary: `${lead}…`,
    moreDescription: description.slice(lead.length).trim(),
  };
}

function EventDetail() {
  const { eventId } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(false);

    api.get(`events/${eventId}/`)
      .then(({ data }) => {
        if (isMounted) setEvent(data);
      })
      .catch(() => {
        if (isMounted) setError(true);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [eventId]);

  const { summary, moreDescription } = event
    ? getEventCopy(event)
    : { summary: "", moreDescription: "" };

  return (
    <main className="event-story-page">
      <div className="event-story-wrap">
        <Link to="/Events" className="event-story-back">
          <ArrowLeft size={17} />
          Back to News & Events
        </Link>

        {loading && (
          <div className="event-story-state">
            <RefreshCw className="events-spin" size={30} />
            <h2>Opening the story...</h2>
          </div>
        )}

        {!loading && error && (
          <div className="event-story-state event-story-error">
            <AlertCircle size={34} />
            <h2>We couldn’t find this event</h2>
            <p>It may have been unpublished or removed.</p>
            <Link to="/Events" className="event-story-return">Browse all events</Link>
          </div>
        )}

        {!loading && !error && event && (
          <article className="event-story">
            <header className="event-story-header">
              {event.image && (
                <div className="event-story-header-backdrop" aria-hidden="true">
                  <img src={event.image} alt="" />
                </div>
              )}
              <div className="event-story-header-tint" />
              <div className="event-story-header-copy">
                <span className="event-story-kicker">
                  {event.announcement ? "School announcement" : "School life"}
                  <span />
                  News & Events
                </span>
                <h1>{event.title}</h1>
                <div className="event-story-meta">
                  <span><CalendarDays size={17} />{formatDate(event.event_date)}</span>
                  <span><Clock size={17} />Bonconscili Mabamba Girls Secondary School</span>
                </div>
              </div>
            </header>

            <section className="event-story-feature-row">
              <figure className={`event-story-cover${event.image ? " has-image" : ""}`}>
                {event.image ? (
                  <img src={event.image} alt={event.title} />
                ) : (
                  <div className="event-story-cover-placeholder">
                    <CalendarDays size={58} strokeWidth={1.2} />
                  </div>
                )}
                <figcaption>{event.title} · School community</figcaption>
              </figure>

              <div className="event-story-lead">
                <span className="event-story-section-label">EVENT OVERVIEW</span>
                <p>{summary}</p>
                <div className="event-story-fact">
                  <CalendarDays size={20} />
                  <div>
                    <span>EVENT DATE</span>
                    <strong>{formatDate(event.event_date)}</strong>
                  </div>
                </div>
              </div>
            </section>

            {(moreDescription || event.announcement) && <div className={`event-story-body${moreDescription && event.announcement ? "" : " event-story-body-single"}`}>
              {moreDescription && <div className="event-story-copy">
                <span className="event-story-section-label">MORE FROM THIS EVENT</span>
                <p className="event-story-description">{moreDescription}</p>
              </div>}

              {event.announcement && <aside className="event-story-sidebar">
                <div className="event-story-announcement">
                  <span className="event-story-section-label">
                    <Newspaper size={16} /> ANNOUNCEMENT
                  </span>
                  <p>{event.announcement}</p>
                </div>
              </aside>}
            </div>}

            <footer className="event-story-footer">
              <span>Bonconscili Mabamba Girls Secondary School</span>
              <Link to="/Events">More school stories <ArrowLeft size={16} /></Link>
            </footer>
          </article>
        )}
      </div>
    </main>
  );
}

export default EventDetail;
