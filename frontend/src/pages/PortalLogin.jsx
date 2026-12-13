import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, GraduationCap, LockKeyhole } from "lucide-react";
import api from "../api/client";
import Navbar from "../components/Navbar";
import "./ResultsPortal.css";

function PortalLogin({ role }) {
  const navigate = useNavigate();
  const isStaffLogin = ["admin", "headmaster", "teacher", "staff"].includes(role);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.get("portal/csrf/");
      const { data } = await api.post("portal/login/", { identifier, password });
      const wrongRole = role === "staff"
        ? data.role === "student"
        : role !== "student" && data.role !== role;
      if (wrongRole) {
        setError(role === "staff"
          ? "This sign-in page is for school staff."
          : `This sign-in page is for ${role === "admin" ? "administrators" : `${role}s`}.`);
        await api.post("portal/logout/");
        return;
      }
      if (data.role === "admin") {
        navigate("/admin", { replace: true });
      } else if (data.role === "headmaster") {
        navigate("/headmaster", { replace: true });
      } else if (data.role === "teacher") {
        navigate("/teacher", { replace: true });
      } else {
        navigate(data.must_change_password ? "/student/password" : "/student/results", {
          replace: true,
        });
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          "Unable to sign in. Check your details and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {isStaffLogin
        ? <div className="portal-navbar"><Navbar /></div>
        : <Navbar />}
      <main className={`portal-login-page ${isStaffLogin ? "" : "student-login-page"}`}>
        <section className="portal-login-card">
          <Link className="portal-back-link" to="/">
            <ArrowLeft size={17} /> Back to school website
          </Link>
          <div className="portal-emblem">
            {isStaffLogin ? <LockKeyhole size={28} /> : <GraduationCap size={32} />}
          </div>
          <span className="portal-eyebrow">MABAMBA SCHOOL</span>
          <h1>{isStaffLogin ? (role === "staff" ? "Staff sign in" : `${role[0].toUpperCase()}${role.slice(1)} sign in`) : "Student results"}</h1>
          <p>
            {isStaffLogin
              ? "Sign in with the staff account provided by your school. You will be taken to your role-based workspace."
              : "Use your registration number or full name to view your results."}
          </p>
          <form onSubmit={submit} className="portal-form">
            <label htmlFor="portal-identifier">
              {isStaffLogin ? "Staff username" : "Registration number or full name"}
            </label>
            <input
              id="portal-identifier"
              autoComplete="username"
              required
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={isStaffLogin ? "Username" : "e.g. MB001 or Amina Mushi"}
            />
            <label htmlFor="portal-password">Password</label>
            <input
              id="portal-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
            />
            {error && <div className="portal-alert" role="alert">{error}</div>}
            <button className="portal-primary-button" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
          {!isStaffLogin && (
            <p className="portal-login-footnote">
              If another student shares your name, sign in with your registration number.
            </p>
          )}
        </section>
      </main>
    </>
  );
}

export default PortalLogin;
