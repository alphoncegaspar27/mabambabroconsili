
import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import {
  MessageCircle,
  Send,
  Heart,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Quote,
} from "lucide-react";
import "./Feedback.css";

function Feedback() {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState("");

  const fetchFeedback = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError("");

      const response = await api.get("feedback/approved/");
      const data = response.data;
      setFeedback(
        Array.isArray(data) ? data : data.results || []
      );
    } catch (error) {
      console.error("Unable to load approved feedback:", error);
      setLoadError("Approved feedback could not be loaded right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeedback();
  }, [fetchFeedback]);

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice(null);

    const cleanName = name.trim();
    const cleanMessage = message.trim();

    if (!cleanName || !cleanMessage) {
      setNotice({
        type: "error",
        text: "Please enter your name and feedback message.",
      });
      return;
    }

    try {
      setSubmitting(true);

      await api.post("feedback/submit/", {
        name: cleanName,
        message: cleanMessage,
      });

      setName("");
      setMessage("");
      setNotice({
        type: "success",
        text: "Thank you for sharing your feedback. It has been submitted for review before public display.",
      });

      // Refresh the approved list. A new message appears only if
      // the backend has approved it.
      await fetchFeedback();
    } catch (error) {
      console.error("Feedback submission failed:", error);

      const responseData = error.response?.data;
      let errorText = "Your feedback could not be submitted. Please try again.";

      if (responseData && typeof responseData === "object") {
        const firstError = Object.values(responseData).flat()[0];
        if (typeof firstError === "string") errorText = firstError;
      }

      setNotice({ type: "error", text: errorText });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="feedback-page">
      <section className="feedback-hero">
        <div className="feedback-hero-content">
          <span className="feedback-eyebrow">OUR SCHOOL COMMUNITY</span>
          <h1>Your Voice Matters</h1>
          <p>
            We value the ideas, questions, advice, and feedback of our
            parents and guardians. Together, we can support every learner.
          </p>
          <a href="#share-feedback" className="feedback-hero-link">
            Share Your Thoughts <Send size={17} />
          </a>
        </div>
        <div className="feedback-hero-icon">
          <MessageCircle size={105} strokeWidth={1} />
        </div>
      </section>

      <section className="feedback-intro">
        <span className="feedback-section-label">LET'S WORK TOGETHER</span>
        <h2>A Stronger School Through Communication</h2>
        <p>
          Your feedback helps the school understand what is working well
          and where improvements may be needed. Please share your thoughts
          respectfully and constructively.
        </p>
      </section>

      <section className="feedback-main" id="share-feedback">
        <div className="feedback-form-panel">
          <span className="feedback-section-label">GET INVOLVED</span>
          <h2>Share Your Feedback</h2>
          <p className="feedback-form-description">
            Complete the form below to send a message to the school.
            Messages are reviewed before they appear publicly.
          </p>

          {notice && (
            <div
              className={`feedback-notice feedback-notice-${notice.type}`}
              role="status"
            >
              {notice.type === "success" ? (
                <CheckCircle2 size={20} />
              ) : (
                <AlertCircle size={20} />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          <form className="feedback-form" onSubmit={handleSubmit}>
            <label htmlFor="feedback-name">Your name</label>
            <input
              id="feedback-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Enter your name"
              maxLength={100}
              autoComplete="name"
              required
            />

            <label htmlFor="feedback-message">Your message</label>
            <textarea
              id="feedback-message"
              name="message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Share your question, feedback, or advice..."
              rows={6}
              maxLength={3000}
              required
            />

            <div className="feedback-character-count">
              {message.length}/3000 characters
            </div>

            <button
              className="feedback-submit"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Submit Feedback"}
              {submitting ? (
                <RefreshCw className="feedback-spin" size={18} />
              ) : (
                <Send size={18} />
              )}
            </button>
          </form>
        </div>

        <aside className="feedback-guidance">
          <div className="feedback-guidance-icon">
            <Heart size={29} />
          </div>
          <h3>Every contribution counts</h3>
          <p>
            Parents and guardians are important partners in education.
            Your suggestions can help strengthen communication and
            improve the school community.
          </p>

          <div className="feedback-guidance-item">
            <CheckCircle2 size={19} />
            <span>Share constructive suggestions</span>
          </div>
          <div className="feedback-guidance-item">
            <CheckCircle2 size={19} />
            <span>Ask questions respectfully</span>
          </div>
          <div className="feedback-guidance-item">
            <CheckCircle2 size={19} />
            <span>Help us identify areas for improvement</span>
          </div>
        </aside>
      </section>

      <section className="feedback-approved">
        <div className="feedback-approved-heading">
          <span className="feedback-section-label">COMMUNITY VOICES</span>
          <h2>Parent Feedback</h2>
          <p>Messages approved for public display by the school.</p>
        </div>

        {loading && (
          <div className="feedback-state">
            <RefreshCw className="feedback-spin" size={28} />
            <p>Loading approved messages...</p>
          </div>
        )}

        {!loading && loadError && (
          <div className="feedback-state">
            <AlertCircle size={28} />
            <p>{loadError}</p>
            <button onClick={fetchFeedback} className="feedback-retry">
              Try again
            </button>
          </div>
        )}

        {!loading && !loadError && feedback.length === 0 && (
          <div className="feedback-state">
            <MessageCircle size={30} />
            <h3>Be the first to share</h3>
            <p>
              There are no approved public messages yet. You can submit
              feedback using the form above.
            </p>
          </div>
        )}

        {!loading && !loadError && feedback.length > 0 && (
          <div className="feedback-cards">
            {feedback.map((item) => (
              <article className="feedback-card" key={item.id}>
                <Quote size={28} className="feedback-quote-icon" />
                <p>{item.message}</p>
                <div className="feedback-author">
                  <span className="feedback-avatar">
                    {(item.name || "P").trim().charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <strong>{item.name || "Parent or Guardian"}</strong>
                    <span>School community</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Feedback;
