import { useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  FileText,
  Image,
  MessageSquareText,
  Pencil,
  Plus,
  School,
  Trash2,
  Users,
  X,
} from "lucide-react";
import api from "../api/client";
import "./SchoolContent.css";

const sections = [
  { id: "info", label: "School information", icon: School },
  { id: "events", label: "Events", icon: CalendarDays },
  { id: "exams", label: "Published exams", icon: FileText },
  { id: "slides", label: "Hero slides", icon: Image },
  { id: "leaders", label: "School leaders", icon: Users },
  { id: "feedback", label: "Parent feedback", icon: MessageSquareText },
];

const definitions = {
  events: {
    title: "Events",
    endpoint: "portal/content/events/",
    name: (item) => item.title,
    fields: [
      { key: "title", label: "Event title", required: true, maxLength: 200 },
      { key: "event_date", label: "Event date", type: "date", required: true },
      { key: "summary", label: "Short summary", maxLength: 500 },
      { key: "image", label: "Event image", type: "image" },
      { key: "description", label: "Description", type: "textarea" },
      { key: "announcement", label: "Announcement", type: "textarea" },
      { key: "is_published", label: "Publish this event", type: "checkbox" },
    ],
  },
  exams: {
    title: "Published examination documents",
    endpoint: "portal/content/exams/",
    name: (item) => item.title,
    fields: [
      { key: "title", label: "Document title", required: true, maxLength: 200 },
      {
        key: "level",
        label: "Education level",
        type: "select",
        required: true,
        options: [["O_LEVEL", "O-Level"], ["A_LEVEL", "A-Level"]],
      },
      { key: "form_level", label: "Form", type: "number", min: 1, max: 6, required: true },
      { key: "exam_name", label: "Examination name", required: true, maxLength: 100 },
      { key: "year", label: "Year", type: "number", min: 2000, required: true },
      { key: "document", label: "PDF document", type: "pdf" },
      { key: "is_published", label: "Publish this document", type: "checkbox" },
    ],
  },
  slides: {
    title: "Homepage hero slides",
    endpoint: "portal/content/slides/",
    name: (item) => item.title,
    fields: [
      { key: "title", label: "Slide title", required: true, maxLength: 200 },
      { key: "subtitle", label: "Subtitle", maxLength: 255 },
      { key: "image", label: "Slide image", type: "image", required: true },
      { key: "order", label: "Display order", type: "number", min: 0 },
      { key: "is_active", label: "Show this slide", type: "checkbox" },
    ],
  },
  leaders: {
    title: "School leadership profiles",
    endpoint: "portal/content/leaders/",
    name: (item) => item.full_name,
    fields: [
      {
        key: "role",
        label: "Leadership role",
        type: "select",
        required: true,
        options: [
          ["headmaster", "Headmaster"],
          ["second_master", "Second Master"],
          ["academic_master", "Academic Master"],
        ],
      },
      { key: "full_name", label: "Full name", required: true, maxLength: 150 },
      { key: "phone", label: "Public phone", type: "tel", maxLength: 30 },
      { key: "email", label: "Public email", type: "email" },
      { key: "biography", label: "About", type: "textarea" },
      { key: "photo", label: "Portrait photo", type: "image", required: true },
    ],
  },
};

const emptySchoolInfo = {
  name: "",
  history: "",
  motto: "",
  vision: "",
  mission: "",
  core_values: "",
  address: "",
  phone: "",
  email: "",
  necta_center_number: "",
};

function getErrorMessage(error) {
  const data = error.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (data && typeof data === "object") return Object.values(data).flat().join(" ");
  return "Could not complete the request. Please try again.";
}

function SchoolContent({ notify }) {
  const [tab, setTab] = useState("info");
  const [records, setRecords] = useState([]);
  const [schoolInfo, setSchoolInfo] = useState(emptySchoolInfo);
  const [hasSchoolInfo, setHasSchoolInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const current = sections.find((section) => section.id === tab);
  const definition = definitions[tab];

  useEffect(() => {
    let active = true;
    async function loadContent() {
      setLoading(true);
      setError("");
      try {
        if (tab === "info") {
          const { data } = await api.get("portal/content/school-info/");
          if (!active) return;
          setHasSchoolInfo(data.configured);
          setSchoolInfo(data.info || emptySchoolInfo);
        } else {
          const { data } = await api.get(tab === "feedback"
            ? "portal/content/feedback/"
            : definition.endpoint);
          if (active) setRecords(data);
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadContent();
    return () => { active = false; };
  }, [definition?.endpoint, tab]);

  async function refresh() {
    if (tab === "info") {
      const { data } = await api.get("portal/content/school-info/");
      setHasSchoolInfo(data.configured);
      setSchoolInfo(data.info || emptySchoolInfo);
    } else {
      const { data } = await api.get(tab === "feedback"
        ? "portal/content/feedback/"
        : definition.endpoint);
      setRecords(data);
    }
  }

  function openCreate() {
    setSelected(null);
    setForm(Object.fromEntries(definition.fields.map((field) => [
      field.key,
      field.type === "checkbox" ? false : "",
    ])));
    setError("");
    setModal(true);
  }

  function openEdit(item) {
    setSelected(item);
    setForm({ ...item });
    setError("");
    setModal(true);
  }

  async function saveSchoolInfo(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.request({
        method: hasSchoolInfo ? "PATCH" : "POST",
        url: "portal/content/school-info/",
        data: schoolInfo,
      });
      setHasSchoolInfo(true);
      notify("School information saved.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function saveRecord(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const hasFile = definition.fields.some((field) => field.type === "image" || field.type === "pdf");
      let payload = form;
      if (hasFile) {
        payload = new FormData();
        definition.fields.forEach((field) => {
          const value = form[field.key];
          if (field.type === "image" || field.type === "pdf") {
            if (value instanceof File) payload.append(field.key, value);
          } else if (value !== undefined && value !== null && value !== "") {
            payload.append(field.key, typeof value === "boolean" ? String(value) : value);
          }
        });
      }
      const url = selected ? `${definition.endpoint}${selected.id}/` : definition.endpoint;
      await api.request({
        method: selected ? "PATCH" : "POST",
        url,
        data: payload,
      });
      setModal(false);
      await refresh();
      notify(selected ? "School content updated." : "School content added.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function updateFeedback(item) {
    try {
      await api.patch(`portal/content/feedback/${item.id}/`, {
        is_approved: !item.is_approved,
      });
      await refresh();
      notify(item.is_approved ? "Feedback hidden from the website." : "Feedback approved for the website.");
    } catch (requestError) {
      notify(getErrorMessage(requestError));
    }
  }

  async function deleteRecord(item) {
    const description = tab === "feedback"
      ? `Delete feedback from ${item.name || "this parent"}?`
      : `Delete "${definition.name(item)}"? This cannot be undone.`;
    if (!window.confirm(description)) return;
    try {
      await api.delete(`${tab === "feedback" ? "portal/content/feedback/" : definition.endpoint}${item.id}/`);
      await refresh();
      notify("School content deleted.");
    } catch (requestError) {
      notify(getErrorMessage(requestError));
    }
  }

  return (
    <section className="admin-panel school-content-panel">
      <div className="admin-section-heading school-content-heading">
        <div>
          <h2>School content</h2>
          <p>Manage the information and updates displayed on the public school website.</p>
        </div>
        {definition && (
          <button className="admin-button primary" type="button" onClick={openCreate}>
            <Plus size={16} /> Add {tab === "exams" ? "document" : tab === "slides" ? "slide" : tab === "leaders" ? "leader profile" : "event"}
          </button>
        )}
      </div>

      <div className="content-tabs" role="tablist" aria-label="School content sections">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "active" : ""}
            key={id}
            onClick={() => setTab(id)}
          >
            <Icon size={16} />{label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="admin-loading"><span className="portal-spinner" /> Loading {current.label.toLowerCase()}...</div>
      ) : error && !modal && tab !== "info" ? (
        <div className="admin-form-error content-error">{error}</div>
      ) : tab === "info" ? (
        <form className="school-info-form" onSubmit={saveSchoolInfo}>
          <div className="school-content-subheading">
            <div><h3>School profile</h3><p>This information appears across the public website.</p></div>
          </div>
          <div className="school-info-grid">
            {[
              ["name", "School name", "text"],
              ["motto", "Motto", "text"],
              ["email", "Public email", "email"],
              ["phone", "Public phone", "tel"],
              ["necta_center_number", "NECTA center number", "text"],
              ["address", "Address", "text"],
              ["history", "School history", "textarea"],
              ["vision", "Vision", "textarea"],
              ["mission", "Mission", "textarea"],
              ["core_values", "Core values", "textarea"],
            ].map(([key, label, type]) => (
              <label className={type === "textarea" || key === "address" ? "content-field-wide" : ""} key={key}>
                {label}
                {type === "textarea" ? (
                  <textarea rows={key === "history" ? 4 : 3} value={schoolInfo[key] || ""} onChange={(event) => setSchoolInfo({ ...schoolInfo, [key]: event.target.value })} />
                ) : (
                  <input type={type} required={key === "name"} value={schoolInfo[key] || ""} onChange={(event) => setSchoolInfo({ ...schoolInfo, [key]: event.target.value })} />
                )}
              </label>
            ))}
          </div>
          {error && <div className="admin-form-error">{error}</div>}
          <div className="content-form-actions"><button className="admin-button primary" disabled={saving}><Check size={16} /> {saving ? "Saving..." : "Save school information"}</button></div>
        </form>
      ) : tab === "feedback" ? (
        <div className="content-record-list">
          {!records.length && <div className="admin-empty">No parent feedback has been submitted.</div>}
          {records.map((item) => (
            <article className="feedback-record" key={item.id}>
              <div className="feedback-record-body">
                <div className="feedback-record-heading">
                  <strong>{item.name || "Anonymous parent"}</strong>
                  <span className={`status-pill ${item.is_approved ? "status-active" : "status-inactive"}`}>{item.is_approved ? "Published" : "Pending review"}</span>
                </div>
                <p>{item.message}</p>
                <small>{new Date(item.submitted_at).toLocaleString()}</small>
              </div>
              <div className="table-actions">
                <button type="button" aria-label={item.is_approved ? "Hide feedback" : "Approve feedback"} title={item.is_approved ? "Hide feedback" : "Approve feedback"} onClick={() => updateFeedback(item)}><Check size={16} /></button>
                <button type="button" className="danger" aria-label="Delete feedback" title="Delete feedback" onClick={() => deleteRecord(item)}><Trash2 size={16} /></button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="content-record-list">
          {!records.length && <div className="admin-empty">No {definition.title.toLowerCase()} have been added.</div>}
          {records.map((item) => (
            <article className="content-record" key={item.id}>
              {(item.image || item.photo) && <img className="content-record-image" src={item.image || item.photo} alt="" />}
              <div className="content-record-main">
                <strong>{definition.name(item)}</strong>
                <small>{recordMetadata(tab, item)}</small>
                <span className={`status-pill ${tab === "leaders" || item.is_published || item.is_active ? "status-active" : "status-inactive"}`}>
                  {tab === "leaders" ? "Public profile" : (item.is_published || item.is_active) ? "Active / published" : "Hidden"}
                </span>
              </div>
              {(item.document || item.image || item.photo) && (
                <a className="content-file-link" href={item.document || item.image || item.photo} target="_blank" rel="noreferrer">
                  {item.document ? "View PDF" : "View image"}
                </a>
              )}
              <div className="table-actions">
                <button type="button" aria-label={`Edit ${definition.name(item)}`} title="Edit" onClick={() => openEdit(item)}><Pencil size={16} /></button>
                <button type="button" className="danger" aria-label={`Delete ${definition.name(item)}`} title="Delete" onClick={() => deleteRecord(item)}><Trash2 size={16} /></button>
              </div>
            </article>
          ))}
        </div>
      )}

      {modal && (
        <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(false); }}>
          <section className="admin-modal school-content-modal" role="dialog" aria-modal="true" aria-labelledby="school-content-modal-title">
            <div className="admin-modal-heading">
              <div><h2 id="school-content-modal-title">{selected ? "Edit" : "Add"} {tab === "exams" ? "exam document" : tab === "slides" ? "hero slide" : tab === "leaders" ? "school leader profile" : "event"}</h2><p>Changes will appear on the public school website.</p></div>
              <button type="button" aria-label="Close dialog" onClick={() => setModal(false)}><X size={20} /></button>
            </div>
            <form className="admin-form content-editor-form" onSubmit={saveRecord}>
              {definition.fields.map((field) => (
                <ContentField
                  key={field.key}
                  field={field}
                  value={form[field.key]}
                  hasExistingFile={Boolean(selected && selected[field.key])}
                  onChange={(value) => setForm({ ...form, [field.key]: value })}
                />
              ))}
              {error && <div className="admin-form-error field-wide">{error}</div>}
              <div className="admin-form-actions field-wide">
                <button className="admin-button secondary" type="button" onClick={() => setModal(false)}>Cancel</button>
                <button className="admin-button primary" disabled={saving}>{saving ? "Saving..." : selected ? "Save changes" : "Add content"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

function recordMetadata(tab, item) {
  if (tab === "events") return `${item.event_date}${item.summary ? ` · ${item.summary}` : ""}`;
  if (tab === "exams") return `${item.exam_name} · ${item.level === "A_LEVEL" ? "A-Level" : "O-Level"} · Form ${item.form_level} · ${item.year}`;
  if (tab === "leaders") return `${item.role_label}${item.phone ? ` · ${item.phone}` : ""}${item.email ? ` · ${item.email}` : ""}`;
  return `Display order ${item.order}`;
}

function ContentField({ field, value, hasExistingFile, onChange }) {
  const className = field.type === "textarea" || field.key === "summary" ? "field-wide" : "";
  if (field.type === "checkbox") {
    return (
      <label className={`content-checkbox ${className}`}>
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        {field.label}
      </label>
    );
  }
  if (field.type === "textarea") {
    return <label className={className}>{field.label}<textarea rows={4} value={value || ""} onChange={(event) => onChange(event.target.value)} /></label>;
  }
  if (field.type === "select") {
    return <label>{field.label}<select required={field.required} value={value || ""} onChange={(event) => onChange(event.target.value)}><option value="">Choose level</option>{field.options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>;
  }
  if (field.type === "image" || field.type === "pdf") {
    return (
      <label className="field-wide content-file-field">{field.label}
        <input type="file" accept={field.type === "image" ? "image/jpeg,image/png,image/webp" : "application/pdf,.pdf"} required={field.required && !hasExistingFile} onChange={(event) => onChange(event.target.files?.[0] || "")} />
        <small>{hasExistingFile ? "Leave empty to keep the current file." : field.type === "image" ? "JPG, PNG or WebP; maximum 5 MB." : "PDF file; maximum 10 MB."}</small>
      </label>
    );
  }
  return (
    <label className={className}>{field.label}
      <input
        type={field.type || "text"}
        required={field.required}
        maxLength={field.maxLength}
        min={field.min}
        max={field.max}
        value={value ?? ""}
        onChange={(event) => onChange(field.type === "number" ? event.target.value : event.target.value)}
      />
    </label>
  );
}

export default SchoolContent;
