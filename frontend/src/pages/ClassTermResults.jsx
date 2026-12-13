import { useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import "./ClassTermResults.css";

function ClassTermResults({
  results,
  onAddResult,
  onEditResult,
  onDeleteResult,
}) {
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");
  const [selectedRegistration, setSelectedRegistration] = useState("");
  const [search, setSearch] = useState("");

  const classes = useMemo(() => [...new Set(
    results.map((result) => result.student_class).filter(Boolean),
  )].sort((left, right) => left.localeCompare(right, undefined, { numeric: true })), [results]);
  const terms = useMemo(() => [...new Set(
    results
      .filter((result) => result.student_class === selectedClass)
      .map((result) => result.term),
  )].sort((left, right) => left.localeCompare(right, undefined, { numeric: true })), [results, selectedClass]);
  const termResults = useMemo(() => results.filter((result) => (
    result.student_class === selectedClass &&
    result.term === selectedTerm
  )), [results, selectedClass, selectedTerm]);
  const students = useMemo(() => {
    const grouped = new Map();
    termResults.forEach((result) => {
      if (!grouped.has(result.registration_number)) {
        grouped.set(result.registration_number, {
          registrationNumber: result.registration_number,
          name: result.student_name,
        });
      }
    });
    const query = search.trim().toLowerCase();
    return [...grouped.values()]
      .filter((student) => !query || student.name.toLowerCase().includes(query))
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [search, termResults]);
  const selectedStudent = students.find(
    (student) => student.registrationNumber === selectedRegistration,
  );
  const studentResults = selectedStudent
    ? termResults
      .filter((result) => result.registration_number === selectedRegistration)
      .sort((left, right) => (
        left.academic_year - right.academic_year ||
        left.subject.localeCompare(right.subject)
      ))
    : [];
  const yearSummaries = selectedStudent
    ? [...new Set(studentResults.map((result) => result.academic_year))]
      .sort((left, right) => right - left)
      .map((year) => {
        const yearResults = studentResults.filter(
          (result) => result.academic_year === year,
        );
        const average = resultAverage(yearResults);
        const classAverages = new Map();
        termResults
          .filter((result) => result.academic_year === year)
          .forEach((result) => {
            const current = classAverages.get(result.registration_number) || {
              total: 0,
              count: 0,
            };
            current.total += Number(result.marks);
            current.count += 1;
            classAverages.set(result.registration_number, current);
          });
        const rankedAverages = [...classAverages.values()]
          .map(({ total, count }) => Math.round((total / count) * 100) / 100)
          .sort((left, right) => right - left);
        return {
          year,
          average,
          position: rankedAverages.findIndex((value) => value === average) + 1,
          classSize: rankedAverages.length,
        };
      })
    : [];

  function changeClass(value) {
    setSelectedClass(value);
    setSelectedTerm("");
    setSelectedRegistration("");
    setSearch("");
  }

  function changeTerm(value) {
    setSelectedTerm(value);
    setSelectedRegistration("");
    setSearch("");
  }

  return (
    <section className="class-term-results">
      <header className="class-term-results-heading">
        <div>
          <h2>Results by class</h2>
          <p>Choose a class and term to find a student and review their full result summary.</p>
        </div>
        {selectedStudent && (
          <button
            className="class-term-back"
            type="button"
            onClick={() => setSelectedRegistration("")}
          >
            <ArrowLeft size={16} /> Back to students
          </button>
        )}
        {onAddResult && (
          <button
            className="class-term-add"
            type="button"
            onClick={onAddResult}
          >
            <Plus size={16} /> Add result
          </button>
        )}
      </header>

      <div className="class-term-filters">
        <label>Class
          <select value={selectedClass} onChange={(event) => changeClass(event.target.value)}>
            <option value="">Choose a class</option>
            {classes.map((studentClass) => (
              <option key={studentClass} value={studentClass}>{studentClass}</option>
            ))}
          </select>
        </label>
        <label>Term
          <select
            value={selectedTerm}
            onChange={(event) => changeTerm(event.target.value)}
            disabled={!selectedClass}
          >
            <option value="">Choose a term</option>
            {terms.map((term) => <option key={term} value={term}>{term}</option>)}
          </select>
        </label>
      </div>

      {!selectedClass && (
        <p className="class-term-empty">Choose a class to view its terms.</p>
      )}
      {selectedClass && !selectedTerm && (
        <p className="class-term-empty">Choose a term to see student names.</p>
      )}
      {selectedTerm && !termResults.length && (
        <p className="class-term-empty">No results are available for this class and term.</p>
      )}

      {selectedTerm && termResults.length > 0 && !selectedStudent && (
        <div className="class-term-student-list">
          <div className="class-term-student-list-heading">
            <div>
              <h3>Students</h3>
              <p>{students.length} {students.length === 1 ? "student" : "students"}</p>
            </div>
            <label>
              <span className="sr-only">Search students</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search students"
              />
            </label>
          </div>
          {students.length ? (
            <div className="class-term-name-list">
              {students.map((student) => (
                <button
                  key={student.registrationNumber}
                  type="button"
                  aria-label={`View results for ${student.name}`}
                  onClick={() => setSelectedRegistration(student.registrationNumber)}
                >
                  <span>{student.name}</span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : (
            <p className="class-term-empty">No students match this search.</p>
          )}
        </div>
      )}

      {selectedStudent && (
        <div className="class-term-student-report">
          <section className="class-term-identity" aria-label="Student identity">
            <span className="class-term-avatar">{selectedStudent.name.charAt(0)}</span>
            <div>
              <span>STUDENT RESULTS</span>
              <strong>{selectedStudent.name}</strong>
              <small>Registration: {selectedStudent.registrationNumber} · Class: {selectedClass}</small>
            </div>
          </section>

          <section className="class-term-summary">
            {yearSummaries.map((summary) => (
              <div className="class-term-summary-card" key={summary.year}>
                <div>
                  <span>Average · {summary.year}</span>
                  <strong>{summary.average.toFixed(2)}%</strong>
                </div>
                <div>
                  <span>Position in class</span>
                  <strong>
                    {summary.position > 0
                      ? `${summary.position} / ${summary.classSize}`
                      : "—"}
                  </strong>
                </div>
              </div>
            ))}
          </section>

          <section className="class-term-report-card">
            <header>
              <div>
                <h3>Subject results</h3>
                <p>{selectedTerm} · {studentResults.length} {studentResults.length === 1 ? "subject" : "subjects"}</p>
              </div>
            </header>
            <div className="class-term-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Marks</th>
                    <th>Grade</th>
                    <th>Academic year</th>
                    {onEditResult && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {studentResults.map((result) => (
                    <tr key={result.id}>
                      <td>{result.subject}</td>
                      <td>{Number(result.marks).toFixed(2)}</td>
                      <td><span className="class-term-grade">{result.grade}</span></td>
                      <td>{result.academic_year}</td>
                      {onEditResult && (
                        <td>
                          <div className="class-term-actions">
                            <button
                              type="button"
                              aria-label={`Edit ${result.subject} result`}
                              title="Edit result"
                              onClick={() => onEditResult(result)}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="class-term-delete"
                              aria-label={`Delete ${result.subject} result`}
                              title="Delete result"
                              onClick={() => onDeleteResult?.(result)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function resultAverage(results) {
  if (!results.length) return 0;
  return Math.round(
    (results.reduce((total, result) => total + Number(result.marks), 0) / results.length) * 100,
  ) / 100;
}

export default ClassTermResults;
