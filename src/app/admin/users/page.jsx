"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clock3, LoaderCircle, ShieldCheck, UserRound, CalendarDays, Layers3, ArrowLeft, Trash2 } from "lucide-react";
import { deleteUser, getAllUsers, getUserDetail } from "@/lib/auth";
import { getRoles, syncUserRoles } from "@/lib/content";
import { ActivityTrendChart, CompletionDonut, TimePerModuleChart } from "@/components/ProgressCharts";
import UserActivityPanel from "@/components/UserActivityPanel";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatTime(seconds) {
  const total = Math.floor(Number(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [search,setSearch]=useState("");
  const [roleFilter,setRoleFilter]=useState("all");
  const [progressFilter,setProgressFilter]=useState("all");
  const filteredUsers=users.filter(user=>{
    const match=(String(user.name)+" "+String(user.email)).toLowerCase().includes(search.trim().toLowerCase());
    const role=roleFilter==="all"||user.role===roleFilter;
    const complete=user.modulesTotal>0&&user.modulesCompleted>=user.modulesTotal;
    const progress=progressFilter==="all"||(progressFilter==="completed"&&complete)||(progressFilter==="incomplete"&&!complete)||(progressFilter==="no_activity"&&!user.lastLearningActivity);
    return match&&role&&progress;
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [allRoles, setAllRoles] = useState([]);
  const [assignedRoles, setAssignedRoles] = useState(new Set());
  const [rolesBusy, setRolesBusy] = useState(false);
  const [rolesMessage, setRolesMessage] = useState("");
  const [rolesError, setRolesError] = useState(false);
  const detailEpoch = useRef(0);

  const loadUsers = useCallback(async () => {
    setError("");
    try {
      setUsers(await getAllUsers());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  useEffect(() => {
    getRoles().then(setAllRoles).catch(() => setAllRoles([]));
  }, []);

  const openDetail = useCallback(async (user) => {
    const epoch = ++detailEpoch.current;
    setDetailLoading(true);
    setError("");
    try {
      const detail = await getUserDetail(user.id);
      if (epoch !== detailEpoch.current) return;
      setSelected(detail);
      setAssignedRoles(new Set((detail.user?.roles || []).map((role) => role.id)));
      setRolesMessage("");
      setRolesError(false);
      setRolesBusy(false);
    } catch (requestError) {
      if (epoch === detailEpoch.current) setError(requestError.message);
    } finally {
      if (epoch === detailEpoch.current) setDetailLoading(false);
    }
  }, []);

  // Notifications link directly to the authorized user's existing detail view.
  useEffect(()=>{
    const id=new URLSearchParams(window.location.search).get("user");
    if(id&&/^\d+$/.test(id))openDetail({id:Number(id)});
  },[openDetail]);

  const closeDetail = () => {
    detailEpoch.current += 1;
    setSelected(null);
    setRolesBusy(false);
    setRolesMessage("");
    setRolesError(false);
    setDetailLoading(false);
  };

  async function saveRoles() {
    if (rolesBusy || !selected?.user) return;
    const epoch = detailEpoch.current;
    setRolesBusy(true);
    setRolesMessage("");
    setRolesError(false);
    try {
      const updated = await syncUserRoles(selected.user.id, Array.from(assignedRoles));
      // An administrator may have opened a different learner while this request ran.
      // Never replace that learner's displayed roles with another account's response.
      if (epoch !== detailEpoch.current) return;
      setAssignedRoles(new Set((updated.roles || []).map((role) => role.id)));
      setSelected((current) => current ? { ...current, user: { ...current.user, roles: updated.roles, selectedRoleId: updated.selectedRoleId } } : current);
      setRolesMessage("Role assignment saved.");
    } catch (requestError) {
      if (epoch === detailEpoch.current) {
        setRolesMessage(requestError.message || "Could not save role assignment.");
        setRolesError(true);
      }
    } finally {
      if (epoch === detailEpoch.current) setRolesBusy(false);
    }
  }

  async function removeUser(target) {
    if (!window.confirm(`Delete the account “${target.name}”? This removes their training progress, applications, and tokens permanently. This cannot be undone.`)) return;
    setError("");
    try {
      await deleteUser(target.id);
      setSelected(null);
      await loadUsers();
    } catch (requestError) {
      setError(requestError.message || "Could not delete the user.");
    }
  }

  if (selected) {
    const { user, summary, modules, visits } = selected;
    const attempts = Array.isArray(selected.testAttempts) ? selected.testAttempts : [];
    return (
      <div className="min-w-0">
        <button type="button" onClick={closeDetail} className="mb-5 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-4 py-2 text-sm font-semibold text-slate-600 hover:text-blue-700"><ArrowLeft size={15} /> Back to users</button>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><UserRound size={22} /></span><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">User overview</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{user.name}</h2><p className="mt-1 break-all text-sm text-slate-500">{user.email}</p></div></div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold ${user.role === "admin" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{user.role === "admin" && <ShieldCheck size={13} />}{user.role}</span>
            <button type="button" onClick={() => removeUser(user)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-700 transition hover:bg-rose-100"><Trash2 size={15} /> Delete account</button>
          </div>
        </div>

        <UserActivityPanel key={user.id} userId={user.id}/>
        {user.role !== "admin" && (
          <div className="mb-6 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700">Assigned roles</p>
            <p className="mt-1 text-sm text-slate-600">Choose the roles this learner can pick from after login. Their visible modules and sections are filtered by the selected role.</p>
            {rolesMessage && <p className={`mt-3 rounded-xl border px-3 py-2 text-xs ${rolesError ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role={rolesError ? "alert" : "status"}>{rolesMessage}</p>}
            {allRoles.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 py-5 text-sm text-slate-500">No roles exist yet. Create roles in the <strong>Roles</strong> admin page first.</p>
            ) : (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {allRoles.map((role) => (
                  <label key={role.id} className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700">
                    <input type="checkbox" checked={assignedRoles.has(role.id)} onChange={() => setAssignedRoles((current) => { const next = new Set(current); if (next.has(role.id)) next.delete(role.id); else next.add(role.id); return next; })} className="h-4 w-4 accent-indigo-700" />
                    <span className="font-semibold text-slate-800">{role.name}</span>
                    {user.selectedRoleId === role.id && <span className="ml-auto text-[11px] font-bold text-indigo-700">Active</span>}
                  </label>
                ))}
              </div>
            )}
            {allRoles.length > 0 && (
              <button type="button" onClick={saveRoles} disabled={rolesBusy} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{rolesBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Save roles</button>
            )}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-400"><Clock3 size={14} /> Total time</p><p className="mt-2 text-2xl font-black text-slate-900 dark:text-slate-100">{formatTime(summary.totalTrainingSeconds)}</p></div>
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80"><CompletionDonut completed={summary.modulesCompleted} total={summary.modulesTotal} /></div>
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-400"><CalendarDays size={14} /> Joined</p><p className="mt-2 text-2xl font-black text-slate-900 dark:text-slate-100">{formatDate(user.createdAt)}</p></div>
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["PDF learning time",summary.pdfSeconds==null?"Not recorded":formatTime(summary.pdfSeconds)],["Video learning time",summary.videoSeconds==null?"Not recorded":formatTime(summary.videoSeconds)],["Modules in progress",summary.modulesInProgress??"—"],["Locked / pending modules",summary.modulesLocked==null?"—":summary.modulesLocked+" / "+summary.modulesPending],["Passed attempts",summary.attemptsPassed??"—"],["Failed attempts",summary.attemptsFailed??"—"],["Pending reviews",summary.pendingReviews??"—"],["Last recorded learning",formatDateTime(summary.lastLearningActivity)]].map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-800"><p className="text-xs text-slate-500 dark:text-slate-300">{label}</p><p className="mt-1 break-words font-bold">{value}</p></div>)}</div>
        <h3 className="mb-3 text-lg font-black text-slate-950 dark:text-slate-100">Assigned modules and recorded history</h3>
        <div className="mb-8 space-y-6">
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80">
            <p className="mb-4 text-xs font-bold uppercase tracking-wide text-slate-400">Progress chart</p>
            <TimePerModuleChart modules={modules} />
          </div>
          {modules.map((module) => (
            <div key={module.id} className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><h4 className="truncate font-extrabold text-slate-900 dark:text-slate-100">{module.title}</h4><p className="text-xs text-slate-500 dark:text-slate-400">{module.slug} · target {module.estimatedMinutes} min</p></div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"><Clock3 size={12} /> {formatTime(module.seconds)}</span>
                  {module.completed ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">Completed {formatDate(module.completedAt)}</span> : <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-600 dark:bg-slate-700 dark:text-slate-300">{module.status==="historical"?"Historical / no longer assigned":module.status==="locked"?"Locked":module.status==="pending"?"Not started":module.testRequired && !module.testPassed ? "Test pending" : "In progress"}</span>}
                  {module.testRequired && <span className={`rounded-full px-3 py-1.5 ${module.testPassed ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"}`}>{module.testPassed ? `Test ${module.testScore}%` : "Test not passed"}</span>}
                </div>
              </div>
              {/* Loading/completion bar for the module */}
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                <div className={`h-full rounded-full ${module.completed ? "bg-emerald-500" : "bg-gradient-to-r from-blue-700 to-cyan-500"}`} style={{ width: `${module.estimatedMinutes>0?Math.min(100, Math.round((module.seconds / (module.estimatedMinutes * 60)) * 100)):(module.completed?100:0)}%` }} />
              </div>
              {module.sections?.length>0&&<details className="mt-4"><summary className="cursor-pointer text-sm font-semibold">Section progress ({module.sections.length})</summary><div className="mt-2 space-y-2">{module.sections.map(section=><div key={section.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-700/50"><span className="min-w-0 break-words font-semibold">{section.title}</span><span>{formatTime(section.seconds)} / {section.requiredMinutes}m · {String(section.status).replaceAll("_"," ")}</span></div>)}</div></details>}
              {module.documents?.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">PDFs, videos and other resources</p>
                  <div className="space-y-2">
                    {module.documents.map((doc) => (
                      <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-700/50">
                        <span className="min-w-0 break-words font-semibold text-slate-700 dark:text-slate-200">{doc.title} <span className="text-xs text-slate-400">({doc.type}{doc.sectionTitle?" · "+doc.sectionTitle:""})</span></span>
                        <span className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                          <span className="text-blue-700 dark:text-blue-300">{formatTime(doc.seconds)}</span>
                          {doc.requiredMinutes > 0 && <span className="text-slate-400">/ {doc.requiredMinutes}m</span>}
                          <span className={doc.completed?"text-emerald-700 dark:text-emerald-300":"text-slate-500 dark:text-slate-300"}>{doc.status?doc.status.replaceAll("_"," "):doc.completed?"Completed":"Pending"}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <section className="mb-8" aria-labelledby="test-attempt-history">
          <h3 id="test-attempt-history" className="mb-3 text-lg font-black text-slate-950 dark:text-slate-100">Test attempts and results</h3>
          <p className="mb-3 text-xs text-slate-500">Results are saved at submission and remain available when a test is edited. Showing {attempts.length} of {selected.testAttemptsTotal ?? attempts.length} attempts.</p>
          {attempts.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-5 text-sm text-slate-500">No submitted training tests yet.</p>}
          <div className="space-y-3">
            {attempts.map((attempt) => (
              <article key={attempt.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100">{attempt.title}</h4>
                    <p className="mt-1 text-xs text-slate-500">{attempt.courseTitle || "Archived module"} · Attempt {attempt.attemptNumber} · {formatDateTime(attempt.submittedAt)}</p>
                  </div>
                  <div className="text-right">
                    <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${attempt.passed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{attempt.status==="pending_review"?"Pending review":attempt.passed?"Passed":"Not passed"}{attempt.status==="pending_review"?"":" · "+Number(attempt.score).toFixed(2).replace(/\.00$/, "")+"%"}</span>
                    <p className="mt-2 text-xs text-slate-500">{attempt.status==="pending_review"?"Awaiting final marks":attempt.pointsEarned+" / "+attempt.pointsTotal+" points"}</p>
                  </div>
                </div>
                {Array.isArray(attempt.questions) && attempt.questions.length > 0 && (
                  <details className="mt-4 border-t border-slate-100 pt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-blue-700">Review submitted answers</summary>
                    <ol className="mt-3 space-y-3">
                      {attempt.questions.filter((question) => question && typeof question === "object").map((question, index) => (
                        <li key={`${question.id ?? index}-${index}`} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-700/50">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">{index + 1}. {String(question.question ?? "Question")}</p>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">Submitted: {String(question.answer ?? "—")}</p>
                          <p className={`mt-1 text-xs font-semibold ${question.isCorrect ? "text-emerald-700" : "text-amber-700"}`}>{question.isCorrect ? "Correct" : "Incorrect"} · {question.earnedPoints ?? 0} / {question.points ?? 0} points</p>
                          {question.correctAnswer !== undefined && <p className="mt-1 text-xs text-slate-500">Expected: {String(question.correctAnswer)}</p>}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </article>
            ))}
          </div>
        </section>

        <h3 className="mb-3 text-lg font-black text-slate-950 dark:text-slate-100">Recorded learning activity</h3>
        <div className="mb-6"><ActivityTrendChart visits={visits} /></div>
        <div className="space-y-3">
          {visits.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center text-sm text-slate-500">No module visits recorded yet.</div>}
          {visits.map((visit) => (
            <div key={visit.moduleId} className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><h4 className="truncate font-extrabold text-slate-900">{visit.moduleTitle}</h4><p className="text-xs text-slate-500">{visit.moduleSlug}</p></div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700"><CalendarDays size={13} /> {visit.visitCount} activity samples</span>
              </div>
              <p className="mt-2 text-xs text-slate-500">First: {formatDateTime(visit.firstVisitAt)} · Last: {formatDateTime(visit.lastVisitAt)}</p>
              {visit.timestamps.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {visit.timestamps.slice(0, 12).map((ts, i) => <span key={i} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">{formatDateTime(ts)}</span>)}
                  {visit.timestamps.length > 12 && <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">+{visit.timestamps.length - 12} more</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div id="results" className="mb-6 scroll-mt-20"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Accounts</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Users</h2><p className="mt-2 text-sm text-slate-500">Detailed training overview for each user, including assigned modules, recorded learning time, attempts and activity.</p></div>
      {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      <div className="mb-4 flex flex-wrap gap-3"><input aria-label="Search users" className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-800" placeholder="Search name or email" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter account role" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 dark:bg-slate-800" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="all">All account roles</option><option value="admin">Administrators</option><option value="user">Learners</option></select><select aria-label="Filter learning progress" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 dark:bg-slate-800" value={progressFilter} onChange={e=>setProgressFilter(e.target.value)}><option value="all">All progress</option><option value="completed">Completed assigned modules</option><option value="incomplete">Incomplete</option><option value="no_activity">No recorded learning activity</option></select></div>
      {loading ? <div className="rounded-2xl bg-white/70 p-10 text-center text-sm text-slate-500">Loading users…</div> : filteredUsers.length ? <div className="overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5">
        <div className="hidden grid-cols-[1.2fr_1.5fr_0.7fr_1fr_1fr_1fr] gap-4 border-b border-slate-100 bg-slate-50/80 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 md:grid"><span>Name</span><span>Email</span><span>Role</span><span>Joined</span><span>Time</span><span>Modules</span></div>
        <div className="divide-y divide-slate-100">
          {filteredUsers.map((user) => (
            <button key={user.id} type="button" onClick={() => openDetail(user)} className="grid w-full gap-2 px-5 py-4 text-left md:grid-cols-[1.2fr_1.5fr_0.7fr_1fr_1fr_1fr] md:items-center md:gap-4 hover:bg-blue-50/40">
              <div className="flex items-center gap-2 font-bold text-slate-900"><UserRound size={16} className="text-blue-700" /> {user.name}</div>
              <div className="break-all text-sm text-slate-600">{user.email}</div>
              <div><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${user.role === "admin" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{user.role === "admin" && <ShieldCheck size={13} />}{user.role}</span></div>
              <div className="text-sm text-slate-500">{formatDate(user.createdAt)}</div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Clock3 size={14} className="text-cyan-700" /> {formatTime(user.totalTrainingSeconds)}</div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Layers3 size={14} className="text-cyan-700" /> {user.modulesCompleted} / {user.modulesTotal}</div>
            </button>
          ))}
        </div>
      </div> : <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center text-sm text-slate-500">No user records match the current filters.</div>}
      {detailLoading && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/40"><div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" /></div>}
    </div>
  );
}
