import { useEffect, useState } from "react";
import { Save, Users } from "lucide-react";
import api from "../api/client";
import { getSubjectOptions } from "../subjects";
import "./BulkResultEntry.css";

const subjectCount = 6;
const currentAcademicYear = new Date().getFullYear();

function BulkResultEntry() {
  const [classes, setClasses] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [term, setTerm] = useState("");
  const [academicYear, setAcademicYear] = useState(currentAcademicYear);
  const [subjects, setSubjects] = useState(Array(subjectCount).fill(""));
  const [students, setStudents] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    api.get("portal/results/bulk/")
      .then(({ data }) => {
        if (active) {
          setClasses(data.classes || []);
          setAvailableSubjects(data.subjects || []);
        }
      })
      .catch((requestError) => {
        if (active) setError(errorText(requestError));
      })
      .finally(() => {
        if (active) setLoadingClasses(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadStudents() {
      if (!selectedClass) {
        setStudents([]);
        setLoadingStudents(false);
        return;
      }
      setLoadingStudents(true);
      setError("");
      setNotice("");
      setSaved(false);
      try {
        const { data } = await api.get("portal/results/bulk/", {
          params: { class: selectedClass },
        });
        if (active) {
          setClasses(data.classes || []);
          setAvailableSubjects(data.subjects || []);
          setStudents((data.students || []).map((student) => ({
            ...student,
            marks: Array(subjectCount).fill(""),
          })));
        }
      } catch (requestError) {
        if (active) {
          setStudents([]);
          setError(errorText(requestError));
        }
      } finally {
        if (active) setLoadingStudents(false);
      }
    }
    loadStudents();
    return () => { active = false; };
  }, [selectedClass]);

  const normalizedSubjects = subjects.map((subject) => subject.trim());
  const subjectOptions = getSubjectOptions(availableSubjects);
  const uniqueSubjects = new Set(normalizedSubjects.map((subject) => subject.toLowerCase()));
  const subjectsAreValid = (
    normalizedSubjects.every(Boolean) &&
    uniqueSubjects.size === subjectCount
  );
  const marksAreComplete = students.length > 0 && students.every(
    (student) => student.marks.every((mark) => mark !== ""),
  );
  const canSave = (
    selectedClass &&
    term.trim() &&
    Number.isInteger(Number(academicYear)) &&
    Number(academicYear) >= 2000 &&
    Number(academicYear) <= currentAcademicYear + 1 &&
    subjectsAreValid &&
    marksAreComplete &&
    !saving &&
    !saved
  );

  function updateSubject(index, value) {
    setSubjects((current) => current.map((subject, itemIndex) => (
      itemIndex === index ? value : subject
    )));
    setSaved(false);
    setError("");
    setNotice("");
  }

  function updateMark(studentId, subjectIndex, value) {
    setStudents((current) => current.map((student) => (
      student.id === studentId
        ? {
            ...student,
            marks: student.marks.map((mark, itemIndex) => (
              itemIndex === subjectIndex ? value : mark
            )),
          }
        : student
    )));
    setSaved(false);
    setError("");
    setNotice("");
  }

  function changeClass(value) {
    setSelectedClass(value);
    setTerm("");
    setSubjects(Array(subjectCount).fill(""));
    setError("");
    setNotice("");
  }

  async function saveResults(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const { data } = await api.post("portal/results/bulk/", {
        student_class: selectedClass,
        term,
        academic_year: academicYear,
        subjects: normalizedSubjects,
        students: students.map((student) => ({
          registration_number: student.registration_number,
          marks: student.marks,
        })),
      });
      setSaved(true);
      setNotice(
        `Saved ${data.created_count} results for ${data.student_count} students.`,
      );
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bulk-results-card">
      <header className="bulk-results-heading">
        <div>
          <h2>Bulk class results</h2>
          <p>Enter six subject marks for every active student in the selected class.</p>
        </div>
        <Users size={22} aria-hidden="true" />
      </header>

      {error && <div className="bulk-results-alert" role="alert">{error}</div>}
      {notice && <div className="bulk-results-notice" role="status">{notice}</div>}

      <form onSubmit={saveResults}>
        <div className="bulk-results-settings">
          <label>Class
            <select
              required
              value={selectedClass}
              onChange={(event) => changeClass(event.target.value)}
              disabled={loadingClasses}
            >
              <option value="">{loadingClasses ? "Loading classes..." : "Choose a class"}</option>
              {classes.map((className) => (
                <option key={className} value={className}>{className}</option>
              ))}
            </select>
          </label>
          <label>Term
            <input
              required
              maxLength={60}
              value={term}
              onChange={(event) => {
                setTerm(event.target.value);
                setSaved(false);
                setNotice("");
              }}
              placeholder="e.g. Term 1"
            />
          </label>
          <label>Academic year
            <input
              required
              type="number"
              min="2000"
              max={currentAcademicYear + 1}
              value={academicYear}
              onChange={(event) => {
                setAcademicYear(event.target.value);
                setSaved(false);
                setNotice("");
              }}
            />
          </label>
        </div>

        <fieldset className="bulk-subject-settings">
          <legend>Subjects for this class and term</legend>
          <div className="bulk-subject-grid">
            {subjects.map((subject, index) => (
              <label key={index}>Subject {index + 1}
                <select
                  required
                  value={subject}
                  onChange={(event) => updateSubject(index, event.target.value)}
                >
                  <option value="">Choose a subject</option>
                  {subject && !subjectOptions.includes(subject) && (
                    <option value={subject}>{subject}</option>
                  )}
                  {subjectOptions.map((subjectOption) => (
                    <option
                      key={subjectOption}
                      value={subjectOption}
                      disabled={normalizedSubjects.some(
                        (value, subjectIndex) => subjectIndex !== index &&
                          value.toLocaleLowerCase() === subjectOption.toLocaleLowerCase(),
                      )}
                    >
                      {subjectOption}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p>Enter six different subject names. Marks must be between 0 and 100.</p>
          {normalizedSubjects.every(Boolean) && uniqueSubjects.size !== subjectCount && (
            <p className="bulk-subject-error" role="alert">Each subject name must be different.</p>
          )}
        </fieldset>

        <div className="bulk-roster-heading">
          <h3>Student marks</h3>
          <span>{loadingStudents ? "Loading class..." : `${students.length} students`}</span>
        </div>
        <div className="bulk-results-table-wrap">
          <table className="bulk-results-table">
            <thead>
              <tr>
                <th>Student</th>
                {subjects.map((subject, index) => (
                  <th key={index}>{subject.trim() || `Subject ${index + 1}`}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td>
                    <strong>{student.full_name}</strong>
                    <small>{student.registration_number}</small>
                  </td>
                  {student.marks.map((mark, subjectIndex) => (
                    <td key={subjectIndex}>
                      <input
                        required
                        aria-label={`${student.full_name} ${subjects[subjectIndex] || `subject ${subjectIndex + 1}`} marks`}
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={mark}
                        onChange={(event) => updateMark(student.id, subjectIndex, event.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!selectedClass && <p className="bulk-results-empty">Choose a class to load its students.</p>}
          {selectedClass && !loadingStudents && !students.length && (
            <p className="bulk-results-empty">No active students are available in this class.</p>
          )}
        </div>
        <div className="bulk-results-actions">
          <span>All six marks are required for every active student. The class saves as one transaction.</span>
          <button type="submit" disabled={!canSave}>
            <Save size={16} /> {saving ? "Saving results..." : saved ? "Results saved" : "Save class results"}
          </button>
        </div>
      </form>
    </section>
  );
}

function errorText(error) {
  const data = error.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (data && typeof data === "object") return Object.values(data).flat().join(" ");
  return "Something went wrong. Please try again.";
}

export default BulkResultEntry;
