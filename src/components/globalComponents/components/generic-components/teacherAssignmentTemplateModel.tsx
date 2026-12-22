import React, { useEffect, useState } from "react";
import { AssignmentTemplate, AssignmentTemplateBinding } from "src/types/assignments";
import { canCustomizeAssignments, clearTeacherDefaultBinding, getTeacherBindings, listAssignmentTemplates, setTeacherDefaultBinding } from "src/utils/api/assignmentApi";
import { api } from "src/utils/api/http";
import { assignmentError } from "src/utils/api/assignmentLifecycle";
import { assignmentFormatLabel, CatalogEntry, TemplateEditorInline, TemplatePreview } from "./templateEditorInline";
import "./teacherAssignmentTemplates.css";

export const TeacherAssignmentTemplatesPanel = () => {
  const teacher = sessionStorage.getItem("email") || "";
  const [templates, setTemplates] = useState<AssignmentTemplate[]>([]);
  const [bindings, setBindings] = useState<AssignmentTemplateBinding[]>([]);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [editor, setEditor] = useState<{ source?: AssignmentTemplate; copy?: boolean }>();
  const [preview, setPreview] = useState<AssignmentTemplate>();
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [canCustomize, setCanCustomize] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([listAssignmentTemplates(), canCustomizeAssignments().catch(() => false)])
      .then(async ([library, enabled]) => {
        if (!active) return;
        setTemplates(library);
        setCanCustomize(enabled);
        if (!enabled) return;
        const [defaults, infractions] = await Promise.all([getTeacherBindings(teacher), api.get<CatalogEntry[]>("/infraction/v1/all")]);
        if (active) { setBindings(defaults); setCatalog(infractions.data); }
      }).catch(error => { if (active) setError(assignmentError(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [teacher]);

  const own = (template: AssignmentTemplate) => teacher.toLowerCase() === template.createdByUserId?.toLowerCase();
  async function handleSetDefault(template: AssignmentTemplate) {
    setBusy(true); setError(""); setMessage("");
    try {
      const binding = await setTeacherDefaultBinding({teacherEmail: teacher, assignmentTemplateId: template.id, infractionName: template.infractionName, level: template.level});
      setBindings(previous => [...previous.filter(row => row.infractionName !== binding.infractionName || row.level !== binding.level), binding]);
      setMessage(`Default set for ${template.infractionName}, Level ${template.level}.`);
    } catch (error) { setError(assignmentError(error)); }
    finally { setBusy(false); }
  }

  async function removeDefault(binding: AssignmentTemplateBinding) {
    setBusy(true); setError(""); setMessage("");
    try {
      await clearTeacherDefaultBinding({teacherEmail: teacher, infractionName: binding.infractionName, level: binding.level});
      setBindings(previous => previous.filter(row => row.id !== binding.id));
      setMessage(`Override removed for ${binding.infractionName}, Level ${binding.level}.`);
    } catch (error) { setError(assignmentError(error)); }
    finally { setBusy(false); }
  }

  return <div className="teacher-assignment-library">
    <h2>Assignment Templates</h2>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {loading ? <p role="status">Loading assignment library…</p> : <>
      {canCustomize && (editor ? <TemplateEditorInline source={editor.source} copy={editor.copy} catalog={catalog} onCancel={() => setEditor(undefined)}
        onSaved={saved => {
          setTemplates(previous => [...previous.filter(template => template.id !== saved.id), saved]);
          setEditor(undefined); setMessage(`Saved ${saved.name}.`);
        }} /> : <button type="button" onClick={() => { setEditor({}); setPreview(undefined); setMessage(""); }}>Create assignment</button>)}
      {preview && <div className="teacher-template-preview"><TemplatePreview template={preview} /><button type="button" onClick={() => setPreview(undefined)}>Close preview</button></div>}
      {!editor && <>
        {canCustomize && <><h3>My default overrides</h3>
        {bindings.length === 0 ? <p>School or REPS defaults apply.</p> : <ul>{bindings.map(binding => <li key={binding.id}>
          {binding.infractionName} · Level {binding.level} · {templates.find(template => template.id === binding.assignmentTemplateId)?.name || "Current template"}{" "}
          <button type="button" disabled={busy} onClick={() => void removeDefault(binding)}>Remove override</button>
        </li>)}</ul>}</>}
        <label>Search assignments<input value={search} onChange={event => setSearch(event.target.value)} /></label>
        {[
          { title: "REPS defaults", matches: (template: AssignmentTemplate) => template.createdBySystem },
          { title: "My assignments", matches: own },
          { title: "School and shared assignments", matches: (template: AssignmentTemplate) => !template.createdBySystem && !own(template) },
        ].slice(0, canCustomize ? 3 : 1).map(group => {
          const rows = templates.filter(template => template.active !== false && group.matches(template) &&
            `${template.name} ${template.infractionName}`.toLowerCase().includes(search.trim().toLowerCase()));
          return <div key={group.title}><h3>{group.title}</h3>
            {rows.length === 0 ? <p>No matching assignments.</p> : rows.map(template => <article className="teacher-template-row" key={template.id}>
              <div><h4>{template.name}</h4><p>{template.infractionName} · Level {template.level} · {assignmentFormatLabel(template)}</p></div>
              <div className="teacher-template-actions">
                <button type="button" onClick={() => setPreview(template)}>Preview</button>
                {canCustomize && <button type="button" onClick={() => { setPreview(undefined); setEditor({ source: template, copy: true }); }}>Duplicate</button>}
                {canCustomize && own(template) && !template.createdBySystem && <button type="button" onClick={() => { setPreview(undefined); setEditor({ source: template }); }}>Edit</button>}
                {canCustomize && template.level >= 1 && template.level <= 3 && !template.createdBySystem &&
                  <button type="button" disabled={busy || bindings.some(binding => binding.assignmentTemplateId === template.id)}
                    onClick={() => void handleSetDefault(template)}>Use as my default</button>}
              </div>
            </article>)}
          </div>;
        })}
      </>}
    </>}
  </div>;
};
