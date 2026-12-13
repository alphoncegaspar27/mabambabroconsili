import { useState } from "react";
import { CalendarDays, Mail, Plus, Save, ShieldCheck, UserRound, X } from "lucide-react";
import { getSubjectOptions } from "../subjects";
import "./TeacherProfileDetails.css";

function TeacherProfileDetails({ teacher, subjectOptions = [], onClose, onSave }) {
  const [classAssignments, setClassAssignments] = useState(() => (
    teacher.class_assignments || []
  ).map((assignment) => ({
    student_class: assignment.student_class,
    subjects: assignment.subjects.map((subject) => subject.subject),
  })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function saveAssignments(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updatedTeacher = await onSave(classAssignments.map((assignment) => ({
        student_class: assignment.student_class,
        subjects: assignment.subjects.filter(Boolean),
      })));
      setClassAssignments((updatedTeacher.class_assignments || []).map((assignment) => ({
        student_class: assignment.student_class,
        subjects: assignment.subjects.map((subject) => subject.subject),
      })));
      setNotice("Subject assignments saved.");
    } catch (saveError) {
      setError(saveError.message || "Unable to save subject assignments.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="teacher-profile-details">
      <header className="teacher-profile-identity">
        <span className="teacher-profile-avatar">
          {teacher.profile_photo_url
            ? <img src={teacher.profile_photo_url} alt="" />
            : teacher.name?.charAt(0) || "T"}
        </span>
        <div>
          <strong>{teacher.name}</strong>
          <span>{teacher.username}</span>
        </div>
        <b className={`status-pill ${teacher.is_active ? "status-active" : "status-inactive"}`}>
          {teacher.is_active ? "Active" : "Inactive"}
        </b>
      </header>

      <section className="teacher-profile-contact">
        <div><Mail size={15} /><span>Email</span><strong>{teacher.email || "Not provided"}</strong></div>
        <div><UserRound size={15} /><span>Account</span><strong>{teacher.username}</strong></div>
        <div>
          <CalendarDays size={15} />
          <span>Joined</span>
          <strong>{teacher.date_joined?.slice(0, 10) || "Not available"}</strong>
        </div>
      </section>

      <form className="teacher-profile-assignments" onSubmit={saveAssignments}>
        <div className="teacher-profile-section-heading">
          <div>
            <h3>Classes, subjects, and performance</h3>
            <p>Subject averages use all results recorded for that subject in the assigned class.</p>
          </div>
        </div>

        {classAssignments.length ? classAssignments.map((assignment, index) => {
          const classData = teacher.class_assignments?.find(
            (item) => item.student_class === assignment.student_class,
          );
          const subjects = classData?.subjects || [];
          return (
            <section className="teacher-class-performance" key={assignment.student_class}>
              <h4>{assignment.student_class}</h4>
              <div className="teacher-profile-subjects">
                <span>Subjects taught in this class</span>
                {assignment.subjects.map((subject, subjectIndex) => {
                  const options = getSubjectOptions([...subjectOptions, subject].filter(Boolean));
                  return (
                    <div className="teacher-profile-subject-row" key={`${assignment.student_class}-${subjectIndex}`}>
                      <select
                        value={subject}
                        onChange={(event) => {
                          setClassAssignments((current) => current.map((item, itemIndex) => (
                            itemIndex === index
                              ? {
                                  ...item,
                                  subjects: item.subjects.map((itemSubject, itemSubjectIndex) => (
                                    itemSubjectIndex === subjectIndex ? event.target.value : itemSubject
                                  )),
                                }
                              : item
                          )));
                          setNotice("");
                        }}
                      >
                        <option value="">Choose a subject</option>
                        {subject && !options.includes(subject) && <option value={subject}>{subject}</option>}
                        {options.map((option) => (
                          <option
                            key={option}
                            value={option}
                            disabled={assignment.subjects.some(
                              (itemSubject, itemSubjectIndex) => itemSubjectIndex !== subjectIndex &&
                                itemSubject.toLocaleLowerCase() === option.toLocaleLowerCase(),
                            )}
                          >
                            {option}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label={`Remove subject ${subjectIndex + 1} from ${assignment.student_class}`}
                        onClick={() => {
                          setClassAssignments((current) => current.map((item, itemIndex) => (
                            itemIndex === index
                              ? { ...item, subjects: item.subjects.filter((_, itemSubjectIndex) => itemSubjectIndex !== subjectIndex) }
                              : item
                          )));
                          setNotice("");
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="teacher-profile-add-subject"
                  onClick={() => {
                    setClassAssignments((current) => current.map((item, itemIndex) => (
                      itemIndex === index
                        ? { ...item, subjects: [...item.subjects, ""] }
                        : item
                    )));
                    setNotice("");
                  }}
                >
                  <Plus size={14} /> Add subject
                </button>
              </div>
              {subjects.length ? (
                <div className="teacher-performance-table-wrap">
                  <table className="teacher-performance-table">
                    <thead><tr><th>Subject</th><th>Average mark</th><th>Results recorded</th></tr></thead>
                    <tbody>{subjects.map((subject) => (
                      <tr key={subject.subject}>
                        <td>{subject.subject}</td>
                        <td>{subject.average_marks === null ? "—" : `${Number(subject.average_marks).toFixed(2)}%`}</td>
                        <td>{subject.result_count}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : (
                <p className="teacher-profile-empty">No subjects are assigned to this class yet.</p>
              )}
            </section>
          );
        }) : (
          <p className="teacher-profile-empty">
            No classes are assigned to this teacher yet.
          </p>
        )}

        {error && <div className="teacher-profile-error" role="alert">{error}</div>}
        {notice && <div className="teacher-profile-notice" role="status">{notice}</div>}
        <footer className="teacher-profile-actions">
          <button className="admin-button secondary" type="button" onClick={onClose}>
            Close
          </button>
          <button className="admin-button primary" type="submit" disabled={saving || !classAssignments.length}>
            <Save size={15} /> {saving ? "Saving..." : "Save subjects"}
          </button>
        </footer>
      </form>

      <p className="teacher-profile-access-note">
        <ShieldCheck size={14} /> Result-entry access remains limited to assigned classes.
      </p>
    </div>
  );
}

export default TeacherProfileDetails;
