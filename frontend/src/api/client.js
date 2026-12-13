
import axios from "axios";

const api = axios.create({
  baseURL:"/api/",
  timeout: 15000,
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

api.interceptors.request.use((config) => {
  const csrfToken = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("csrftoken="))
    ?.split("=")
    .slice(1)
    .join("=");

  if (csrfToken) config.headers["X-CSRFToken"] = decodeURIComponent(csrfToken);
  return config;
});

export default api;
