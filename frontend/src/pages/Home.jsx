
import { Link } from "react-router-dom";
import useHeroSlides from "../hooks/useHeroSlides";
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  School,
  Sparkles,
} 
from "lucide-react";
import "./Home.css";

function Home() {
  const { slides: heroImages, activeIndex: activeImage, showSlide: showImage } = useHeroSlides();

  return (
    <div className="home-page">
      <section className="home-hero">
        {heroImages.length > 0 && <div className="hero-image-slider" aria-label="School highlights">
          {heroImages.map((image, index) => (
            <div
              className={`hero-slide${index === activeImage ? " is-active" : ""}`}
              key={image.id || image.image}
              aria-hidden={index !== activeImage}
            >
              <img src={image.image} alt={image.title} />
              <div className="hero-slide-shade" />
              <span className="hero-slide-caption">{image.subtitle || image.title}</span>
            </div>
          ))}
          {heroImages.length > 1 && <div className="hero-slider-controls">
            <button
              type="button"
              aria-label="Show previous school photo"
              onClick={() => showImage(activeImage - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <div className="hero-slider-dots" aria-label={`Photo ${activeImage + 1} of ${heroImages.length}`}>
              {heroImages.map((image, index) => (
                <button
                  type="button"
                  key={image.id || image.image}
                  className={index === activeImage ? "is-active" : ""}
                  aria-label={`Show photo ${index + 1}`}
                  aria-pressed={index === activeImage}
                  onClick={() => showImage(index)}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="Show next school photo"
              onClick={() => showImage(activeImage + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>}
        </div>}

        <div className="hero-overlay" />

        <div className="hero-content">
          <div className="hero-eyebrow">
            <Sparkles size={16} />
            <span>EDUCATION • DISCIPLINE • EXCELLENCE</span>
          </div>
          <h1>
            Empowering Girls.
            <br />
            <span>Inspiring the Future.</span>
          </h1>
        </div>
      </section>

      <section className="hero-details">
        <div className="hero-details-inner">
          <div className="hero-details-copy">
            <p className="hero-description">
              Welcome to Bonconscili Mabamba Girls Secondary School, where
              knowledge, character, and ambition come together to prepare
              young women for a brighter tomorrow.
            </p>

            <div className="hero-actions">
              <Link to="/about" className="hero-button hero-button-primary">
                Discover Our School
                <ArrowRight size={19} />
              </Link>

              <Link to="/academics" className="hero-button hero-button-secondary">
                <BookOpen size={18} />
                Explore Academics
              </Link>
            </div>
          </div>

          <div className="hero-values">
            <div className="hero-value">
              <span className="value-icon"><GraduationCap size={21} /></span>
              <span>
                <strong>Quality Education</strong>
                <small>Building knowledge</small>
              </span>
            </div>

            <div className="hero-value">
              <span className="value-icon"><School size={21} /></span>
              <span>
                <strong>Character & Values</strong>
                <small>Growing with purpose</small>
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
