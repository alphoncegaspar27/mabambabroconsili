
import { useEffect, useState } from "react";
import {
  BookOpen,
  Heart,
  Target,
  Eye,
  ShieldCheck,
  Users,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import useHeroSlides from "../hooks/useHeroSlides";
import useSchoolInfo from "../hooks/useSchoolInfo";
import api from "../api/client";
import "./About.css";

const coreValueIcons = [ShieldCheck, BookOpen, Heart, Users];

function parseCoreValues(rawValues = "") {
  let entries = rawValues
    .split(/\r?\n|;/)
    .map((entry) => entry.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

  if (entries.length === 1 && !/[:—–]/.test(entries[0]) && entries[0].includes(",")) {
    entries = entries[0].split(",").map((entry) => entry.trim()).filter(Boolean);
  }

  return entries.map((entry) => {
    const separator = entry.search(/[:—–]/);
    return separator < 0
      ? { title: entry, description: "" }
      : {
          title: entry.slice(0, separator).trim(),
          description: entry.slice(separator + 1).trim(),
        };
  });
}

function About() {
  const { slides, activeIndex, showSlide } = useHeroSlides();
  const { school } = useSchoolInfo();
  const [leaders, setLeaders] = useState([]);
  const [leadersError, setLeadersError] = useState("");
  const schoolName = school?.name || "Bonconscili Mabamba Girls Secondary School";
  const coreValues = parseCoreValues(school?.core_values);
  const roleOrder = { headmaster: 0, second_master: 1, academic_master: 2 };
  const orderedLeaders = [...leaders].sort(
    (left, right) => roleOrder[left.role] - roleOrder[right.role],
  );

  useEffect(() => {
    let active = true;
    api.get("school-leaders/")
      .then(({ data }) => {
        if (active) setLeaders(data);
      })
      .catch(() => {
        if (active) setLeadersError("School leadership profiles are currently unavailable.");
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="about-page">
      <section className="about-hero">
        <div className="about-hero-overlay" />
        <div className="about-hero-content">
          <span className="about-eyebrow">GET TO KNOW US</span>
          <h1>About Our School</h1>
          <p>
            Inspiring young women through education, character,
            and the confidence to shape their future.
          </p>
          <span className="about-breadcrumb">Home / Our School</span>
        </div>
      </section>

      <section className="about-introduction">
        <div className="about-intro-image">
          {slides.length > 0 && <div className="about-image-slides" aria-label="School learning highlights">
            {slides.map((slide, index) => (
              <div
                className={`about-image-slide${index === activeIndex ? " is-active" : ""}`}
                key={slide.id || slide.image}
                aria-hidden={index !== activeIndex}
              >
                <img src={slide.image} alt={slide.title} />
              </div>
            ))}
            {slides.length > 1 && <>
              <div className="about-image-slide-dots">
                {slides.map((slide, index) => (
                  <button
                    type="button"
                    key={slide.id || slide.image}
                    className={index === activeIndex ? "is-active" : ""}
                    aria-label={`Show school photo ${index + 1}`}
                    aria-pressed={index === activeIndex}
                    onClick={() => showSlide(index)}
                  />
                ))}
              </div>
              <div className="about-image-slide-arrows">
                <button type="button" aria-label="Previous school photo" onClick={() => showSlide(activeIndex - 1)}>
                  <ChevronLeft size={18} />
                </button>
                <button type="button" aria-label="Next school photo" onClick={() => showSlide(activeIndex + 1)}>
                  <ChevronRight size={18} />
                </button>
              </div>
            </>}
          </div>}
          <div className="about-image-caption">
            <GraduationCap size={25} />
            <span>Learning today. Leading tomorrow.</span>
          </div>
        </div>

        <div className="about-intro-content">
          <span className="about-section-label">WELCOME TO OUR SCHOOL</span>
          <h2>Building Knowledge. Shaping Character.</h2>
          <p>
            {school?.history?.trim() || `${schoolName} is committed to providing an environment where girls can learn, grow, discover their potential, and prepare for the opportunities and responsibilities of the future.`}
          </p>
          <p>
            We believe that education goes beyond the classroom. It
            includes discipline, confidence, responsibility, respect,
            and the development of each student's abilities.
          </p>

          <div className="about-highlight">
            <span className="about-highlight-icon">
              <GraduationCap size={24} />
            </span>
            <div>
              <strong>Our Commitment</strong>
              <p>
                Supporting every learner to pursue knowledge and
                develop a strong foundation for life.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="about-purpose">
        <div className="about-purpose-heading">
          <span className="about-section-label">OUR PURPOSE</span>
          <h2>What Guides Us</h2>
          <p>
            Our purpose and direction shape the learning community
            we work to build every day.
          </p>
        </div>

        <div className="about-purpose-grid">
          <article className="purpose-card">
            <span className="purpose-icon">
              <Eye size={27} />
            </span>
            <span className="purpose-overline">OUR VISION</span>
            <h3>A Brighter Future</h3>
            <p>
              {school?.vision?.trim() || "To nurture capable, confident, and responsible young women prepared to contribute positively to society."}
            </p>
          </article>

          <article className="purpose-card purpose-card-featured">
            <span className="purpose-icon">
              <Target size={27} />
            </span>
            <span className="purpose-overline">OUR MISSION</span>
            <h3>Education with Purpose</h3>
            <p>
              {school?.mission?.trim() || "To support quality learning, discipline, personal development, and the pursuit of academic excellence."}
            </p>
          </article>

          <article className="purpose-card">
            <span className="purpose-icon">
              <Heart size={27} />
            </span>
            <span className="purpose-overline">OUR MOTTO</span>
            <h3>Guided by Values</h3>
            <p>
              {school?.motto?.trim() || "We encourage learners to approach their education with commitment, respect, integrity, and ambition."}
            </p>
          </article>
        </div>
      </section>

      <section className="about-values">
        <div className="about-values-heading">
          <span className="about-section-label">WHAT WE STAND FOR</span>
          <h2>Our Core Values</h2>
          <p>
            The principles that help shape our school community
            and guide the way we learn and work together.
          </p>
        </div>

        <div className="about-values-grid">
          {coreValues.length > 0 ? coreValues.map((value, index) => {
            const Icon = coreValueIcons[index % coreValueIcons.length];

            return (
              <article className="value-card" key={value.title}>
                <span className="value-card-icon">
                  <Icon size={24} />
                </span>
                <h3>{value.title}</h3>
                {value.description && <p>{value.description}</p>}
              </article>
            );
          }) : (
            <article className="value-card">
              <span className="value-card-icon"><BookOpen size={24} /></span>
              <h3>Core values not added yet</h3>
              <p>Add the school’s core values in School Info in the admin.</p>
            </article>
          )}
        </div>
      </section>

      <section className="about-leadership">
        <div className="about-leadership-heading">
          <span className="about-section-label">OUR LEADERSHIP</span>
          <h2>Guiding Our School</h2>
          <p>Meet the people supporting our students, staff, and academic community.</p>
        </div>
        {leadersError ? (
          <p className="about-leadership-empty" role="status">{leadersError}</p>
        ) : orderedLeaders.length ? (
          <div className="about-leadership-grid">
            {orderedLeaders.map((leader) => (
              <article className="school-leader-card" key={leader.id}>
                <div className="school-leader-photo">
                  <img src={leader.photo} alt={leader.full_name} />
                  <span>{leader.role_label}</span>
                </div>
                <div className="school-leader-details">
                  <h3>{leader.full_name}</h3>
                  {leader.biography && <p>{leader.biography}</p>}
                  <div className="school-leader-contacts">
                    {leader.phone && <a href={`tel:${leader.phone}`}>{leader.phone}</a>}
                    {leader.email && <a href={`mailto:${leader.email}`}>{leader.email}</a>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="about-leadership-empty">School leadership profiles will appear here once they are added by the school.</p>
        )}
      </section>

      <section className="about-cta">
        <div>
          <span className="about-section-label">BE PART OF OUR COMMUNITY</span>
          <h2>Discover More About Our School</h2>
          <p>
            Explore our academic information and learn more about
            the opportunities available to our students.
          </p>
        </div>

      </section>
    </div>
  );
}

export default About;
