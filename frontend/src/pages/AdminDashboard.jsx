import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  School,
  Trash2,
  Upload,
  Users,
  UserPlus,
  X,
} from "lucide-react";
import api from "../api/client";
import SchoolContent from "./SchoolContent";
import BulkResultEntry from "./BulkResultEntry";
import ClassTermResults from "./ClassTermResults";
import TeacherProfileDetails from "./TeacherProfileDetails";
import { getSubjectOptions } from "../subjects";
import "./AdminDashboard.css";

const currentAcademicYear = new Date().getFullYear();
const noClassFilter = "__no_class__";
const standardClasses = Array.from({ length: 6 }, (_, index) => `Form ${index + 1}`);

const navigation = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "students", label: "Students", icon: Users },
  { id: "teachers", label: "Teachers", icon: Users },
  { id: "school-content", label: "School Content", icon: School },
  { id: "add-results", label: "Add Results", icon: Plus },
  { id: "bulk-results", label: "Bulk Results", icon: FileSpreadsheet },
  { id: "import", label: "Import Excel", icon: FileSpreadsheet },
  { id: "results", label: "Results", icon: BookOpenCheck },
  { id: "staff-access", label: "Staff access", icon: UserPlus },
  { id: "settings", label: "Settings", icon: Settings },
];

function errorText(error) {
  const data = error.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (data && typeof data === "object") {
    return Object.values(data).flat().join(" ");
  }
  return "Something went wrong. Please try again.";
}

function fieldErrorsFrom(error) {
  const data = error.response?.data;
  if (!data || typeof data !== "object") return {};
  if (typeof data.field === "string" && typeof data.detail === "string") {
    return { [data.field]: data.detail };
  }
  return Object.fromEntries(
    Object.entries(data)
      .filter(([field]) => field !== "detail")
      .map(([field, messages]) => [
        field,
        (Array.isArray(messages) ? messages : [messages]).join(" "),
      ]),
  );
}

function FieldError({ message }) {
  return message ? <small className="admin-field-error" role="alert">{message}</small> : null;
}

function FieldErrorSummary({ errors }) {
  const entries = Object.entries(errors);
  if (!entries.length) return null;
  return (
    <div className="admin-form-error field-wide" role="alert">
      <strong>Check these fields:</strong>
      <ul>
        {entries.map(([field, message]) => (
          <li key={field}>
            {field.replace(/^kin([12])_/, "next of kin $1 ").replaceAll("_", " ")}: {message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function formWithProfilePhoto(form) {
  const { profile_photo: photo, ...fields } = form;
  if (typeof File === "undefined" || !(photo instanceof File)) return fields;
  const payload = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) payload.append(key, String(value));
  });
  payload.append("profile_photo", photo);
  return payload;
}

function Pager({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="admin-pager">
      <span>Page {page} of {pages}</span>
      <div>
        <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}><ChevronLeft size={17} /></button>
        <button type="button" aria-label="Next page" disabled={page === pages} onClick={() => onChange(page + 1)}><ChevronRight size={17} /></button>
      </div>
    </div>
  );
}

function AdminDashboard({ role = "admin" }) {
  const navigate = useNavigate();
  const isHeadmaster = role === "headmaster";
  const [section, setSection] = useState("dashboard");
  const [adminName, setAdminName] = useState("Administrator");
  const [adminPhotoUrl, setAdminPhotoUrl] = useState(null);
  const [profilePhotoError, setProfilePhotoError] = useState("");
  const [profilePhotoSaving, setProfilePhotoSaving] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [students, setStudents] = useState([]);
  const [availableClasses, setAvailableClasses] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [results, setResults] = useState([]);
  const [search, setSearch] = useState("");
  const [studentStatus, setStudentStatus] = useState("all");
  const [studentClassFilter, setStudentClassFilter] = useState("");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState("");
  const [selected, setSelected] = useState(null);
  const [formError, setFormError] = useState("");
  const [formFieldErrors, setFormFieldErrors] = useState({});
  const [studentForm, setStudentForm] = useState({
    full_name: "", class: "", email: "", phone: "", password: "", profile_photo: null,
    father_name: "", father_phone: "", mother_name: "", mother_phone: "",
    guardian_name: "", guardian_relationship: "", guardian_phone: "",
    home_address: "", region: "", district: "", ward_or_village: "",
    kin1_name: "", kin1_relationship: "", kin1_phone: "", kin1_email: "", kin1_address: "",
    kin2_name: "", kin2_relationship: "", kin2_phone: "", kin2_email: "", kin2_address: "",
  });
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [resultForm, setResultForm] = useState({ query: "", registration_number: "", student: null, subject: "", marks: "", term: "", academic_year: currentAcademicYear, student_class: "" });
  const [importRows, setImportRows] = useState([]);
  const [importError, setImportError] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [classRequests, setClassRequests] = useState([]);
  const [teacherForm, setTeacherForm] = useState({
    username: "", full_name: "", email: "", profile_photo: null,
  });
  const [teacherClassAssignments, setTeacherClassAssignments] = useState([
    { student_class: "", subjects: [""] },
  ]);
  const [createdTeacher, setCreatedTeacher] = useState(null);
  const studentSearchTimer = useRef(null);
  const studentSearchSequence = useRef(0);
  const pageSize = 8;

  const notify = useCallback((message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3800);
  }, []);

  const loadSection = useCallback(async (target) => {
    setLoading(true);
    try {
      if (target === "dashboard") {
        const [{ data }, { data: teacherData }, { data: classData }] = await Promise.all([
          api.get("portal/dashboard/"),
          api.get("portal/headmaster/teachers/"),
          api.get("portal/results/bulk/"),
        ]);
        setDashboard(data);
        setTeachers(teacherData);
        setAvailableClasses(classData.classes || []);
        setAvailableSubjects(classData.subjects || []);
      } else if (target === "students") {
        const { data } = await api.get("portal/students/");
        setStudents(data);
      } else if (target === "teachers") {
        const { data } = await api.get("portal/headmaster/teachers/");
        setTeachers(data);
      } else if (target === "results") {
        const { data } = await api.get("portal/results/");
        setResults(data);
      } else if (target === "staff-access") {
        const { data } = await api.get("portal/headmaster/access-requests/");
        setClassRequests(data);
      } else if (target === "school-content" || target === "bulk-results") {
        return;
      }
    } catch (requestError) {
      if (requestError.response?.status === 401 || requestError.response?.status === 403) {
        navigate("/staff/login", { replace: true });
      } else {
        notify(errorText(requestError));
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, notify]);

  useEffect(() => {
    let active = true;
    api.get("portal/session/").then(({ data }) => {
      if (!active) return;
      if (data.role !== role) {
        navigate(
          data.role === "headmaster" ? "/headmaster" :
            data.role === "teacher" ? "/teacher" :
              data.role === "student" ? "/student/results" : "/admin",
          { replace: true },
        );
        return;
      }
      setAdminName(data.name);
      setAdminPhotoUrl(data.profile_photo_url || null);
      setAuthorized(true);
    }).catch(() => {
      if (active) navigate("/staff/login", { replace: true });
    });
    return () => { active = false; };
  }, [loadSection, navigate, role]);

  useEffect(() => {
    if (authorized && ["dashboard", "students", "teachers", "results", "school-content", "staff-access", "bulk-results"].includes(section)) {
      loadSection(section);
    }
  }, [authorized, loadSection, section]);

  useEffect(() => {
    return () => {
      window.clearTimeout(studentSearchTimer.current);
      studentSearchSequence.current += 1;
    };
  }, [section]);

  function searchStudents(query) {
    window.clearTimeout(studentSearchTimer.current);
    const sequence = ++studentSearchSequence.current;
    if (query.trim().length < 2) {
      setStudents([]);
      return;
    }
    studentSearchTimer.current = window.setTimeout(async () => {
      try {
        const { data } = await api.get("portal/students/lookup/", { params: { q: query } });
        if (sequence === studentSearchSequence.current) setStudents(data);
      } catch (requestError) {
        if (sequence === studentSearchSequence.current) {
          setStudents([]);
          notify(errorText(requestError));
        }
      }
    }, 250);
  }

  const studentClasses = useMemo(() => {
    const classesByName = new Map();
    students.forEach((student) => {
      const studentClass = student.student_class?.trim();
      if (studentClass && !classesByName.has(studentClass.toLowerCase())) {
        classesByName.set(studentClass.toLowerCase(), studentClass);
      }
    });
    return [...classesByName.values()].sort(
      (left, right) => left.localeCompare(right, undefined, { numeric: true }),
    );
  }, [students]);
  const classOptions = useMemo(() => {
    const classesByName = new Map();
    [...standardClasses, ...availableClasses, ...studentClasses].forEach((value) => {
      const studentClass = value?.trim();
      if (studentClass && !classesByName.has(studentClass.toLowerCase())) {
        classesByName.set(studentClass.toLowerCase(), studentClass);
      }
    });
    results.forEach((result) => {
      const studentClass = result.student_class?.trim();
      if (studentClass && !classesByName.has(studentClass.toLowerCase())) {
        classesByName.set(studentClass.toLowerCase(), studentClass);
      }
    });
    return [...classesByName.values()].sort(
      (left, right) => left.localeCompare(right, undefined, { numeric: true }),
    );
  }, [availableClasses, results, studentClasses]);
  const subjectOptions = useMemo(() => getSubjectOptions([
    ...availableSubjects,
    ...results.map((result) => result.subject),
    ...teachers.flatMap((teacher) => (
      teacher.class_assignments || []
    ).flatMap((assignment) => assignment.subjects.map((subject) => subject.subject))),
  ]), [availableSubjects, results, teachers]);
  const statusFilteredStudents = useMemo(() => students.filter((student) => (
    studentStatus === "all" ||
    student.is_active === (studentStatus === "active")
  )), [studentStatus, students]);
  const studentClassCounts = useMemo(() => {
    const counts = new Map();
    statusFilteredStudents.forEach((student) => {
      const studentClass = student.student_class?.trim();
      const classKey = studentClass ? studentClass.toLowerCase() : noClassFilter;
      counts.set(classKey, (counts.get(classKey) || 0) + 1);
    });
    return counts;
  }, [statusFilteredStudents]);
  const filteredStudents = useMemo(() => statusFilteredStudents.filter((student) => {
    const studentClass = student.student_class?.trim() || "";
    const matchesClass = (
      !studentClassFilter ||
      (studentClassFilter === noClassFilter
        ? !studentClass
        : studentClass.toLowerCase() === studentClassFilter.toLowerCase())
    );
    return matchesClass &&
      `${student.registration_number} ${student.full_name} ${studentClass}`
        .toLowerCase()
        .includes(search.toLowerCase());
  }), [search, statusFilteredStudents, studentClassFilter]);
  const selectedClassCount = studentClassFilter
    ? studentClassCounts.get(
        studentClassFilter === noClassFilter
          ? noClassFilter
          : studentClassFilter.toLowerCase(),
      ) || 0
    : statusFilteredStudents.length;
  const selectedClassLabel = studentClassFilter === noClassFilter
    ? "without a class"
    : `in ${studentClassFilter}`;
  const selectedClassCountText = `${selectedClassCount} ${
    selectedClassCount === 1 ? "student" : "students"
  } ${selectedClassLabel}`;
  const studentPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const shownStudents = filteredStudents.slice((page - 1) * pageSize, page * pageSize);
  const visibleNavigation = isHeadmaster
    ? navigation.filter((item) => item.id !== "add-results")
    : navigation;

  function changeSection(target) {
    setPage(1);
    setSearch("");
    setFormError("");
    setFormFieldErrors({});
    setSection(target);
  }

  function clearFieldError(field) {
    setFormFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function signOut() {
    try { await api.post("portal/logout/"); } finally { navigate("/staff/login", { replace: true }); }
  }

  async function uploadProfilePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const payload = new FormData();
    payload.append("profile_photo", file);
    setProfilePhotoError("");
    setProfilePhotoSaving(true);
    try {
      const { data } = await api.patch("portal/profile/", payload);
      setAdminPhotoUrl(data.profile_photo_url || null);
      notify("Profile photo updated.");
    } catch (requestError) {
      setProfilePhotoError(errorText(requestError));
    } finally {
      setProfilePhotoSaving(false);
      event.target.value = "";
    }
  }

  function openStudentModal(student = null) {
    setFormError("");
    setFormFieldErrors({});
    setSelected(student);
    setCreatedCredentials(null);
    setStudentForm(student
      ? {
          full_name: student.full_name, class: student.student_class,
          email: student.email || "", phone: student.phone || "", is_active: student.is_active,
          profile_photo: null,
          father_name: student.father_name || "", father_phone: student.father_phone || "",
          mother_name: student.mother_name || "", mother_phone: student.mother_phone || "",
          guardian_name: student.guardian_name || "", guardian_relationship: student.guardian_relationship || "",
          guardian_phone: student.guardian_phone || "", home_address: student.home_address || "",
          region: student.region || "", district: student.district || "", ward_or_village: student.ward_or_village || "",
          kin1_name: student.kin1_name || "", kin1_relationship: student.kin1_relationship || "",
          kin1_phone: student.kin1_phone || "", kin1_email: student.kin1_email || "", kin1_address: student.kin1_address || "",
          kin2_name: student.kin2_name || "", kin2_relationship: student.kin2_relationship || "",
          kin2_phone: student.kin2_phone || "", kin2_email: student.kin2_email || "", kin2_address: student.kin2_address || "",
        }
      : {
          full_name: "", class: "", email: "", phone: "", password: "", profile_photo: null,
          father_name: "", father_phone: "", mother_name: "", mother_phone: "",
          guardian_name: "", guardian_relationship: "", guardian_phone: "",
          home_address: "", region: "", district: "", ward_or_village: "",
          kin1_name: "", kin1_relationship: "", kin1_phone: "", kin1_email: "", kin1_address: "",
          kin2_name: "", kin2_relationship: "", kin2_phone: "", kin2_email: "", kin2_address: "",
        });
    setModal(student ? "edit-student" : "new-student");
  }

  function openStudentProfile(student) {
    setFormError("");
    setSelected(student);
    setCreatedCredentials(null);
    setModal("view-student");
  }

  async function saveStudent(event) {
    event.preventDefault();
    setFormError("");
    setFormFieldErrors({});
    try {
      if (modal === "new-student") {
        const { data } = await api.post("portal/students/", formWithProfilePhoto(studentForm));
        setCreatedCredentials(data);
        await loadSection("students");
        notify(`Registered ${data.registration_number}`);
      } else {
        await api.patch(`portal/students/${selected.id}/`, formWithProfilePhoto(studentForm));
        setModal("");
        await loadSection("students");
        notify("Student details updated.");
      }
    } catch (requestError) {
      const fieldErrors = fieldErrorsFrom(requestError);
      setFormFieldErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? "" : errorText(requestError));
    }
  }

  async function saveTeacher(event) {
    event.preventDefault();
    setFormError("");
    setFormFieldErrors({});
    setCreatedTeacher(null);
    const classSubjects = teacherClassAssignments
      .map((assignment) => ({
        student_class: assignment.student_class.trim(),
        subjects: assignment.subjects.filter(Boolean),
      }))
      .filter((assignment) => assignment.student_class);
    const teacherPayload = {
      username: teacherForm.username,
      full_name: teacherForm.full_name,
      email: teacherForm.email,
      assigned_classes: classSubjects.map((assignment) => assignment.student_class),
      class_subjects: classSubjects,
    };
    let requestData = teacherPayload;
    if (teacherForm.profile_photo instanceof File) {
      requestData = new FormData();
      requestData.append("username", teacherForm.username);
      requestData.append("full_name", teacherForm.full_name);
      requestData.append("email", teacherForm.email);
      requestData.append(
        "assigned_classes",
        classSubjects.map((assignment) => assignment.student_class).join(","),
      );
      requestData.append("class_subjects", JSON.stringify(classSubjects));
      requestData.append("profile_photo", teacherForm.profile_photo);
    }
    try {
      const { data } = await api.post("portal/headmaster/teachers/", requestData);
      setCreatedTeacher(data);
      setTeacherForm({ username: "", full_name: "", email: "", profile_photo: null });
      setTeacherClassAssignments([{ student_class: "", subjects: [""] }]);
      const teacherRecord = {
        id: data.id,
        name: data.name,
        username: data.username,
        email: data.email,
        is_active: data.is_active,
        date_joined: data.date_joined,
        profile_photo_url: data.profile_photo_url,
        assigned_classes: data.assigned_classes,
        class_assignments: data.class_assignments,
      };
      setTeachers((current) => [
        ...current.filter((teacher) => teacher.id !== teacherRecord.id),
        teacherRecord,
      ].sort((left, right) => left.name.localeCompare(right.name)));
      await loadSection("staff-access");
      notify(`Teacher account created for ${data.name}.`);
    } catch (requestError) {
      const fieldErrors = fieldErrorsFrom(requestError);
      setFormFieldErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? "" : errorText(requestError));
    }
  }

  function openTeacherProfile(teacher) {
    setSelectedTeacher(teacher);
    setModal("view-teacher");
  }

  async function saveTeacherSubjects(classSubjects) {
    try {
      const { data } = await api.patch("portal/headmaster/teachers/", {
        id: selectedTeacher.id,
        class_subjects: classSubjects,
      });
      setSelectedTeacher(data);
      setTeachers((current) => current.map((teacher) => (
        teacher.id === data.id ? data : teacher
      )));
      notify(`Subject assignments updated for ${data.name}.`);
      return data;
    } catch (requestError) {
      throw new Error(errorText(requestError));
    }
  }

  async function reviewClassRequest(accessRequest, decision) {
    try {
      await api.patch("portal/headmaster/access-requests/", {
        id: accessRequest.id,
        status: decision,
      });
      await loadSection("staff-access");
      notify(decision === "approved" ? "Class access approved." : "Class access rejected.");
    } catch (requestError) {
      notify(errorText(requestError));
    }
  }

  async function saveResult(event) {
    event.preventDefault();
    setFormError("");
    try {
      await api.post("portal/results/", resultForm);
      setResultForm({ query: "", registration_number: "", student: null, subject: "", marks: "", term: "", academic_year: currentAcademicYear, student_class: "" });
      setStudents([]);
      notify("Result saved successfully.");
    } catch (requestError) {
      setFormError(errorText(requestError));
    }
  }

  async function saveEditedResult(event) {
    event.preventDefault();
    setFormError("");
    try {
      await api.patch(`portal/results/${selected.id}/`, selected);
      setModal("");
      await loadSection("results");
      notify("Result updated.");
    } catch (requestError) {
      setFormError(errorText(requestError));
    }
  }

  async function toggleActive(student) {
    const action = student.is_active ? "deactivate" : "reactivate";
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} ${student.full_name}?`)) return;
    try {
      await api.patch(`portal/students/${student.id}/`, { is_active: !student.is_active });
      await loadSection("students");
      notify(student.is_active ? "Student deactivated." : "Student reactivated.");
    } catch (requestError) {
      notify(errorText(requestError));
    }
  }

  async function deleteResult(result) {
    if (!window.confirm(`Delete ${result.subject} result for ${result.student_name}? This cannot be undone.`)) return;
    try {
      await api.delete(`portal/results/${result.id}/`);
      await loadSection("results");
      notify("Result deleted.");
    } catch (requestError) {
      notify(errorText(requestError));
    }
  }

  async function previewFile(file) {
    if (!file) return;
    setImportError("");
    setImportBusy(true);
    setImportRows([]);
    try {
      const body = new FormData();
      body.append("file", file);
      const { data } = await api.post("portal/import/preview/", body);
      setImportRows(data.rows.map((row) => ({ ...row, selected: row.valid })));
    } catch (requestError) {
      setImportError(errorText(requestError));
    } finally {
      setImportBusy(false);
    }
  }

  async function recheckRows() {
    setImportBusy(true);
    setImportError("");
    try {
      const { data } = await api.post("portal/import/preview/", { rows: importRows });
      setImportRows(data.rows.map((row) => ({ ...row, selected: row.valid })));
    } catch (requestError) {
      setImportError(errorText(requestError));
    } finally {
      setImportBusy(false);
    }
  }

  async function confirmImport() {
    setImportError("");
    setImportBusy(true);
    try {
      const { data } = await api.post("portal/import/confirm/", { rows: importRows });
      notify(`${data.imported} imported, ${data.skipped} skipped.`);
      setImportRows([]);
      await loadSection("dashboard");
    } catch (requestError) {
      setImportError(errorText(requestError));
    } finally {
      setImportBusy(false);
    }
  }

  function setImportCell(index, field, value) {
    setImportRows((rows) => rows.map((row, rowIndex) => rowIndex === index
      ? { ...row, [field]: value, valid: false, selected: false }
      : row));
  }

  const title = navigation.find((item) => item.id === section)?.label || "Dashboard";
  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="admin-brand">
          <span className="admin-brand-icon"><GraduationCapIcon /></span>
          <span><strong>Mabamba</strong><small>{isHeadmaster ? "Headmaster workspace" : "School administration"}</small></span>
          <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><X size={20} /></button>
        </div>
        <span className="sidebar-label">WORKSPACE</span>
        <nav className="admin-nav" aria-label="Administration">
          {visibleNavigation.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" className={`admin-nav-link ${section === id ? "active" : ""}`} onClick={() => { changeSection(id); setSidebarOpen(false); }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="admin-secure-note"><ShieldCheck size={17} /><span>Secure {isHeadmaster ? "headmaster" : "admin"} workspace</span></div>
          <button type="button" className="admin-nav-link sidebar-logout" onClick={signOut}><LogOut size={18} /><span>Logout</span></button>
        </div>
      </aside>
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-title">
            <button className="mobile-sidebar-toggle" type="button" aria-label="Open menu" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button>
            <div><span>School management</span><h1>{title}</h1></div>
          </div>
          <div className="admin-user">
            <span className="admin-avatar">{adminPhotoUrl ? <img src={adminPhotoUrl} alt="" /> : adminName.slice(0, 1).toUpperCase()}</span>
            <div><strong>{adminName}</strong><small>{isHeadmaster ? "Headmaster" : "Administrator"}</small></div>
            <button className="topbar-logout" type="button" aria-label="Log out" title="Log out" onClick={signOut}><LogOut size={18} /></button>
          </div>
        </header>

        <main className="admin-content">
          {loading && <div className="admin-loading"><span className="portal-spinner" /> Loading {title.toLowerCase()}...</div>}
          {!loading && section === "dashboard" && (
            <DashboardView data={dashboard} teachers={teachers} onNavigate={changeSection} role={role} />
          )}
          {!loading && section === "students" && (
            <section className="admin-panel">
              <div className="admin-section-heading">
                <div><h2>Student directory</h2><p>Register students and manage their account status.</p></div>
                <button className="admin-button primary" type="button" onClick={() => openStudentModal()}><Plus size={17} /> Register student</button>
              </div>
              <div className="admin-toolbar">
                <div className="admin-toolbar-filters">
                  <select
                    className="admin-filter"
                    aria-label="Filter students by class"
                    value={studentClassFilter}
                    onChange={(event) => {
                      setStudentClassFilter(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All classes ({statusFilteredStudents.length})</option>
                    {studentClasses.map((studentClass) => (
                      <option key={studentClass} value={studentClass}>
                        {studentClass} ({studentClassCounts.get(studentClass.toLowerCase()) || 0})
                      </option>
                    ))}
                    {(studentClassCounts.get(noClassFilter) || 0) > 0 && (
                      <option value={noClassFilter}>
                        No class assigned ({studentClassCounts.get(noClassFilter)})
                      </option>
                    )}
                  </select>
                  <select
                    className="admin-filter"
                    aria-label="Filter students by status"
                    value={studentStatus}
                    onChange={(event) => { setStudentStatus(event.target.value); setPage(1); }}
                  >
                    <option value="all">All students</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                  <label className="admin-search">
                    <Search size={17} />
                    <input
                      value={search}
                      onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                      placeholder="Search name, registration or class"
                    />
                  </label>
                </div>
                <span className="admin-count">
                  {studentClassFilter
                    ? `${filteredStudents.length === selectedClassCount
                      ? selectedClassCountText
                      : `${filteredStudents.length} shown · ${selectedClassCountText}`}`
                    : `${filteredStudents.length} students`}
                </span>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Student</th><th>Registration no.</th><th>Class</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>{shownStudents.map((student) => (
                    <tr key={student.id}>
                      <td><div className="student-name-with-photo">{student.profile_photo_url ? <img src={student.profile_photo_url} alt="" /> : <span>{student.full_name.charAt(0)}</span>}<div><button className="student-profile-link" type="button" onClick={() => openStudentProfile(student)}>{student.full_name}</button><small>Registered {new Date(student.created_at).toLocaleDateString()}</small></div></div></td>
                      <td><span className="registration-code">{student.registration_number}</span></td>
                      <td>{student.student_class || "—"}</td>
                      <td>{student.email || student.phone || "—"}</td>
                      <td><span className={`status-pill ${student.is_active ? "status-active" : "status-inactive"}`}>{student.is_active ? "Active" : "Inactive"}</span></td>
                      <td><div className="table-actions"><button type="button" aria-label={`View ${student.full_name}`} title="View full student profile" onClick={() => openStudentProfile(student)}><Eye size={16} /></button><button type="button" aria-label={`Edit ${student.full_name}`} title="Edit student" onClick={() => openStudentModal(student)}><Pencil size={16} /></button><button type="button" className={student.is_active ? "danger" : ""} aria-label={`${student.is_active ? "Deactivate" : "Reactivate"} ${student.full_name}`} title={student.is_active ? "Deactivate student" : "Reactivate student"} onClick={() => toggleActive(student)}><Trash2 size={16} /></button></div></td>
                    </tr>
                  ))}</tbody>
                </table>
                {!shownStudents.length && <div className="admin-empty">No students match these filters.</div>}
              </div>
              <Pager page={page} pages={studentPages} onChange={setPage} />
            </section>
          )}
          {!loading && section === "teachers" && (
            <section className="admin-panel">
              <div className="admin-section-heading">
                <div><h2>Teacher directory</h2><p>{teachers.length} teachers · select a name to review classes, subjects, and averages.</p></div>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Teacher</th><th>Username</th><th>Assigned classes</th><th>Status</th></tr></thead>
                  <tbody>{teachers.map((teacher) => (
                    <tr key={teacher.id}>
                      <td><div className="teacher-name-with-photo">{teacher.profile_photo_url ? <img src={teacher.profile_photo_url} alt="" /> : <span>{teacher.name.charAt(0)}</span>}<div><button className="teacher-profile-link" type="button" onClick={() => openTeacherProfile(teacher)}>{teacher.name}</button><small>{teacher.email || "No email address"}</small></div></div></td>
                      <td>{teacher.username}</td>
                      <td>{teacher.assigned_classes.join(", ") || "No classes assigned"}</td>
                      <td><span className={`status-pill ${teacher.is_active ? "status-active" : "status-inactive"}`}>{teacher.is_active ? "Active" : "Inactive"}</span></td>
                    </tr>
                  ))}</tbody>
                </table>
                {!teachers.length && <div className="admin-empty">No teacher accounts have been created yet.</div>}
              </div>
            </section>
          )}
          {!loading && section === "staff-access" && (
            <div className="staff-access-grid">
              <section className="admin-panel">
                <div className="admin-section-heading">
                  <div><h2>Create a teacher account</h2><p>Provide a secure staff login and assign classes and subjects. Fields marked * are required.</p></div>
                </div>
                <form className="admin-form staff-account-form" onSubmit={saveTeacher}>
                  <label>Teacher full name *
                    <input required maxLength={150} aria-invalid={Boolean(formFieldErrors.full_name)} value={teacherForm.full_name} onChange={(event) => { setTeacherForm({ ...teacherForm, full_name: event.target.value }); clearFieldError("full_name"); }} />
                    <FieldError message={formFieldErrors.full_name} />
                  </label>
                  <label>Username *
                    <input required maxLength={150} autoComplete="off" aria-invalid={Boolean(formFieldErrors.username)} value={teacherForm.username} onChange={(event) => { setTeacherForm({ ...teacherForm, username: event.target.value }); clearFieldError("username"); }} />
                    <FieldError message={formFieldErrors.username} />
                  </label>
                  <label>Email address
                    <input type="email" aria-invalid={Boolean(formFieldErrors.email)} value={teacherForm.email} onChange={(event) => { setTeacherForm({ ...teacherForm, email: event.target.value }); clearFieldError("email"); }} />
                    <FieldError message={formFieldErrors.email} />
                  </label>
                  <label className="field-wide">Teacher profile photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" aria-invalid={Boolean(formFieldErrors.profile_photo)} onChange={(event) => { setTeacherForm({ ...teacherForm, profile_photo: event.target.files?.[0] || null }); clearFieldError("profile_photo"); }} />
                    <small>{teacherForm.profile_photo?.name || "Optional · JPG, PNG or WebP · maximum 5 MB."}</small>
                    <FieldError message={formFieldErrors.profile_photo} />
                  </label>
                  <div className="teacher-class-assignment-form field-wide">
                    <div className="teacher-class-assignment-heading">
                      <div>
                        <strong>Classes and subjects</strong>
                        <small>Enter the subjects this teacher teaches in each class.</small>
                      </div>
                      <button
                        className="admin-button secondary"
                        type="button"
                        onClick={() => setTeacherClassAssignments((current) => [
                          ...current,
                          { student_class: "", subjects: [""] },
                        ])}
                      >
                        <Plus size={15} /> Add class
                      </button>
                    </div>
                    <FieldError message={formFieldErrors.assigned_classes} />
                    <FieldError message={formFieldErrors.class_subjects} />
                    {teacherClassAssignments.map((assignment, index) => (
                      <div className="teacher-class-assignment-row" key={index}>
                        <label>Class
                          <select
                            value={assignment.student_class}
                            aria-invalid={Boolean(formFieldErrors.assigned_classes)}
                            onChange={(event) => {
                              setTeacherClassAssignments((current) => (
                                current.map((item, itemIndex) => (
                                  itemIndex === index
                                    ? { ...item, student_class: event.target.value }
                                    : item
                                ))
                              ));
                              clearFieldError("assigned_classes");
                              clearFieldError("class_subjects");
                            }}
                          >
                            <option value="">Choose a class</option>
                            {classOptions.map((studentClass) => (
                              <option key={studentClass} value={studentClass}>{studentClass}</option>
                            ))}
                          </select>
                        </label>
                        <label>Subjects taught{assignment.student_class.trim() ? " *" : ""}
                          <div className="teacher-subject-select-list">
                            {assignment.subjects.map((selectedSubject, subjectIndex) => (
                              <div className="teacher-subject-select-row" key={subjectIndex}>
                                <select
                                  required={Boolean(assignment.student_class.trim())}
                                  disabled={!assignment.student_class.trim()}
                                  value={selectedSubject}
                                  onChange={(event) => {
                                    setTeacherClassAssignments((current) => (
                                      current.map((item, itemIndex) => (
                                        itemIndex === index
                                          ? {
                                              ...item,
                                              subjects: item.subjects.map((subject, currentSubjectIndex) => (
                                                currentSubjectIndex === subjectIndex
                                                  ? event.target.value
                                                  : subject
                                              )),
                                            }
                                          : item
                                      ))
                                    ));
                                    clearFieldError("class_subjects");
                                  }}
                                >
                                  <option value="">Choose a subject</option>
                                  {subjectOptions.map((subject) => (
                                    <option
                                      key={subject}
                                      value={subject}
                                      disabled={assignment.subjects.some(
                                        (value, currentIndex) => currentIndex !== subjectIndex &&
                                          value.toLocaleLowerCase() === subject.toLocaleLowerCase(),
                                      )}
                                    >
                                      {subject}
                                    </option>
                                  ))}
                                </select>
                                {assignment.subjects.length > 1 && (
                                  <button
                                    className="teacher-subject-remove"
                                    type="button"
                                    aria-label={`Remove subject ${subjectIndex + 1} from ${assignment.student_class || "class"}`}
                                    onClick={() => setTeacherClassAssignments((current) => (
                                      current.map((item, itemIndex) => (
                                        itemIndex === index
                                          ? {
                                              ...item,
                                              subjects: item.subjects.filter(
                                                (_, currentIndex) => currentIndex !== subjectIndex,
                                              ),
                                            }
                                          : item
                                      ))
                                    ))}
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                              </div>
                            ))}
                            <button
                              className="teacher-add-subject"
                              type="button"
                              disabled={!assignment.student_class.trim()}
                              onClick={() => setTeacherClassAssignments((current) => (
                                current.map((item, itemIndex) => (
                                  itemIndex === index
                                    ? { ...item, subjects: [...item.subjects, ""] }
                                    : item
                                ))
                              ))}
                            >
                              <Plus size={13} /> Add subject
                            </button>
                          </div>
                        </label>
                        <button
                          className="teacher-class-assignment-remove"
                          type="button"
                          aria-label={`Remove class assignment ${index + 1}`}
                          title="Remove class assignment"
                          onClick={() => setTeacherClassAssignments((current) => (
                            current.filter((_, itemIndex) => itemIndex !== index)
                          ))}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {formError && <div className="admin-form-error field-wide">{formError}</div>}
                  <div className="admin-form-actions field-wide"><button className="admin-button primary"><UserPlus size={16} /> Create teacher</button></div>
                </form>
                {createdTeacher && (
                  <div className="teacher-credentials">
                    <strong>Save these credentials and share them securely</strong>
                    <span>Username: <b>{createdTeacher.username}</b></span>
                    <span>Temporary password: <b>{createdTeacher.temporary_password}</b></span>
                    <small>This password is shown once. Store it securely before closing this screen.</small>
                  </div>
                )}
              </section>
              <section className="admin-panel staff-list-panel">
                <div className="admin-section-heading">
                  <div><h2>Pending class access requests</h2><p>Approve or reject teachers requesting another class.</p></div>
                </div>
                {classRequests.length ? (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Teacher</th><th>Requested class</th><th>Request date</th><th>Decision</th></tr></thead>
                      <tbody>{classRequests.map((item) => (
                        <tr key={item.id}>
                          <td><strong>{item.teacher_name}</strong><small>{item.username}</small></td>
                          <td>{item.student_class}</td>
                          <td>{new Date(item.requested_at).toLocaleDateString()}</td>
                          <td><div className="table-actions"><button type="button" aria-label={`Approve ${item.student_class} request`} title="Approve request" onClick={() => reviewClassRequest(item, "approved")}><ShieldCheck size={16} /></button><button type="button" className="danger" aria-label={`Reject ${item.student_class} request`} title="Reject request" onClick={() => reviewClassRequest(item, "rejected")}><X size={16} /></button></div></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <div className="admin-empty">There are no pending class access requests.</div>}
              </section>
            </div>
          )}
          {!loading && section === "add-results" && (
            <section className="admin-panel admin-form-panel">
              <div className="admin-section-heading"><div><h2>Add a student result</h2><p>Search for a student, then enter their subject marks and term.</p></div></div>
              <form className="admin-form" onSubmit={saveResult}>
                <label className="field-wide">Find student by name or registration number
                  <div className="lookup-wrap"><Search size={17} /><input autoComplete="off" value={resultForm.query} onChange={(event) => { const query = event.target.value; setResultForm({ ...resultForm, query, student: null, registration_number: "", student_class: "" }); searchStudents(query); }} placeholder="Start typing a name or MB001" />
                    {resultForm.query.trim().length >= 2 && students.length > 0 && !resultForm.student && <div className="student-lookup">{students.map((student) => <button key={student.id} type="button" onClick={() => setResultForm({ ...resultForm, student, registration_number: student.registration_number, student_class: student.student_class || "", query: `${student.full_name} · ${student.registration_number}` })}><strong>{student.full_name}</strong><span>{student.registration_number} · {student.student_class || "No class"}</span></button>)}</div>}
                  </div>
                </label>
                {resultForm.student && <div className="selected-student-card"><span className="selected-student-avatar">{resultForm.student.full_name.slice(0, 1)}</span><div><strong>{resultForm.student.full_name}</strong><small>{resultForm.student.registration_number} · {resultForm.student.student_class || "No class"}</small></div><button type="button" aria-label="Change selected student" onClick={() => setResultForm({ ...resultForm, student: null, registration_number: "", student_class: "", query: "" })}><X size={17} /></button></div>}
                <label>Subject
                  <select required value={resultForm.subject} onChange={(event) => setResultForm({ ...resultForm, subject: event.target.value })}>
                    <option value="">Choose a subject</option>
                    {subjectOptions.map((subject) => (
                      <option key={subject} value={subject}>{subject}</option>
                    ))}
                  </select>
                </label>
                <label>Marks<input required type="number" min="0" max="100" step="0.01" value={resultForm.marks} onChange={(event) => setResultForm({ ...resultForm, marks: event.target.value })} placeholder="0–100" /></label>
                <label>Term<input required maxLength={60} value={resultForm.term} onChange={(event) => setResultForm({ ...resultForm, term: event.target.value })} placeholder="e.g. Term 1" /></label>
                <label>Year of study
                  <select required value={resultForm.student_class} onChange={(event) => setResultForm({ ...resultForm, student_class: event.target.value })}>
                    <option value="">Choose a class</option>
                    {classOptions.map((studentClass) => (
                      <option key={studentClass} value={studentClass}>{studentClass}</option>
                    ))}
                  </select>
                </label>
                <label>Academic year<input required type="number" min="2000" max={currentAcademicYear + 1} value={resultForm.academic_year} onChange={(event) => setResultForm({ ...resultForm, academic_year: event.target.value })} /></label>
                {formError && <div className="admin-form-error field-wide">{formError}</div>}
                <div className="admin-form-actions field-wide"><button className="admin-button primary" disabled={!resultForm.student}><Plus size={17} /> Save result</button></div>
              </form>
            </section>
          )}
          {!loading && section === "bulk-results" && <BulkResultEntry />}
          {!loading && section === "import" && (
            <section className="admin-panel">
              <div className="admin-section-heading"><div><h2>Import results from a file</h2><p>Upload .xlsx or .csv data and review every row before saving.</p></div><div className="admin-heading-actions"><a className="admin-button secondary" href="/api/portal/import/template.csv"><DownloadIcon /> Download template</a><a className="admin-button secondary" href="/results-import-example.csv" download><DownloadIcon /> Example CSV</a><a className="admin-button secondary" href="/random-results-import.csv" download><DownloadIcon /> Random results CSV</a></div></div>
              <label className="import-dropzone"><Upload size={24} /><strong>{importBusy ? "Checking file..." : "Choose an Excel or CSV file"}</strong><span>Accepted: .xlsx, .csv · Maximum 5 MB · RegNo, Subject, Marks, Term, Year and Class (optional)</span><input type="file" accept=".xlsx,.csv" disabled={importBusy} onChange={(event) => previewFile(event.target.files?.[0])} /></label>
              {importError && <div className="admin-form-error import-error">{importError}</div>}
              {importRows.length > 0 && <div className="import-preview">
                <div className="import-preview-heading"><div><h3>Import preview</h3><p>{importRows.filter((row) => row.valid).length} valid · {importRows.filter((row) => !row.valid).length} need attention</p></div><button className="admin-button secondary" type="button" disabled={importBusy} onClick={recheckRows}>Recheck rows</button></div>
                <div className="admin-table-wrap import-table-wrap"><table className="admin-table import-table">
                  <thead><tr><th>Import</th><th>Row</th><th>RegNo</th><th>Student</th><th>Subject</th><th>Marks</th><th>Term</th><th>Year of study</th><th>Academic year</th><th>Validation</th></tr></thead>
                  <tbody>{importRows.map((row, index) => <tr key={`${row.row_number}-${index}`} className={row.valid ? "" : "invalid-row"}>
                    <td><input aria-label={`Include row ${row.row_number}`} type="checkbox" checked={Boolean(row.selected)} disabled={!row.valid || importBusy} onChange={(event) => setImportRows((items) => items.map((item, i) => i === index ? { ...item, selected: event.target.checked } : item))} /></td>
                    <td>{row.row_number}</td>
                    <td><input aria-label={`Registration number row ${row.row_number}`} value={row.regno} onChange={(event) => setImportCell(index, "regno", event.target.value)} /></td>
                    <td>{row.student_name || "—"}</td>
                    <td>
                      <select
                        aria-label={`Subject row ${row.row_number}`}
                        value={row.subject}
                        onChange={(event) => setImportCell(index, "subject", event.target.value)}
                      >
                        <option value="">Choose a subject</option>
                        {row.subject && !subjectOptions.includes(row.subject) && (
                          <option value={row.subject}>{row.subject}</option>
                        )}
                        {subjectOptions.map((subject) => (
                          <option key={subject} value={subject}>{subject}</option>
                        ))}
                      </select>
                    </td>
                    <td><input aria-label={`Marks row ${row.row_number}`} value={row.marks} onChange={(event) => setImportCell(index, "marks", event.target.value)} /></td>
                    <td><input aria-label={`Term row ${row.row_number}`} value={row.term} onChange={(event) => setImportCell(index, "term", event.target.value)} /></td>
                    <td>
                      <select
                        aria-label={`Year of study row ${row.row_number}`}
                        value={row.student_class}
                        onChange={(event) => setImportCell(index, "student_class", event.target.value)}
                      >
                        <option value="">Choose a class</option>
                        {row.student_class && !classOptions.includes(row.student_class) && (
                          <option value={row.student_class}>{row.student_class}</option>
                        )}
                        {classOptions.map((studentClass) => (
                          <option key={studentClass} value={studentClass}>{studentClass}</option>
                        ))}
                      </select>
                    </td>
                    <td><input aria-label={`Academic year row ${row.row_number}`} type="number" min="2000" max={currentAcademicYear + 1} value={row.academic_year} onChange={(event) => setImportCell(index, "academic_year", event.target.value)} /></td>
                    <td>{row.valid ? <span className="import-valid">Ready</span> : <span className="import-invalid">{row.errors.join(" ") || "Recheck edited row."}</span>}</td>
                  </tr>)}</tbody>
                </table></div>
                <div className="import-footer"><span>{importRows.filter((row) => row.selected && row.valid).length} rows selected · unselected/invalid rows will be skipped</span><button className="admin-button primary" type="button" disabled={importBusy || !importRows.some((row) => row.selected && row.valid)} onClick={confirmImport}><Upload size={16} /> Confirm import</button></div>
              </div>}
            </section>
          )}
          {!loading && section === "results" && (
            <ClassTermResults
              results={results}
              onAddResult={() => changeSection("add-results")}
              onEditResult={(result) => {
                setSelected({ ...result });
                setFormError("");
                setModal("edit-result");
              }}
              onDeleteResult={deleteResult}
            />
          )}
          {!loading && section === "school-content" && (
            <SchoolContent notify={notify} />
          )}
          {!loading && section === "settings" && (
            <section className="admin-panel settings-panel">
              <div className="admin-section-heading"><div><h2>Portal settings</h2><p>Account and security information for this administration workspace.</p></div></div>
              <div className="settings-card"><span className="settings-icon"><ShieldCheck size={21} /></span><div><strong>Secure sign-in enabled</strong><p>Administrator access uses your Django staff account and a protected server-side session.</p></div></div>
              <div className="settings-card"><span className="settings-icon"><Users size={21} /></span><div><strong>Signed in as {adminName}</strong><p>To change your admin password, use the school’s secure Django administration account.</p></div></div>
              <div className="settings-card settings-photo-card">
                <span className="settings-photo-preview">{adminPhotoUrl ? <img src={adminPhotoUrl} alt="" /> : adminName.slice(0, 1).toUpperCase()}</span>
                <div>
                  <strong>Profile photo</strong>
                  <p>This photo appears beside your name in the administration portal.</p>
                  <label className="settings-photo-upload">Choose a photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={profilePhotoSaving} onChange={uploadProfilePhoto} />
                  </label>
                  {profilePhotoError && <small className="settings-photo-error" role="alert">{profilePhotoError}</small>}
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
      {toast && <div className="admin-toast" role="status">{toast}</div>}
      {modal && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(""); }}>
        <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
          <div className="admin-modal-heading"><div><h2 id="modal-heading">{modal === "new-student" ? "Register a student" : modal === "edit-student" ? "Edit student" : modal === "view-student" ? "Student profile" : modal === "view-teacher" ? "Teacher profile" : "Edit result"}</h2><p>{modal === "new-student" ? "The registration number is generated automatically. Fields marked * are required." : modal === "view-student" ? "All student, family, and account details on file." : modal === "view-teacher" ? "Teacher account, class assignments, and subject performance." : "Review and save the updated details."}</p></div><button type="button" aria-label="Close dialog" onClick={() => setModal("")}><X size={20} /></button></div>
          {createdCredentials ? <div className="credential-confirmation"><div className="credentials-warning">Copy the temporary password now. It will not be shown again.</div><dl><dt>Registration number</dt><dd>{createdCredentials.registration_number}</dd><dt>Temporary password</dt><dd>{createdCredentials.temporary_password}</dd></dl><button className="admin-button primary" type="button" onClick={() => { setModal(""); setCreatedCredentials(null); }}>Done</button></div>
            : modal === "view-student" ? <StudentProfileDetails student={selected} onEdit={() => openStudentModal(selected)} onClose={() => setModal("")} />
            : modal === "view-teacher" && selectedTeacher ? <TeacherProfileDetails teacher={selectedTeacher} subjectOptions={subjectOptions} onClose={() => setModal("")} onSave={saveTeacherSubjects} />
            : modal === "edit-result" ? <form className="admin-form modal-form" onSubmit={saveEditedResult}><div className="modal-student-summary">{selected?.student_name} · {selected?.registration_number}</div><label>Subject<select required value={selected.subject} onChange={(event) => setSelected({ ...selected, subject: event.target.value })}><option value="">Choose a subject</option>{selected.subject && !subjectOptions.includes(selected.subject) && <option value={selected.subject}>{selected.subject}</option>}{subjectOptions.map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></label><label>Marks<input required type="number" min="0" max="100" step="0.01" value={selected.marks} onChange={(event) => setSelected({ ...selected, marks: event.target.value })} /></label><label>Term<input required value={selected.term} onChange={(event) => setSelected({ ...selected, term: event.target.value })} /></label><label>Year of study<select required value={selected.student_class || ""} onChange={(event) => setSelected({ ...selected, student_class: event.target.value })}><option value="">Choose a class</option>{selected.student_class && !classOptions.includes(selected.student_class) && <option value={selected.student_class}>{selected.student_class}</option>}{classOptions.map((studentClass) => <option key={studentClass} value={studentClass}>{studentClass}</option>)}</select></label><label>Academic year<input required type="number" min="2000" max={currentAcademicYear + 1} value={selected.academic_year} onChange={(event) => setSelected({ ...selected, academic_year: event.target.value })} /></label>{formError && <div className="admin-form-error field-wide">{formError}</div>}<div className="admin-form-actions field-wide"><button className="admin-button secondary" type="button" onClick={() => setModal("")}>Cancel</button><button className="admin-button primary">Save changes</button></div></form>
              : (
                <form className="admin-form modal-form student-registration-form" onSubmit={saveStudent}>
                  {modal === "edit-student" && (
                    <div className="modal-student-summary">
                      {selected.registration_number} · Student registration number cannot be changed.
                    </div>
                  )}

                  <fieldset className="form-section field-wide">
                    <legend>Student information</legend>
                    <div className="form-section-grid">
                      <label className="field-wide">Full name *
                        <input required maxLength={150} aria-invalid={Boolean(formFieldErrors.full_name)} value={studentForm.full_name} onChange={(event) => { setStudentForm({ ...studentForm, full_name: event.target.value }); clearFieldError("full_name"); }} placeholder="Student's full name" />
                        <FieldError message={formFieldErrors.full_name} />
                      </label>
                      {modal === "edit-student" && selected?.profile_photo_url && (
                        <div className="student-current-photo field-wide">
                          <img src={selected.profile_photo_url} alt="" />
                          <span>Current profile photo</span>
                        </div>
                      )}
                      <label className="field-wide">Profile photo
                        <input type="file" accept="image/jpeg,image/png,image/webp" aria-invalid={Boolean(formFieldErrors.profile_photo)} onChange={(event) => { setStudentForm({ ...studentForm, profile_photo: event.target.files?.[0] || null }); clearFieldError("profile_photo"); }} />
                        <small>{studentForm.profile_photo?.name || "Optional · JPG, PNG or WebP · maximum 5 MB."}</small>
                        <FieldError message={formFieldErrors.profile_photo} />
                      </label>
                      <label>Class
                        <select aria-invalid={Boolean(formFieldErrors.class)} value={studentForm.class} onChange={(event) => { setStudentForm({ ...studentForm, class: event.target.value }); clearFieldError("class"); }}>
                          <option value="">Choose a class (optional)</option>
                          {classOptions.map((studentClass) => (
                            <option key={studentClass} value={studentClass}>{studentClass}</option>
                          ))}
                        </select>
                        <FieldError message={formFieldErrors.class} />
                      </label>
                      <label>Email
                        <input type="email" aria-invalid={Boolean(formFieldErrors.email)} value={studentForm.email} onChange={(event) => { setStudentForm({ ...studentForm, email: event.target.value }); clearFieldError("email"); }} placeholder="student@example.com" />
                        <FieldError message={formFieldErrors.email} />
                      </label>
                      <label>Phone
                        <input maxLength={30} aria-invalid={Boolean(formFieldErrors.phone)} value={studentForm.phone} onChange={(event) => { setStudentForm({ ...studentForm, phone: event.target.value }); clearFieldError("phone"); }} placeholder="+255 ..." />
                        <FieldError message={formFieldErrors.phone} />
                      </label>
                      {modal === "new-student" ? (
                        <label>Set password
                          <input type="password" autoComplete="new-password" aria-invalid={Boolean(formFieldErrors.password)} value={studentForm.password} onChange={(event) => { setStudentForm({ ...studentForm, password: event.target.value }); clearFieldError("password"); }} placeholder="Leave blank to generate" />
                          <FieldError message={formFieldErrors.password} />
                        </label>
                      ) : (
                        <label className="active-checkbox">Account status
                          <span><input type="checkbox" checked={studentForm.is_active} onChange={(event) => setStudentForm({ ...studentForm, is_active: event.target.checked })} /> Student account is active</span>
                        </label>
                      )}
                    </div>
                  </fieldset>

                  <fieldset className="form-section field-wide">
                    <legend>Parent / guardian details</legend>
                    <div className="form-section-grid">
                      <label>Father's full name
                        <input maxLength={150} value={studentForm.father_name} onChange={(event) => setStudentForm({ ...studentForm, father_name: event.target.value })} />
                      </label>
                      <label>Father's phone
                        <input maxLength={30} value={studentForm.father_phone} onChange={(event) => setStudentForm({ ...studentForm, father_phone: event.target.value })} placeholder="+255 ..." />
                      </label>
                      <label>Mother's full name
                        <input maxLength={150} value={studentForm.mother_name} onChange={(event) => setStudentForm({ ...studentForm, mother_name: event.target.value })} />
                      </label>
                      <label>Mother's phone
                        <input maxLength={30} value={studentForm.mother_phone} onChange={(event) => setStudentForm({ ...studentForm, mother_phone: event.target.value })} placeholder="+255 ..." />
                      </label>
                      <label>Guardian name
                        <input maxLength={150} value={studentForm.guardian_name} onChange={(event) => setStudentForm({ ...studentForm, guardian_name: event.target.value })} />
                      </label>
                      <label>Relationship
                        <input maxLength={50} value={studentForm.guardian_relationship} onChange={(event) => setStudentForm({ ...studentForm, guardian_relationship: event.target.value })} placeholder="e.g. Uncle / Aunt / Guardian" />
                      </label>
                      <label className="field-wide">Guardian phone
                        <input maxLength={30} value={studentForm.guardian_phone} onChange={(event) => setStudentForm({ ...studentForm, guardian_phone: event.target.value })} placeholder="+255 ..." />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="form-section field-wide">
                    <legend>Home location</legend>
                    <div className="form-section-grid">
                      <label className="field-wide">Residential address
                        <input maxLength={255} value={studentForm.home_address} onChange={(event) => setStudentForm({ ...studentForm, home_address: event.target.value })} placeholder="Street, house number or nearby landmark" />
                      </label>
                      <label>Region
                        <input maxLength={100} value={studentForm.region} onChange={(event) => setStudentForm({ ...studentForm, region: event.target.value })} />
                      </label>
                      <label>District
                        <input maxLength={100} value={studentForm.district} onChange={(event) => setStudentForm({ ...studentForm, district: event.target.value })} />
                      </label>
                      <label className="field-wide">Ward / village
                        <input maxLength={100} value={studentForm.ward_or_village} onChange={(event) => setStudentForm({ ...studentForm, ward_or_village: event.target.value })} />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="form-section field-wide">
                    <legend>Next of kin 1</legend>
                    <div className="form-section-grid">
                      <label>Full name
                        <input maxLength={150} value={studentForm.kin1_name} onChange={(event) => setStudentForm({ ...studentForm, kin1_name: event.target.value })} />
                      </label>
                      <label>Relationship
                        <input maxLength={50} value={studentForm.kin1_relationship} onChange={(event) => setStudentForm({ ...studentForm, kin1_relationship: event.target.value })} />
                      </label>
                      <label>Phone
                        <input maxLength={30} value={studentForm.kin1_phone} onChange={(event) => setStudentForm({ ...studentForm, kin1_phone: event.target.value })} placeholder="+255 ..." />
                      </label>
                      <label>Email
                        <input type="email" value={studentForm.kin1_email} onChange={(event) => setStudentForm({ ...studentForm, kin1_email: event.target.value })} />
                      </label>
                      <label className="field-wide">Address
                        <input maxLength={255} value={studentForm.kin1_address} onChange={(event) => setStudentForm({ ...studentForm, kin1_address: event.target.value })} />
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="form-section field-wide">
                    <legend>Next of kin 2</legend>
                    <div className="form-section-grid">
                      <label>Full name
                        <input maxLength={150} value={studentForm.kin2_name} onChange={(event) => setStudentForm({ ...studentForm, kin2_name: event.target.value })} />
                      </label>
                      <label>Relationship
                        <input maxLength={50} value={studentForm.kin2_relationship} onChange={(event) => setStudentForm({ ...studentForm, kin2_relationship: event.target.value })} />
                      </label>
                      <label>Phone
                        <input maxLength={30} value={studentForm.kin2_phone} onChange={(event) => setStudentForm({ ...studentForm, kin2_phone: event.target.value })} placeholder="+255 ..." />
                      </label>
                      <label>Email
                        <input type="email" value={studentForm.kin2_email} onChange={(event) => setStudentForm({ ...studentForm, kin2_email: event.target.value })} />
                      </label>
                      <label className="field-wide">Address
                        <input maxLength={255} value={studentForm.kin2_address} onChange={(event) => setStudentForm({ ...studentForm, kin2_address: event.target.value })} />
                      </label>
                    </div>
                  </fieldset>

                  <FieldErrorSummary errors={formFieldErrors} />
                  {formError && <div className="admin-form-error field-wide">{formError}</div>}
                  <div className="admin-form-actions field-wide">
                    <button className="admin-button secondary" type="button" onClick={() => setModal("")}>Cancel</button>
                    <button className="admin-button primary">{modal === "new-student" ? "Register student" : "Save changes"}</button>
                  </div>
                </form>
              )}
        </section>
      </div>}
    </div>
  );
}

function DashboardView({ data, teachers, onNavigate, role }) {
  const averages = data?.average_by_subject || [];
  return (
    <div className="dashboard-view">
      <div className="dashboard-intro"><div><h2>Good day, {role === "headmaster" ? "headmaster" : "admin"}</h2><p>Here’s what’s happening with student results today.</p></div>{role !== "headmaster" && <button className="admin-button primary" type="button" onClick={() => onNavigate("add-results")}><Plus size={17} /> Add results</button>}</div>
      <div className="summary-grid">
        <SummaryCard icon={Users} label="Total students" value={data?.total_students ?? "—"} note="Active student accounts" tint="blue" />
        <SummaryCard icon={BookOpenCheck} label="Results uploaded" value={data?.results_uploaded ?? "—"} note="Individual subject marks" tint="violet" />
        <SummaryCard icon={FileSpreadsheet} label="Recent imports" value={data?.recent_imports_count ?? 0} note="Completed in the last 30 days" tint="teal" />
      </div>
      <div className="dashboard-panels">
        <section className="dashboard-card chart-card"><div className="dashboard-card-heading"><div><h3>Average marks by subject</h3><p>Average from all uploaded student results.</p></div><span className="chart-icon"><BarChart3 size={19} /></span></div>
          {averages.length ? <div className="chart-bars">{averages.map((item) => <div className="chart-row" key={item.subject}><span title={item.subject}>{item.subject}</span><div className="chart-track"><div className="chart-fill" style={{ width: `${Math.min(100, item.average / 100 * 100)}%` }} /></div><strong>{item.average}%</strong></div>)}</div> : <div className="chart-empty">Subject averages will appear when results have been added.</div>}
        </section>
        <section className="dashboard-card imports-card"><div className="dashboard-card-heading"><div><h3>Recent imports</h3><p>Most recent result-file uploads.</p></div><button className="subtle-link" type="button" onClick={() => onNavigate("import")}>Import results</button></div>
          {data?.recent_imports?.length ? <ul className="recent-import-list">{data.recent_imports.map((item) => <li key={item.id}><span className="import-list-icon"><FileSpreadsheet size={16} /></span><span><strong>Results import</strong><small>{new Date(item.created_at).toLocaleString()}</small></span><b>{item.imported} added · {item.skipped} skipped</b></li>)}</ul> : <div className="chart-empty">No result imports yet.</div>}
        </section>
      </div>
      <section className="dashboard-card teacher-dashboard-card">
        <div className="dashboard-card-heading">
          <div><h3>Teachers</h3><p>{teachers.length} teacher accounts</p></div>
          <button className="subtle-link" type="button" onClick={() => onNavigate("teachers")}>View teacher list</button>
        </div>
        {teachers.length ? (
          <ul className="dashboard-teacher-list">
            {teachers.slice(0, 6).map((teacher) => (
              <li key={teacher.id}>
                <strong>{teacher.name}</strong>
                <small>{teacher.assigned_classes.join(", ") || "No classes assigned"}</small>
              </li>
            ))}
          </ul>
        ) : <div className="chart-empty">No teacher accounts have been created yet.</div>}
      </section>
      <div className="dashboard-shortcuts"><button type="button" onClick={() => onNavigate("students")}><Users size={18} /><span><strong>Manage students</strong><small>Register, search and update accounts</small></span><ChevronRight size={17} /></button><button type="button" onClick={() => onNavigate("import")}><Upload size={18} /><span><strong>Import a spreadsheet</strong><small>Preview and upload multiple results</small></span><ChevronRight size={17} /></button></div>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, note, tint }) {
  return <article className="summary-card"><span className={`summary-icon tint-${tint}`}><Icon size={20} /></span><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></article>;
}

function StudentProfileDetails({ student, onEdit, onClose }) {
  if (!student) return null;

  const sections = [
    {
      title: "Student information",
      fields: [
        ["Full name", student.full_name],
        ["Registration number", student.registration_number],
        ["Class", student.student_class],
        ["Email", student.email],
        ["Phone", student.phone],
      ],
    },
    {
      title: "Parent and guardian",
      fields: [
        ["Father's name", student.father_name],
        ["Father's phone", student.father_phone],
        ["Mother's name", student.mother_name],
        ["Mother's phone", student.mother_phone],
        ["Guardian's name", student.guardian_name],
        ["Relationship", student.guardian_relationship],
        ["Guardian's phone", student.guardian_phone],
      ],
    },
    {
      title: "Home location",
      fields: [
        ["Home address", student.home_address],
        ["Ward / village", student.ward_or_village],
        ["District", student.district],
        ["Region", student.region],
      ],
    },
    {
      title: "Next of kin 1",
      fields: [
        ["Full name", student.kin1_name],
        ["Relationship", student.kin1_relationship],
        ["Phone", student.kin1_phone],
        ["Email", student.kin1_email],
        ["Address", student.kin1_address],
      ],
    },
    {
      title: "Next of kin 2",
      fields: [
        ["Full name", student.kin2_name],
        ["Relationship", student.kin2_relationship],
        ["Phone", student.kin2_phone],
        ["Email", student.kin2_email],
        ["Address", student.kin2_address],
      ],
    },
    {
      title: "Account information",
      fields: [
        ["Account status", student.is_active ? "Active" : "Inactive"],
        [
          "Password change at next sign-in",
          student.must_change_password ? "Required" : "Not required",
        ],
        [
          "Registration date",
          student.created_at
            ? new Date(student.created_at).toLocaleDateString()
            : "",
        ],
      ],
    },
  ];

  return (
    <div className="student-profile-view">
      <header className="student-profile-view-heading">
        <span className="student-profile-view-avatar">
          {student.profile_photo_url
            ? <img src={student.profile_photo_url} alt="" />
            : student.full_name?.charAt(0) || "S"}
        </span>
        <div>
          <strong>{student.full_name}</strong>
          <span>{student.registration_number} · {student.student_class || "No class assigned"}</span>
        </div>
      </header>
      <div className="student-profile-view-grid">
        {sections.map((section) => (
          <section className="student-profile-view-section" key={section.title}>
            <h3>{section.title}</h3>
            <dl>
              {section.fields.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || "Not provided"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <footer className="student-profile-view-actions">
        <button className="admin-button secondary" type="button" onClick={onClose}>
          Close
        </button>
        <button className="admin-button primary" type="button" onClick={onEdit}>
          <Pencil size={15} /> Edit student
        </button>
      </footer>
    </div>
  );
}

function GraduationCapIcon() {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2 10 10-5 10 5-10 5-10-5Z" /><path d="M6 12v5c3.5 2.5 8.5 2.5 12 0v-5M22 10v6" /></svg>;
}

function DownloadIcon() {
  return <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 2v10m0 0 4-4m-4 4L6 8M3 14v3h14v-3" /></svg>;
}

export default AdminDashboard;
