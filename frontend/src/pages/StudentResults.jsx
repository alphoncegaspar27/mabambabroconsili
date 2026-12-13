import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Download,
  GraduationCap,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Printer,
  BookOpenCheck,
  UserRound,
  Users,
} from "lucide-react";
import api from "../api/client";
import Navbar from "../components/Navbar";
import "./ResultsPortal.css";

function StudentPortalNavbar() {
  return (
    <div className="portal-navbar">
      <Navbar />
    </div>
  );
}

function StudentResults({ changePassword = false }) {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("profile");
  const [student, setStudent] = useState(null);
  const [profile, setProfile] = useState(null);
  const [results, setResults] = useState([]);
  const [classPositions, setClassPositions] = useState([]);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState("");
  const [selectedStudyClass, setSelectedStudyClass] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data: session } = await api.get("portal/session/");
        if (session.role !== "student") {
          navigate(session.role === "admin" ? "/admin" : "/student/login", { replace: true });
          return;
        }
        if (!active) return;
        setStudent(session);
        if (changePassword) return;
        const { data } = await api.get("portal/student/results/");
        if (!active) return;
        setStudent(data.student);
        setProfile(data.profile);
        setResults(data.results);
        setClassPositions(data.class_positions || []);
        const latestYear = Math.max(
          ...data.results.map((result) => Number(result.academic_year)),
        );
        const latestYearResults = data.results.filter(
          (result) => Number(result.academic_year) === latestYear,
        );
        const latestResult = latestYearResults.find(
          (result) => result.student_class === data.student.student_class,
        ) || [...latestYearResults].sort(
          (left, right) => right.created_at.localeCompare(left.created_at),
        )[0];
        setSelectedAcademicYear(latestResult ? String(latestResult.academic_year) : "");
        setSelectedStudyClass(latestResult?.student_class || "");
      } catch (requestError) {
        if (active) {
          if (requestError.response?.status === 403 && !changePassword) {
            navigate("/student/password", { replace: true });
            return;
          }
          if (requestError.response?.status === 401) {
            navigate("/student/login", { replace: true });
            return;
          }
          setError(requestError.response?.data?.detail || "Unable to load your account.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [changePassword, navigate]);

  async function submitPassword(event) {
    event.preventDefault();
    setError("");
    setSavingPassword(true);
    try {
      await api.post("portal/change-password/", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      navigate("/student/results", { replace: true });
    } catch (requestError) {
      const data = requestError.response?.data;
      setError(
        data?.new_password?.join(" ") ||
          data?.current_password?.join(" ") ||
          data?.detail ||
          "Unable to change your password.",
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function signOut() {
    try {
      await api.post("portal/logout/");
    } finally {
      navigate("/student/login", { replace: true });
    }
  }

  const studyClasses = [...new Set(results.map((result) => result.student_class).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  const terms = [...new Set(results
    .filter((result) => !selectedStudyClass || result.student_class === selectedStudyClass)
    .map((result) => result.term))]
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  const academicYears = [...new Set(results
    .filter((result) => (
      (!selectedStudyClass || result.student_class === selectedStudyClass) &&
      (!selectedTerm || result.term === selectedTerm)
    ))
    .map((result) => String(result.academic_year)))]
    .sort((left, right) => Number(right) - Number(left));
  const filteredResults = results.filter((result) => (
    (!selectedAcademicYear || String(result.academic_year) === selectedAcademicYear) &&
    (!selectedStudyClass || result.student_class === selectedStudyClass) &&
    (!selectedTerm || result.term === selectedTerm)
  ));
  const average = filteredResults.length
    ? filteredResults.reduce((total, result) => total + Number(result.marks), 0) / filteredResults.length
    : null;
  const matchingPosition = classPositions.find((position) => (
    Number(position.academic_year) === Number(selectedAcademicYear) &&
    position.student_class === selectedStudyClass &&
    position.term === selectedTerm
  ));

  function downloadResultSlip() {
    const params = new URLSearchParams();
    if (selectedAcademicYear) params.set("academic_year", selectedAcademicYear);
    if (selectedStudyClass) params.set("student_class", selectedStudyClass);
    if (selectedTerm) params.set("term", selectedTerm);
    const query = params.toString();
    window.location.assign(`/api/portal/student/results/slip.pdf${query ? `?${query}` : ""}`);
  }

  if (loading) {
    return (
      <>
        <StudentPortalNavbar />
        <main className="portal-loading"><span className="portal-spinner" /> Loading your account...</main>
      </>
    );
  }

  if (changePassword) {
    return (
      <>
        <StudentPortalNavbar />
        <main className="portal-login-page student-password-page">
          <section className="portal-login-card">
            <div className="portal-emblem"><GraduationCap size={32} /></div>
            <span className="portal-eyebrow">FIRST SIGN IN</span>
            <h1>Set a new password</h1>
            <p>Your temporary password must be changed before results can be viewed.</p>
            <form onSubmit={submitPassword} className="portal-form">
              <label htmlFor="current-password">Temporary password</label>
              <input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
              <label htmlFor="new-password">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              {error && <div className="portal-alert" role="alert">{error}</div>}
              <button className="portal-primary-button" disabled={savingPassword}>{savingPassword ? "Saving..." : "Change password"}</button>
            </form>
            <button className="portal-text-button" type="button" onClick={signOut}>Sign out</button>
          </section>
        </main>
      </>
    );
  }

  return (
    <>
    <StudentPortalNavbar />
    <main className="student-results-page">
      <aside className="student-portal-sidebar">
        <Link to="/" className="student-sidebar-brand">
          <span><GraduationCap size={23} /></span>
          <div><strong>Mabamba School</strong><small>STUDENT PORTAL</small></div>
        </Link>
        <div className="student-sidebar-profile">
          <span className="student-sidebar-avatar">
            {student?.profile_photo_url
              ? <img src={student.profile_photo_url} alt="" />
              : student?.full_name?.charAt(0) || "S"}
          </span>
          <div><strong>{student?.full_name}</strong><small>{student?.registration_number}</small></div>
        </div>
        <span className="student-sidebar-label">MY PORTAL</span>
        <nav className="student-portal-nav" aria-label="Student portal">
          <button
            type="button"
            className={activeSection === "profile" ? "active" : ""}
            aria-current={activeSection === "profile" ? "page" : undefined}
            onClick={() => setActiveSection("profile")}
          >
            <UserRound size={18} /><span>My Information</span>
          </button>
          <button
            type="button"
            className={activeSection === "results" ? "active" : ""}
            aria-current={activeSection === "results" ? "page" : undefined}
            onClick={() => setActiveSection("results")}
          >
            <BookOpenCheck size={18} /><span>My Results</span>
            <span className="student-nav-count">{results.length}</span>
          </button>
        </nav>
        <div className="student-sidebar-footer">
          <span>Your account information is private.</span>
          <button type="button" onClick={signOut}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>

      <div className="student-portal-main">
        <header className="student-results-header">
          <div>
            <span>Student Portal</span>
            <strong>{activeSection === "profile" ? "My Information" : "My Results"}</strong>
          </div>
          <Link to="/" className="student-results-brand">Bonconscili Mabamba</Link>
        </header>
        <section className="student-results-content">
          {error && <div className="portal-alert" role="alert">{error}</div>}
          {activeSection === "profile" ? (
            <>
              <div className="student-page-heading">
                <span className="portal-eyebrow">STUDENT PROFILE</span>
                <h1>Your information</h1>
                <p>Review your personal, family contact, and home details held by the school.</p>
              </div>
              {profile && <StudentProfile student={student} profile={profile} />}
            </>
          ) : (
            <>
              <div className="student-welcome">
                <div>
                  <span className="portal-eyebrow">ACADEMIC SUMMARY</span>
                  <h1>Your results</h1>
                </div>
                <button className="portal-primary-button result-download" type="button" onClick={downloadResultSlip}>
                  <Download size={17} /> Download result slip
                </button>
              </div>
              <section className="student-results-identity" aria-label="Student identity">
                <span className="student-identity-avatar">
                  {student?.profile_photo_url
                    ? <img src={student.profile_photo_url} alt="" />
                    : student?.full_name?.charAt(0) || "S"}
                </span>
                <div>
                  <span>RESULTS BELONG TO</span>
                  <strong>{student?.full_name || "Student"}</strong>
                  <small>
                    Registration: {student?.registration_number || "—"}
                    {student?.student_class ? ` · Current class: ${student.student_class}` : ""}
                  </small>
                </div>
              </section>
              <section className="student-result-filters" aria-label="Filter results">
                <label>
                  <span>Class</span>
                  <select value={selectedStudyClass} onChange={(event) => { setSelectedStudyClass(event.target.value); setSelectedTerm(""); setSelectedAcademicYear(""); }}>
                    <option value="">All classes</option>
                    {studyClasses.map((studyClass) => <option key={studyClass} value={studyClass}>{studyClass}</option>)}
                  </select>
                </label>
                <label>
                  <span>Term</span>
                  <select value={selectedTerm} onChange={(event) => { setSelectedTerm(event.target.value); setSelectedAcademicYear(""); }}>
                    <option value="">All terms</option>
                    {terms.map((term) => <option key={term} value={term}>{term}</option>)}
                  </select>
                </label>
                <label>
                  <span>Academic year</span>
                  <select value={selectedAcademicYear} onChange={(event) => setSelectedAcademicYear(event.target.value)}>
                    <option value="">All years</option>
                    {academicYears.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                </label>
              </section>
              <section className="student-summary-grid">
                <article className="student-average-card">
                  <div><span>Average for selected results</span><strong>{average === null ? "—" : `${average.toFixed(2)}%`}</strong></div>
                  <Printer size={25} />
                </article>
                <article className="student-position-card">
                  <div>
                    <span>Position in selected class / year</span>
                    <strong>{matchingPosition ? `${matchingPosition.position} / ${matchingPosition.class_size}` : "—"}</strong>
                  </div>
                </article>
              </section>
              <section className="student-results-card">
                <div className="student-results-title">
                  <div><h2>Subject results</h2><p>Showing results for the selected year of study and term.</p></div>
                  <span>{filteredResults.length} {filteredResults.length === 1 ? "subject" : "subjects"}</span>
                </div>
                {filteredResults.length ? (
                  <div className="student-table-wrap">
                    <table className="student-table">
                      <thead><tr><th>Subject</th><th>Marks</th><th>Grade</th><th>Year of study</th><th>Academic year</th><th>Term</th></tr></thead>
                      <tbody>{filteredResults.map((result) => (
                        <tr key={result.id}><td>{result.subject}</td><td>{Number(result.marks).toFixed(2)}</td><td><span className="grade-pill">{result.grade}</span></td><td>{result.student_class || "—"}</td><td>{result.academic_year}</td><td>{result.term}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <div className="student-empty">{results.length ? "No results match these filters." : "No results have been added to your account yet."}</div>}
              </section>
            </>
          )}
        </section>
      </div>
    </main>
    </>
  );
}

function StudentProfile({ student, profile }) {
  const family = [
    { label: "Father", name: profile.father_name, phone: profile.father_phone },
    { label: "Mother", name: profile.mother_name, phone: profile.mother_phone },
    {
      label: profile.guardian_relationship
        ? `Guardian · ${profile.guardian_relationship}`
        : "Guardian",
      name: profile.guardian_name,
      phone: profile.guardian_phone,
    },
  ].filter((contact) => contact.name || contact.phone);
  const location = [
    profile.home_address,
    profile.ward_or_village,
    profile.district,
    profile.region,
  ].filter(Boolean);

  return (
    <section className="student-profile-card">
      <div className="student-profile-heading">
        <span className="student-profile-icon"><Users size={19} /></span>
        <div>
          <h2>Your information</h2>
          <p>Your contact and home details on file with the school.</p>
        </div>
      </div>
      <div className="student-profile-grid">
        <div className="student-profile-group">
          <h3>Student details</h3>
          <ProfileLine icon={UserRound} label="Full name" value={student?.full_name || "—"} />
          <ProfileLine icon={BookOpenCheck} label="Registration number" value={student?.registration_number || "—"} />
          {student?.student_class && <ProfileLine icon={BookOpenCheck} label="Class" value={student.student_class} />}
          {profile.phone && <ProfileLine icon={Phone} label="Phone" value={profile.phone} />}
          {profile.email && <ProfileLine icon={Mail} label="Email" value={profile.email} />}
        </div>
        <div className="student-profile-group">
          <h3>Parent / guardian contacts</h3>
          {family.map((contact) => (
            <ProfileLine
              key={contact.label}
              icon={Phone}
              label={contact.label}
              value={[contact.name, contact.phone].filter(Boolean).join(" · ")}
            />
          ))}
          {!family.length && (
            <p className="profile-not-provided">No contact details have been added yet.</p>
          )}
        </div>
        <div className="student-profile-group">
          <h3>Home location</h3>
          {location.length ? (
            <ProfileLine icon={MapPin} label="Address" value={location.join(", ")} />
          ) : (
            <p className="profile-not-provided">No home location has been added yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function ProfileLine({ icon: Icon, label, value }) {
  return (
    <div className="profile-line">
      <span className="profile-line-icon"><Icon size={15} /></span>
      <div><span>{label}</span><strong>{value}</strong></div>
    </div>
  );
}

export default StudentResults;
