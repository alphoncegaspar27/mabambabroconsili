import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpenCheck,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Plus,
  ShieldCheck,
} from "lucide-react";
import api from "../api/client";
import BulkResultEntry from "./BulkResultEntry";
import ClassTermResults from "./ClassTermResults";
import TeacherCsvImport from "./TeacherCsvImport";
import { getSubjectOptions } from "../subjects";
import "./TeacherDashboard.css";

const currentAcademicYear = new Date().getFullYear();

function TeacherDashboard() {
  const navigate = useNavigate();
  const [section, setSection] = useState("overview");
  const [dashboard, setDashboard] = useState(null);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [form, setForm] = useState({
    subject: "",
    marks: "",
    term: "",
    academic_year: currentAcademicYear,
  });
  const [requestClass, setRequestClass] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingProfilePhoto, setSavingProfilePhoto] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data: session } = await api.get("portal/session/");
        if (session.role !== "teacher") {
          navigate(
            session.role === "admin" ? "/admin" :
              session.role === "headmaster" ? "/headmaster" : "/staff/login",
            { replace: true },
          );
          return;
        }
        const [{ data }, { data: subjectData }] = await Promise.all([
          api.get("portal/teacher/dashboard/"),
          api.get("portal/results/bulk/"),
        ]);
        if (active) setDashboard(data);
        if (active) setAvailableSubjects(subjectData.subjects || []);
      } catch (requestError) {
        if (!active) return;
        if (requestError.response?.status === 401) {
          navigate("/staff/login", { replace: true });
        } else {
          setError(`Unable to load the teacher workspace. ${errorText(requestError)}`);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [navigate]);

  useEffect(() => {
    let active = true;
    async function loadStudents() {
      setStudents([]);
      setSelectedStudent("");
      if (!studentClass) return;
      try {
        const { data } = await api.get("portal/teacher/students/", {
          params: { class: studentClass },
        });
        if (active) setStudents(data);
      } catch (requestError) {
        if (active) setError(errorText(requestError));
      }
    }
    loadStudents();
    return () => { active = false; };
  }, [studentClass]);

  async function saveResult(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const { data } = await api.post("portal/teacher/results/", {
        ...form,
        registration_number: students.find(
          (student) => String(student.id) === selectedStudent,
        )?.registration_number,
      });
      setDashboard((current) => ({
        ...current,
        results: [data, ...(current?.results || [])],
      }));
      setForm({
        subject: "",
        marks: "",
        term: "",
        academic_year: currentAcademicYear,
      });
      setNotice("Result saved.");
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function refreshAfterImport() {
    try {
      const { data } = await api.get("portal/teacher/dashboard/");
      setDashboard(data);
    } catch (requestError) {
      setError(`Results were imported, but the dashboard could not refresh. ${errorText(requestError)}`);
    }
  }

  async function requestClassAccess(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("portal/teacher/access-requests/", {
        student_class: requestClass,
      });
      setDashboard((current) => ({
        ...current,
        access_requests: [data, ...(current?.access_requests || [])],
      }));
      setRequestClass("");
      setNotice("Your request has been sent to the headmaster.");
    } catch (requestError) {
      setError(errorText(requestError));
    }
  }

  async function uploadProfilePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const payload = new FormData();
    payload.append("profile_photo", file);
    setError("");
    setNotice("");
    setSavingProfilePhoto(true);
    try {
      const { data } = await api.patch("portal/profile/", payload);
      setDashboard((current) => ({ ...current, profile_photo_url: data.profile_photo_url }));
      setNotice("Profile photo updated.");
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setSavingProfilePhoto(false);
      event.target.value = "";
    }
  }

  async function signOut() {
    try {
      await api.post("portal/logout/");
    } finally {
      navigate("/staff/login", { replace: true });
    }
  }

  if (loading) {
    return <main className="teacher-loading"><span className="portal-spinner" /> Loading teacher workspace...</main>;
  }
  if (!dashboard) {
    return (
      <main className="teacher-loading">
        <div role="alert">{error || "Unable to load the teacher workspace."}</div>
        <button className="teacher-primary" type="button" onClick={() => window.location.reload()}>Try again</button>
      </main>
    );
  }

  const assignedClasses = dashboard.assigned_classes || [];
  const requestableClasses = (dashboard.available_classes || []).filter(
    (item) => !assignedClasses.some((assigned) => assigned.toLowerCase() === item.toLowerCase()),
  );
  const navigation = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "add-result", label: "Add a result", icon: Plus },
    { id: "bulk-results", label: "Bulk results", icon: FileSpreadsheet },
    { id: "import-results", label: "Import CSV results", icon: FileSpreadsheet },
    { id: "results", label: "Results by class", icon: BookOpenCheck },
    { id: "access", label: "Class access", icon: ShieldCheck },
  ];
  const subjectOptions = getSubjectOptions(availableSubjects);

  return (
    <div className="teacher-shell">
      <aside className="teacher-sidebar">
        <div className="teacher-brand">
          <span><GraduationCap size={22} /></span>
          <div><strong>Mabamba</strong><small>TEACHER WORKSPACE</small></div>
        </div>
        <div className="teacher-identity">
          <span className="teacher-avatar">{dashboard.profile_photo_url ? <img src={dashboard.profile_photo_url} alt="" /> : dashboard.name.slice(0, 1).toUpperCase()}</span>
          <div><strong>{dashboard.name}</strong><small>Teacher</small></div>
          <label className="teacher-photo-upload">{savingProfilePhoto ? "Saving..." : "Change photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={savingProfilePhoto} onChange={uploadProfilePhoto} />
          </label>
        </div>
        <nav className="teacher-nav" aria-label="Teacher workspace">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={section === id ? "active" : ""}
              onClick={() => { setSection(id); setError(""); setNotice(""); }}
            >
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <button className="teacher-logout" type="button" onClick={signOut}>
          <LogOut size={18} /> Sign out
        </button>
      </aside>

      <main className="teacher-main">
        <header className="teacher-header">
          <div><span>STAFF PORTAL</span><h1>{navigation.find((item) => item.id === section)?.label}</h1></div>
          <span className="teacher-header-name">{dashboard.name}</span>
        </header>
        <div className="teacher-content">
          {error && <div className="teacher-alert" role="alert">{error}</div>}
          {notice && <div className="teacher-notice" role="status">{notice}</div>}

          {section === "overview" && (
            <>
              <div className="teacher-welcome">
                <div><h2>Welcome, {dashboard.name}</h2><p>Review school results and enter marks for your assigned classes.</p></div>
                <button className="teacher-primary" type="button" onClick={() => setSection("add-result")}><Plus size={17} /> Add result</button>
              </div>
              <div className="teacher-summary-grid">
                <article><span>Assigned classes</span><strong>{assignedClasses.length}</strong><small>{assignedClasses.join(", ") || "No classes assigned yet"}</small></article>
                <article><span>School results</span><strong>{dashboard.results.length}</strong><small>All classes · school-wide view</small></article>
                <article><span>Access requests</span><strong>{dashboard.access_requests.length}</strong><small>Requests sent to the headmaster</small></article>
              </div>
              <section className="teacher-card">
                <div className="teacher-card-heading"><div><h2>Your assigned classes</h2><p>You can enter results only for students in these classes.</p></div></div>
                {assignedClasses.length
                  ? <div className="teacher-class-list">{assignedClasses.map((item) => <span key={item}>{item}</span>)}</div>
                  : <p className="teacher-empty">No classes have been assigned. Contact the headmaster or request class access.</p>}
              </section>
            </>
          )}

          {section === "add-result" && (
            <section className="teacher-card teacher-form-card">
              <div className="teacher-card-heading"><div><h2>Enter student results</h2><p>Student selection is limited to your assigned classes.</p></div></div>
              {!assignedClasses.length ? (
                <p className="teacher-empty">You need an approved class assignment before entering results.</p>
              ) : (
                <form className="teacher-form" onSubmit={saveResult}>
                  <label>Assigned class
                    <select required value={studentClass} onChange={(event) => setStudentClass(event.target.value)}>
                      <option value="">Choose a class</option>
                      {assignedClasses.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <label>Student
                    <select required value={selectedStudent} onChange={(event) => setSelectedStudent(event.target.value)} disabled={!students.length}>
                      <option value="">{students.length ? "Choose a student" : "Choose a class first"}</option>
                      {students.map((student) => <option key={student.id} value={student.id}>{student.full_name} · {student.registration_number}</option>)}
                    </select>
                  </label>
                  <label>Subject
                    <select required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}>
                      <option value="">Choose a subject</option>
                      {subjectOptions.map((subject) => (
                        <option key={subject} value={subject}>{subject}</option>
                      ))}
                    </select>
                  </label>
                  <label>Marks
                    <input required type="number" min="0" max="100" step="0.01" value={form.marks} onChange={(event) => setForm({ ...form, marks: event.target.value })} />
                  </label>
                  <label>Term
                    <input required maxLength={60} value={form.term} onChange={(event) => setForm({ ...form, term: event.target.value })} placeholder="e.g. Term 1" />
                  </label>
                  <label>Academic year
                    <input required type="number" min="2000" max={currentAcademicYear + 1} value={form.academic_year} onChange={(event) => setForm({ ...form, academic_year: event.target.value })} />
                  </label>
                  <button className="teacher-primary" type="submit" disabled={saving || !selectedStudent}>
                    <Plus size={17} /> {saving ? "Saving..." : "Save result"}
                  </button>
                </form>
              )}
            </section>
          )}

          {section === "bulk-results" && <BulkResultEntry />}

          {section === "import-results" && <TeacherCsvImport onImported={refreshAfterImport} />}

          {section === "results" && (
            <ClassTermResults results={dashboard?.results || []} />
          )}

          {section === "access" && (
            <div className="teacher-access-grid">
              <section className="teacher-card">
                <div className="teacher-card-heading"><div><h2>Request another class</h2><p>The headmaster must approve new result-entry access.</p></div></div>
                <form className="teacher-request-form" onSubmit={requestClassAccess}>
                  <label>Class
                    <select required value={requestClass} onChange={(event) => setRequestClass(event.target.value)}>
                      <option value="">Choose a class</option>
                      {requestableClasses.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <button className="teacher-primary" type="submit" disabled={!requestableClasses.length}><ShieldCheck size={17} /> Send request</button>
                </form>
                {!requestableClasses.length && <p className="teacher-empty">There are no additional classes available to request.</p>}
              </section>
              <section className="teacher-card">
                <div className="teacher-card-heading"><div><h2>Request history</h2><p>Track the headmaster’s decision.</p></div></div>
                {dashboard.access_requests.length ? (
                  <ul className="teacher-request-list">{dashboard.access_requests.map((item) => (
                    <li key={item.id}><span><strong>{item.student_class}</strong><small>{new Date(item.requested_at).toLocaleDateString()}</small></span><b className={`request-status ${item.status}`}>{item.status}</b></li>
                  ))}</ul>
                ) : <p className="teacher-empty">You have not requested another class.</p>}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function errorText(error) {
  const data = error.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (data && typeof data === "object") return Object.values(data).flat().join(" ");
  return "Something went wrong. Please try again.";
}

export default TeacherDashboard;
