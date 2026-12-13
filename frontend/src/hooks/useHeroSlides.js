import { useCallback, useEffect, useState } from "react";
import api from "../api/client";

export default function useHeroSlides() {
  const [slides, setSlides] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let isMounted = true;

    api.get("hero-slides/")
      .then(({ data }) => {
        const result = Array.isArray(data) ? data : data.results || [];
        if (isMounted) setSlides(result.filter((slide) => slide.image));
      })
      .catch(() => {
        if (isMounted) setSlides([]);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (slides.length < 2) return undefined;

    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [slides.length]);

  const showSlide = useCallback((index) => {
    setActiveIndex((index + slides.length) % slides.length);
  }, [slides.length]);

  return { slides, activeIndex, showSlide };
}
