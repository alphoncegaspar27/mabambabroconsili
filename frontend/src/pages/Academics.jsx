
import { useEffect, useState } from "react";
import api from "../api/client";
import {
  BookOpen,
  GraduationCap,
  FileText,
  Download,
  ExternalLink,
  Search,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import "./Academics.css";

function Academics() {
  const [results, setResults] = useState([]);
  const [level, setLevel] = useState("");
  const [formLevel, setFormLevel] = useState("");
  const [year, setYear] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchResults() {
      setLoading(true);
      setError("");

      try {
        const params = {};

        if (level) params.level = level;
        if (formLevel) params.form_level = formLevel;
        if (year) params.year = year;

        const response = await api.get("results/", { params });

        if (!cancelled) {
          const data = response.data;
          setResults(Array.isArray(data) ? data : data.results ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            "We could not load the results. Please check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchResults();

    return () => {
      cancelled = true;
    };
  }, [level, formLevel, year]);

  const resetFilters = () => {
    setLevel("");
    setFormLevel("");
    setYear("");
  };

  const hasFilters = level || formLevel || year;

  return (
    <div className="academics-page">
      <section className="academics-hero">
        <div className="academics-hero-overlay" />

        <div className="academics-hero-content">
          <span className="academics-eyebrow">
            LEARNING • GROWTH • ACHIEVEMENT
          </span>

          <h1>
            Academics & <span>Results</span>
          </h1>

          <p>
            Explore published examination results and academic information
            for Bonconscili Mabamba Girls Secondary School.
          </p>

          <a href="#published-results" className="academics-hero-button">
            View Results
            <ExternalLink size={17} />
          </a>
        </div>
      </section>

      <section className="academics-intro">
        <div className="academics-intro-icon">
          <GraduationCap size={30} />
        </div>

        <div>
          <span className="academics-section-label">ACADEMIC INFORMATION</span>
          <h2>Supporting Every Student's Journey</h2>
          <p>
            Use the filters below to find published examination results
            by education level, form and year. Results are displayed
            when they have been published by the school administration.
          </p>
        </div>
      </section>

      <section className="results-section" id="published-results">
        <div className="results-heading">
          <div>
            <span className="academics-section-label">RESULTS LIBRARY</span>
            <h2>Published Examination Results</h2>
            <p>Choose your filters to find a specific examination.</p>
          </div>

          <div className="results-heading-icon">
            <BookOpen size={26} />
          </div>
        </div>

        <div className="results-filters">
          <div className="filter-field">
            <label htmlFor="level-filter">Education level</label>
            <select
              id="level-filter"
              value={level}
              onChange={(event) => setLevel(event.target.value)}
            >
              <option value="">All levels</option>
              <option value="O_LEVEL">O-Level</option>
              <option value="A_LEVEL">A-Level</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="form-filter">Form</label>
            <select
              id="form-filter"
              value={formLevel}
              onChange={(event) => setFormLevel(event.target.value)}
            >
              <option value="">All forms</option>
              {[1, 2, 3, 4, 5, 6].map((form) => (
                <option key={form} value={form}>
                  Form {form}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="year-filter">Year</label>
            <input
              id="year-filter"
              type="number"
              min="2000"
              max="2100"
              placeholder="e.g. 2025"
              value={year}
              onChange={(event) => setYear(event.target.value)}
            />
          </div>

          <button
            type="button"
            className="filter-reset"
            onClick={resetFilters}
            disabled={!hasFilters}
          >
            <RefreshCw size={16} />
            Reset
          </button>
        </div>

        <div className="results-status" aria-live="polite">
          {!loading && !error && (
            <span>
              {results.length} {results.length === 1 ? "result" : "results"} found
            </span>
          )}
        </div>

        {loading && (
          <div className="results-message">
            <span className="results-spinner" />
            <p>Loading published results...</p>
          </div>
        )}

        {!loading && error && (
          <div className="results-message results-error">
            <AlertCircle size={28} />
            <h3>Unable to load results</h3>
            <p>{error}</p>
            <button type="button" onClick={resetFilters}>
              Clear filters and retry
            </button>
          </div>
        )}

        {!loading && !error && results.length === 0 && (
          <div className="results-message">
            <Search size={30} />
            <h3>No published results found</h3>
            <p>
              Try changing your filters, or check again later for newly
              published results.
            </p>
            {hasFilters && (
              <button type="button" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
        )}

        {!loading && !error && results.length > 0 && (
          <div className="results-grid">
            {results.map((result) => {
              const documentUrl = result.document
                ? new URL(result.document, window.location.origin).href
                : null;

              return (
                <article className="result-card" key={result.id}>
                  <div className="result-card-top">
                    <span className="result-file-icon">
                      <FileText size={25} />
                    </span>
                    <span className="result-level">
                      {result.level === "A_LEVEL" ? "A-Level" : "O-Level"}
                    </span>
                  </div>

                  <h3>{result.title}</h3>

                  <p className="result-exam-name">
                    {result.exam_name || "Examination results"}
                  </p>

                  <div className="result-metadata">
                    <span>{`Form ${result.form_level}`}</span>
                    <span>{result.year}</span>
                  </div>

                  {documentUrl && (
                    <div className="result-actions">
                      <a
                        href={documentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="result-view-button"
                      >
                        View PDF
                        <ExternalLink size={16} />
                      </a>

                      <a
                        href={documentUrl}
                        download
                        className="result-download-button"
                        aria-label={`Download ${result.title}`}
                        title="Download PDF"
                      >
                        <Download size={17} />
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default Academics;
