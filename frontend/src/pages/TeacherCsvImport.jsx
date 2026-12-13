import { useState } from "react";
import { Check, FileSpreadsheet, Upload } from "lucide-react";
import api from "../api/client";
import "./TeacherCsvImport.css";

function TeacherCsvImport({ onImported }) {
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);

  async function previewFile(event) {
    const input = event.target;
    const selectedFile = input.files?.[0] || null;
    input.value = "";
    setFile(selectedFile);
    setRows([]);
    setError("");
    setNotice("");
    if (!selectedFile) return;

    const payload = new FormData();
    payload.append("file", selectedFile);
    setPreviewing(true);
    try {
      const { data } = await api.post("portal/teacher/import/preview/", payload);
      setRows(data.rows.map((row) => ({ ...row, selected: row.valid })));
      setNotice(`${data.valid_count} valid · ${data.invalid_count} need attention`);
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setPreviewing(false);
    }
  }

  async function importRows() {
    setError("");
    setNotice("");
    setImporting(true);
    try {
      const selectedRows = rows.map((row) => ({
        row_number: row.row_number,
        regno: row.regno,
        subject: row.subject,
        marks: row.marks,
        term: row.term,
        academic_year: row.academic_year,
        student_class: row.student_class,
        selected: row.selected,
      }));
      const { data } = await api.post("portal/teacher/import/confirm/", {
        rows: selectedRows,
      });
      setRows([]);
      setFile(null);
      setNotice(`Imported ${data.imported} results · skipped ${data.skipped}.`);
      await onImported();
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setImporting(false);
    }
  }

  const selectedCount = rows.filter((row) => row.valid && row.selected).length;

  return (
    <section className="teacher-import-card">
      <header className="teacher-import-heading">
        <div>
          <h2>Import results from CSV</h2>
          <p>Only results for students in your assigned classes can be imported.</p>
        </div>
        <FileSpreadsheet size={22} aria-hidden="true" />
      </header>

      <div className="teacher-import-upload">
        <label>
          <Upload size={18} />
          <span>{previewing ? "Checking CSV..." : file?.name || "Choose a CSV file"}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={previewFile}
            disabled={previewing || importing}
          />
        </label>
        <small>
          Maximum 5 MB. Required columns: RegNo, Subject, Marks, Term. Year and Class are optional.
          {" "}<a href="/api/portal/import/template.csv">Download the CSV template</a>
        </small>
      </div>

      {error && <div className="teacher-import-alert" role="alert">{error}</div>}
      {notice && <div className="teacher-import-notice" role="status">{notice}</div>}

      {rows.length > 0 && (
        <>
          <div className="teacher-import-table-wrap">
            <table className="teacher-import-table">
              <thead>
                <tr>
                  <th>Import</th><th>Row</th><th>RegNo</th><th>Student</th>
                  <th>Class</th><th>Subject</th><th>Marks</th><th>Term</th>
                  <th>Academic year</th><th>Validation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.row_number}-${index}`} className={row.valid ? "" : "invalid"}>
                    <td>
                      <input
                        aria-label={`Include row ${row.row_number}`}
                        type="checkbox"
                        checked={Boolean(row.selected)}
                        disabled={!row.valid || importing}
                        onChange={(event) => setRows((current) => current.map((item, itemIndex) => (
                          itemIndex === index
                            ? { ...item, selected: event.target.checked }
                            : item
                        )))}
                      />
                    </td>
                    <td>{row.row_number}</td>
                    <td>{row.regno}</td>
                    <td>{row.student_name || "—"}</td>
                    <td>{row.student_class || "—"}</td>
                    <td>{row.subject}</td>
                    <td>{row.marks}</td>
                    <td>{row.term}</td>
                    <td>{row.academic_year}</td>
                    <td>{row.valid ? "Ready" : row.errors.join(" ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="teacher-import-actions">
            <span>{selectedCount} valid rows selected</span>
            <button type="button" onClick={importRows} disabled={!selectedCount || importing}>
              <Check size={16} /> {importing ? "Importing..." : "Import selected results"}
            </button>
          </footer>
        </>
      )}
    </section>
  );
}

function errorText(error) {
  const data = error.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (data && typeof data === "object") return Object.values(data).flat().join(" ");
  return "Could not import the CSV. Please try again.";
}

export default TeacherCsvImport;
