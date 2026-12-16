import React, { useState, useEffect } from 'react';
import * as db from '../lib/supabase';

// =============================================
// LOGIN - accounts are managed in Supabase (Authentication > Users)
// =============================================
function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await db.signIn(email.trim(), password);
    } catch (err) {
      setError('Incorrect email or password');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-700 to-purple-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-purple-100 rounded-2xl flex items-center justify-center mx-auto mb-4"><span className="text-3xl">🔐</span></div>
          <h1 className="text-2xl font-bold text-gray-800">Project Manager</h1>
          <p className="text-gray-500 mt-2">Sign in to continue</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} placeholder="Email" autoComplete="username" className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none text-lg" autoFocus required />
          <input type="password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} placeholder="Password" autoComplete="current-password" className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none text-lg" required />
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button type="submit" disabled={busy} className="w-full bg-purple-600 text-white py-3 rounded-xl font-semibold hover:bg-purple-700 transition disabled:opacity-50">{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}

const formatDueDate = (d) => {
  const today = new Date(); today.setHours(0,0,0,0);
  const due = new Date(d); due.setHours(0,0,0,0);
  const diff = Math.round((due - today) / 86400000);
  if (diff < 0) return Math.abs(diff) + 'd overdue';
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return diff + ' days';
};

// Australian date format, e.g. 16/12/2026. Takes "2026-12-16" or a full timestamp.
const formatAuDate = (d) => {
  if (!d) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Australia/Perth' });
};

// Perth has no daylight saving, so Perth time is always UTC+8
const PERTH_OFFSET_MS = 8 * 3600000;
// "2026-12-16" + "15:30" (Perth) -> ISO timestamp
const perthToIso = (date, time) => (date ? new Date(`${date}T${time || '17:00'}:00+08:00`).toISOString() : null);
// ISO timestamp -> { date: "2026-12-16", time: "15:30" } in Perth
const perthParts = (ts) => {
  if (!ts) return { date: '', time: '' };
  const d = new Date(new Date(ts).getTime() + PERTH_OFFSET_MS).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
};
// e.g. "16/12/2026 3:30 pm"
const formatPerthDateTime = (ts) => {
  if (!ts) return '';
  return new Date(ts).toLocaleString('en-AU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Perth' }).replace(',', '');
};
const formatEditorDue = (ts) => {
  const hours = (new Date(ts) - new Date()) / 3600000;
  if (hours < 0) return `Editor ${Math.ceil(-hours) < 48 ? Math.ceil(-hours) + 'h' : Math.floor(-hours / 24) + 'd'} overdue`;
  if (hours < 24) return `Editor due in ${Math.max(1, Math.round(hours))}h`;
  return `Editor due ${formatPerthDateTime(ts).slice(0, 5)}`;
};
const money = (n) => (n === null || n === undefined || n === '' ? '-' : `$${Number(n).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
// Where a client's files go: their delivery email (or main email if none), plus any extra emails
const deliveryEmails = (client) => {
  if (!client) return [];
  if (client.delivery_emails?.length) return client.delivery_emails;
  return [client.email, ...(client.additional_emails || [])].filter(Boolean);
};
const bookingEmails = (client) => (client?.booking_emails?.length ? client.booking_emails : [client?.email].filter(Boolean));

// Date box that always shows and accepts DD/MM/YYYY (browsers otherwise use the
// computer's region, which can be American). Saves as YYYY-MM-DD.
function AuDateInput({ value, onChange, className = '' }) {
  const [text, setText] = useState(formatAuDate(value));
  const pickerRef = React.useRef(null);
  const [typing, setTyping] = useState(false);
  // Show the saved date, except while someone is typing in the box
  useEffect(() => { if (!typing) setText(formatAuDate(value)); }, [value, typing]);
  const commit = (t) => {
    const m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t.trim());
    if (!m) { if (!t.trim()) onChange(''); return; }
    const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const d = new Date(iso + 'T00:00:00Z');
    // Reject impossible dates such as 31/02/2027
    if (!isNaN(d) && d.getUTCDate() === Number(m[1]) && d.getUTCMonth() + 1 === Number(m[2])) onChange(iso);
  };
  return (
    <div className="relative">
      <input value={text} placeholder="DD/MM/YYYY" inputMode="numeric" onFocus={() => setTyping(true)} onChange={e => { setText(e.target.value); commit(e.target.value); }} onBlur={() => setTyping(false)} className={`w-full border rounded-lg px-3 py-2 pr-10 ${className}`} />
      <button type="button" title="Pick a date" onClick={() => { const el = pickerRef.current; if (el?.showPicker) el.showPicker(); else el?.focus(); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-lg">📅</button>
      <input ref={pickerRef} type="date" tabIndex={-1} value={value || ''} onChange={e => onChange(e.target.value)} className="absolute right-2 bottom-0 w-px h-px opacity-0 pointer-events-none" />
    </div>
  );
}

const isOverdue = (d, s) => s !== 'completed' && new Date(d) < new Date();

// A project's status from its tasks and revisions. "Mark completed" by hand wins.
const computeStatus = (project, tasks = project.tasks) => {
  if (project.manually_completed) return 'completed';
  const allComplete = (tasks?.length || 0) > 0 && tasks.every(t => t.completed);
  if (allComplete) return 'completed';
  return (project.revisions?.length || 0) > 0 ? 'revision' : 'progress';
};

// Database fields to save when the status changes (keeps the completion time right)
const statusFields = (project, newStatus) => {
  const fields = { status: newStatus };
  if (newStatus === 'completed' && project.status !== 'completed') fields.completed_at = new Date().toISOString();
  if (newStatus !== 'completed') fields.completed_at = null;
  return fields;
};

const taskLabel = (t) => t.text.replace('Submit ', '').replace(' to client', '');
const notify = (type, data) => db.authFetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, data }) }).catch(console.error);

const getServiceTypesFromTasks = (tasks) => {
  const types = new Set();
  tasks?.forEach(t => {
    const match = t.text.match(/Submit (.+?) (to editor|to client|Revision)/i);
    if (match) types.add(match[1].replace(' Revision', ''));
  });
  return [...types];
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  // The signed-in person's team record (role, on/off). undefined = still checking
  const [member, setMember] = useState(undefined);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [clients, setClients] = useState([]);
  const [services, setServices] = useState([]);
  const [projects, setProjects] = useState([]);
  const [packages, setPackages] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Stale flag from the old password screen; it no longer grants anything
    localStorage.removeItem('pm_authenticated');
    db.supabase.auth.getSession().then(({ data }) => {
      setIsAuthenticated(!!data.session);
      setAuthChecked(true);
    });
    const { data: listener } = db.supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) { setMember(undefined); return; }
    db.getMyMembership()
      .then(m => setMember(m || null))
      .catch(err => { console.error(err); setMember(null); });
  }, [isAuthenticated]);

  const isAdmin = member?.active && member.role === 'admin';
  useEffect(() => { if (isAdmin) loadAllData(); }, [isAdmin]);

  const loadAllData = async () => {
    try {
      // Full-page "Loading" only the first time, so a refresh doesn't jump back to Projects
      if (!projects.length && !clients.length) setLoading(true);
      const [c, s, p, pk, w] = await Promise.all([db.getClients(), db.getServices(), db.getProjects(), db.getPackages(), db.getTeamWorkers()]);
      setClients(c || []); setServices(s || []); setPackages(pk || []); setWorkers(w || []);
      
      // Compute status for each project based on tasks and revisions
      const projectsWithStatus = (p || []).map(project => ({ ...project, status: computeStatus(project) }));
      setProjects(projectsWithStatus);
    } catch (error) { console.error('Error:', error); alert('Error loading data'); }
    finally { setLoading(false); }
  };

  const handleLogout = async () => { await db.signOut(); setIsAuthenticated(false); };

  if (!authChecked) return <div className="h-screen flex items-center justify-center bg-gray-100"><div className="animate-spin text-4xl">⏳</div></div>;
  if (!isAuthenticated) return <LoginScreen />;
  if (member === undefined) return <div className="h-screen flex items-center justify-center bg-gray-100"><div className="animate-spin text-4xl">⏳</div></div>;
  if (!member || !member.active) return <AccessMessage icon="🚫" title="No access" text="This account isn't switched on for the team. Ask an admin if you think this is a mistake." onLogout={handleLogout} />;
  if (member.must_change_password) return <ChangePasswordScreen onDone={() => setMember({ ...member, must_change_password: false })} onLogout={handleLogout} />;
  if (member.role !== 'admin') return <AccessMessage icon="🛠️" title={`Hi${member.full_name ? ' ' + member.full_name : ''}`} text={`You're signed in as a ${db.roleLabel(member.role).toLowerCase()}. Your dashboard is coming soon.`} onLogout={handleLogout} />;
  if (loading) return <div className="h-screen flex items-center justify-center bg-gray-100"><div className="text-center"><div className="animate-spin text-4xl mb-4">⏳</div><p className="text-gray-500">Loading...</p></div></div>;

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <div className="bg-gray-900 text-white px-4 py-2 flex items-center justify-between text-sm">
        <span className="font-medium">DXTR Project Manager</span>
        <div className="flex items-center gap-3"><span className="text-gray-400 text-xs hidden sm:inline">{member.full_name || member.email}</span><button onClick={handleLogout} className="text-gray-400 hover:text-white text-xs">🚪 Log out</button></div>
      </div>
      <div className="flex-1 overflow-hidden">
        <AdminPortal currentUserId={member.user_id} packages={packages} setPackages={setPackages} workers={workers} clients={clients} setClients={setClients} services={services} setServices={setServices} projects={projects} setProjects={setProjects} sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} refreshData={loadAllData} />
      </div>
    </div>
  );
}

function ChangePasswordScreen({ onDone, onLogout, onCancel }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (pw.length < 8) return setError('Use at least 8 characters');
    if (pw !== pw2) return setError("The two passwords don't match");
    setBusy(true);
    try { await db.changeMyPassword(pw); onDone(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-700 to-purple-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <p className="text-5xl mb-4">🔑</p>
          <h1 className="text-2xl font-bold text-gray-800">Choose your password</h1>
          <p className="text-gray-500 mt-2">{onCancel ? 'Pick a new password for your account.' : "You signed in with a temporary password. Pick your own to carry on."}</p>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input type="password" value={pw} onChange={e => { setPw(e.target.value); setError(''); }} placeholder="New password" autoComplete="new-password" className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none text-lg" autoFocus required />
          <input type="password" value={pw2} onChange={e => { setPw2(e.target.value); setError(''); }} placeholder="Type it again" autoComplete="new-password" className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none text-lg" required />
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button type="submit" disabled={busy} className="w-full bg-purple-600 text-white py-3 rounded-xl font-semibold hover:bg-purple-700 transition disabled:opacity-50">{busy ? 'Saving...' : 'Save password'}</button>
          {onCancel
            ? <button type="button" onClick={onCancel} className="w-full text-gray-500 text-sm py-2">Cancel</button>
            : <button type="button" onClick={onLogout} className="w-full text-gray-500 text-sm py-2">Sign out</button>}
        </form>
      </div>
    </div>
  );
}

function AccessMessage({ icon, title, text, onLogout }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-700 to-purple-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md text-center">
        <p className="text-5xl mb-4">{icon}</p>
        <h1 className="text-2xl font-bold text-gray-800">{title}</h1>
        <p className="text-gray-500 mt-2">{text}</p>
        <button onClick={onLogout} className="mt-6 w-full bg-purple-600 text-white py-3 rounded-xl font-semibold hover:bg-purple-700 transition">Sign out</button>
      </div>
    </div>
  );
}

function AdminPortal({ currentUserId, packages, setPackages, workers, clients, setClients, services, setServices, projects, setProjects, sidebarOpen, setSidebarOpen, refreshData }) {
  const [tab, setTab] = useState('projects');
  const [clientFilter, setClientFilter] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [view, setView] = useState('open');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const [uploadProgress, setUploadProgress] = useState({});
  const [creatingProject, setCreatingProject] = useState(false);

  const getClient = id => clients.find(c => c.id === id);
  const workerName = (userId) => { const w = workers.find(x => x.user_id === userId); return w?.full_name || w?.email || 'Someone (switched off?)'; };
  const matchesClient = p => {
    if (clientFilter === 'all') return true;
    if (clientFilter === 'orphaned') return !p.client_id || !clients.find(c => c.id === p.client_id);
    return p.client_id === clientFilter;
  };
  const q = search.trim().toLowerCase();
  const matchesSearch = p => !q || (p.name || '').toLowerCase().includes(q) || (getClient(p.client_id)?.name || '').toLowerCase().includes(q);
  const base = projects.filter(p => matchesClient(p) && matchesSearch(p));
  const viewCounts = Object.fromEntries(PROJECT_VIEWS.map(v => [v.id, base.filter(v.test).length]));
  const openProject = openId ? projects.find(p => p.id === openId) : null;
  const filtered = base.filter(PROJECT_VIEWS.find(v => v.id === view).test).sort((a, b) => {
    if (a.status === 'completed' && b.status !== 'completed') return 1;
    if (b.status === 'completed' && a.status !== 'completed') return -1;
    if (a.status === 'completed') {
      // Completed: most recently completed at the top
      const at = new Date(a.completed_at || a.due_date || 0), bt = new Date(b.completed_at || b.due_date || 0);
      return bt - at;
    }
    return new Date(a.due_date) - new Date(b.due_date);
  });

  const toggleTask = async (projectId, taskId, currentValue) => {
    const currentProject = projects.find(p => p.id === projectId);
    if (!currentProject) return;
    
    const projectName = currentProject.name || 'Unknown';
    const clientName = clients.find(c => c.id === currentProject.client_id)?.name || 'Unknown';
    
    // Calculate new task states
    const updatedTasks = currentProject.tasks.map(t => 
      t.id === taskId ? { ...t, completed: !currentValue } : t
    );
    
    const oldStatus = currentProject.status;
    const newStatus = computeStatus(currentProject, updatedTasks);
    const fields = statusFields(currentProject, newStatus);
    
    // Update local state immediately
    setProjects(prev => prev.map(p => 
      p.id !== projectId ? p : { ...p, ...fields, tasks: updatedTasks }
    ));
    
    try { 
      await db.updateTask(taskId, { completed: !currentValue });
      if (oldStatus !== newStatus) await db.updateProject(projectId, fields);
      
      // Send notification if status changed
      if (oldStatus !== newStatus) {
        if (newStatus === 'completed') notify('project_complete', { projectName, clientName });
        else if (newStatus === 'revision') notify('project_revision', { projectName, clientName });
      }
    } catch (e) { console.error(e); await refreshData(); }
  };

  const handleFileUpload = async (projectId, taskId, files) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;
    
    const uploadKey = `${projectId}-${taskId}`;
    
    // For multiple files, we'll combine them (store as JSON array)
    const totalSize = fileArray.reduce((sum, f) => sum + f.size, 0);
    const fileNames = fileArray.map(f => f.name);
    
    setProjects(prev => prev.map(p => p.id !== projectId ? p : { 
      ...p, 
      tasks: p.tasks.map(t => t.id === taskId ? { ...t, file_name: fileNames.join(', '), file_url: 'uploading' } : t) 
    }));
    setUploadProgress(prev => ({ 
      ...prev, 
      [uploadKey]: { progress: 0, fileName: fileNames.join(', '), fileSize: totalSize, speed: 0, eta: 0, currentFile: 1, totalFiles: fileArray.length } 
    }));
    
    try {
      const uploadedFiles = [];
      
      for (let i = 0; i < fileArray.length; i++) {
        const file = fileArray[i];
        
        setUploadProgress(prev => ({ 
          ...prev, 
          [uploadKey]: { ...prev[uploadKey], currentFile: i + 1, fileName: file.name } 
        }));
        
        const { fileName, fileUrl } = await db.uploadFile(projectId, file, (progress, speed, eta) => {
          // Calculate overall progress across all files
          const fileProgress = (i * 100 + progress) / fileArray.length;
          setUploadProgress(prev => ({ 
            ...prev, 
            [uploadKey]: { ...prev[uploadKey], progress: Math.round(fileProgress), speed, eta } 
          }));
        });
        
        uploadedFiles.push({ name: fileName, url: fileUrl });
      }
      
      // Store multiple files as JSON if more than one, otherwise just the single file
      const finalFileName = uploadedFiles.length === 1 
        ? uploadedFiles[0].name 
        : JSON.stringify(uploadedFiles.map(f => f.name));
      const finalFileUrl = uploadedFiles.length === 1 
        ? uploadedFiles[0].url 
        : JSON.stringify(uploadedFiles.map(f => f.url));
      
      await db.updateTask(taskId, { file_name: finalFileName, file_url: finalFileUrl });
      setProjects(prev => prev.map(p => p.id !== projectId ? p : { 
        ...p, 
        tasks: p.tasks.map(t => t.id === taskId ? { ...t, file_name: finalFileName, file_url: finalFileUrl } : t) 
      }));
      
      // Clear progress after a moment
      setTimeout(() => setUploadProgress(prev => { const { [uploadKey]: _, ...rest } = prev; return rest; }), 1000);
    } catch (e) { 
      console.error(e); 
      alert('Error uploading: ' + (e.message || 'File may be too large')); 
      setProjects(prev => prev.map(p => p.id !== projectId ? p : { 
        ...p, 
        tasks: p.tasks.map(t => t.id === taskId ? { ...t, file_name: null, file_url: null } : t) 
      }));
      setUploadProgress(prev => { const { [uploadKey]: _, ...rest } = prev; return rest; });
    }
  };
  
  // Bulk upload - upload multiple files to multiple tasks at once
  const handleBulkUpload = async (projectId, taskIds, files) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0 || taskIds.length === 0) return;
    
    // Match files to tasks in order
    const uploads = taskIds.slice(0, fileArray.length).map((taskId, i) => ({
      taskId,
      file: fileArray[i]
    }));
    
    // Upload all files
    for (const { taskId, file } of uploads) {
      await handleFileUpload(projectId, taskId, [file]);
    }
  };

  const removeFile = async (projectId, taskId, fileUrl) => {
    setProjects(prev => prev.map(p => p.id !== projectId ? p : { ...p, tasks: p.tasks.map(t => t.id === taskId ? { ...t, file_name: null, file_url: null } : t) }));
    try { await db.deleteFile(fileUrl); await db.updateTask(taskId, { file_name: null, file_url: null }); } catch (e) { console.error(e); await refreshData(); }
  };

  const sendToClient = async (project, taskIds, client, message = '') => {
    const fileNames = project.tasks.filter(t => taskIds.includes(t.id)).map(t => t.text.replace('Submit ', '').replace(' to client', ''));
    
    // Delivery emails of the primary client and the second client, if any
    const allEmails = deliveryEmails(client);
    
    try {
      setSaving(true);
      
      // Validate all emails
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const invalidEmails = allEmails.filter(e => !emailRegex.test(e));
      if (invalidEmails.length > 0) {
        throw new Error(`Invalid email format: ${invalidEmails.join(', ')}`);
      }
      
      // Get ALL client task IDs (sent + being sent now + pending) for the magic link
      const allClientTaskIds = project.tasks.filter(t => t.is_client_task).map(t => t.id);
      // Separate pending tasks (no file) from tasks with files
      const pendingTaskIds = project.tasks.filter(t => t.is_client_task && !t.file_url).map(t => t.id);
      const tasksWithFiles = allClientTaskIds.filter(id => !pendingTaskIds.includes(id));
      
      const magicLink = await db.createMagicLink(project.id, client.id, tasksWithFiles, pendingTaskIds);
      const files = project.tasks.filter(t => taskIds.includes(t.id)).map(t => ({ type: t.text.replace('Submit ', '').replace(' to client', ''), name: t.file_name }));
      // Get pending files (client tasks without uploads that aren't being sent now)
      const pendingFiles = project.tasks.filter(t => t.is_client_task && !t.file_url && !taskIds.includes(t.id)).map(t => ({ type: t.text.replace('Submit ', '').replace(' to client', '') }));
      // Get previously sent files
      const previouslySentFiles = project.tasks.filter(t => t.is_client_task && t.sent && !taskIds.includes(t.id)).map(t => ({ type: t.text.replace('Submit ', '').replace(' to client', ''), name: t.file_name }));
      
      const res = await db.authFetch('/api/send-email', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ to: allEmails, projectId: project.id, clientId: client.id, projectName: project.name, clientName: client.name, magicLinkToken: magicLink.token, expiresAt: magicLink.expires_at, files, pendingFiles, previouslySentFiles, message, isRevision: project.tasks.some(t => taskIds.includes(t.id) && t.revision_id) }) 
      });
      
      const resData = await res.json();
      
      if (!res.ok) {
        const errorMsg = resData.error || 'Email failed to send';
        const errorType = resData.errorType || 'unknown';
        throw new Error(`${errorMsg} (${errorType})`);
      }
      
      // Update tasks to sent/completed
      const updatedTasks = project.tasks.map(t => taskIds.includes(t.id) ? { ...t, sent: true, completed: true } : t);
      const newStatus = computeStatus(project, updatedTasks);
      const fields = statusFields(project, newStatus);
      
      // Update local state with new status
      setProjects(prev => prev.map(p => p.id !== project.id ? p : { ...p, ...fields, tasks: updatedTasks }));
      
      // Save to database
      await Promise.all(taskIds.map(id => db.updateTask(id, { sent: true, completed: true, sent_at: new Date().toISOString() })));
      if (newStatus !== project.status) await db.updateProject(project.id, fields);
      
      // NOTE: The delivery receipt comes from the Resend webhook (email.delivered).
      // Revisions also get an email to us straight away when they go out.
      const revisionFiles = project.tasks.filter(t => taskIds.includes(t.id) && t.revision_id).map(taskLabel);
      if (revisionFiles.length) {
        notify('revision_sent', { projectId: project.id, clientId: client.id, projectName: project.name, clientName: client.name, clientEmail: allEmails.join(', '), files: revisionFiles, message });
      }
      
      // Send completed notification if all tasks are done
      if (newStatus === 'completed' && project.status !== 'completed') {
        notify('project_complete', { projectName: project.name, clientName: client.name });
      }
      
      return true;
    } catch (e) { 
      console.error('Send to client error:', e); 
      alert('❌ Failed to send: ' + e.message);
      // Send failure notification immediately - we know it failed
      db.authFetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'files_sent', data: { success: false, projectName: project.name, clientName: client.name, clientEmail: allEmails.join(', '), files: fileNames, error: e.message } }) }).catch(console.error);
      return false; 
    }
    finally { setSaving(false); }
  };
  
  // Resend all sent files to client (for expired links)
  const resendToClient = async (project, client, message = '') => {
    const sentTasks = project.tasks.filter(t => t.is_client_task && t.sent && t.file_url);
    const fileNames = sentTasks.map(t => t.text.replace('Submit ', '').replace(' to client', ''));
    
    const allEmails = deliveryEmails(client);
    
    try {
      setSaving(true);
      if (sentTasks.length === 0) {
        alert('No files have been sent to this client yet');
        return false;
      }
      
      // Validate all emails
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const invalidEmails = allEmails.filter(e => !emailRegex.test(e));
      if (invalidEmails.length > 0) {
        throw new Error(`Invalid email format: ${invalidEmails.join(', ')}`);
      }
      
      const sentTaskIds = sentTasks.map(t => t.id);
      const pendingTaskIds = project.tasks.filter(t => t.is_client_task && !t.file_url).map(t => t.id);
      
      const magicLink = await db.createMagicLink(project.id, client.id, sentTaskIds, pendingTaskIds);
      const files = sentTasks.map(t => ({ type: t.text.replace('Submit ', '').replace(' to client', ''), name: t.file_name }));
      const pendingFiles = project.tasks.filter(t => t.is_client_task && !t.file_url).map(t => ({ type: t.text.replace('Submit ', '').replace(' to client', '') }));
      
      const res = await db.authFetch('/api/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: allEmails, projectId: project.id, clientId: client.id, projectName: project.name, clientName: client.name, magicLinkToken: magicLink.token, expiresAt: magicLink.expires_at, files, pendingFiles, previouslySentFiles: [], isResend: true, message }) });
      
      const resData = await res.json();
      
      if (!res.ok) {
        const errorMsg = resData.error || 'Email failed to send';
        const errorType = resData.errorType || 'unknown';
        throw new Error(`${errorMsg} (${errorType})`);
      }
      
      // Tell us straight away that a resend went out (delivery receipt still comes via the webhook)
      notify('resend_sent', { projectId: project.id, clientId: client.id, projectName: project.name, clientName: client.name, clientEmail: allEmails.join(', '), files: fileNames, message });
      return true;
    } catch (e) { 
      console.error('Resend error:', e); 
      alert('❌ Failed to resend: ' + e.message);
      db.authFetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'files_sent', data: { success: false, projectName: project.name + ' (RESEND)', clientName: client.name, clientEmail: allEmails.join(', '), files: fileNames, error: e.message } }) }).catch(console.error);
      return false; 
    }
    finally { setSaving(false); }
  };

  // Optimistic revision add - no page refresh
  const addRevision = async (projectId, data) => {
    const tempId = 'temp-' + Date.now();
    const tempRevision = { id: tempId, type: data.type, note: data.note || 'Revision requested' };
    const tempTasks = [
      { id: tempId + '-1', text: `Submit ${data.type} Revision to editor`, is_editor_task: true, is_client_task: false, completed: false },
      { id: tempId + '-2', text: `Submit ${data.type} Revision to client`, is_editor_task: false, is_client_task: true, completed: false }
    ];
    
    // Optimistic update
    setProjects(prev => prev.map(p => p.id !== projectId ? p : {
      ...p,
      status: 'revision',
      revisions: [...(p.revisions || []), tempRevision],
      tasks: [...(p.tasks || []), ...tempTasks]
    }));
    
    try {
      const result = await db.createRevision({ project_id: projectId, type: data.type, note: data.note || 'Revision requested' }, [
        { project_id: projectId, text: `Submit ${data.type} Revision to editor`, is_editor_task: true },
        { project_id: projectId, text: `Submit ${data.type} Revision to client`, is_client_task: true }
      ]);
      
      // Update with real IDs from database without full refresh
      if (result && result.revision && result.tasks) {
        setProjects(prev => prev.map(p => {
          if (p.id !== projectId) return p;
          return {
            ...p,
            revisions: p.revisions.map(r => r.id === tempId ? { ...r, id: result.revision.id } : r),
            tasks: p.tasks.map(t => {
              if (t.id === tempId + '-1') return { ...t, ...result.tasks[0] };
              if (t.id === tempId + '-2') return { ...t, ...result.tasks[1] };
              return t;
            })
          };
        }));
      }
    } catch (e) { 
      console.error(e); 
      alert('Error adding revision'); 
      // Revert on error
      setProjects(prev => prev.map(p => p.id !== projectId ? p : {
        ...p,
        revisions: p.revisions.filter(r => r.id !== tempId),
        tasks: p.tasks.filter(t => !t.id.startsWith(tempId))
      }));
    }
  };

  // Optimistic revision update
  const updateRevision = async (revisionId, data) => {
    setProjects(prev => prev.map(p => ({
      ...p,
      revisions: p.revisions?.map(r => r.id === revisionId ? { ...r, ...data } : r)
    })));
    try { await db.updateRevision(revisionId, data); } catch (e) { console.error(e); await refreshData(); }
  };

  // Optimistic revision delete - also removes associated tasks
  const deleteRevision = async (revisionId) => {
    setProjects(prev => prev.map(p => ({
      ...p,
      revisions: p.revisions?.filter(r => r.id !== revisionId),
      tasks: p.tasks?.filter(t => t.revision_id !== revisionId)
    })));
    try { await db.deleteRevision(revisionId); } catch (e) { console.error(e); await refreshData(); }
  };

  // Save a client's permanent details (from the project card)
  const saveClient = async (clientId, updates) => {
    setClients(prev => prev.map(c => c.id === clientId ? { ...c, ...updates } : c));
    try { await db.updateClient(clientId, updates); } catch (e) { console.error(e); alert('Could not save the client: ' + e.message); await refreshData(); }
  };

  // Optimistic project update
  const updateProject = async (projectId, updates) => {
    // Keep the attached client in step when the client is changed
    const extra = 'client_id' in updates ? { client: clients.find(c => c.id === updates.client_id) || null } : {};
    setProjects(prev => prev.map(p => p.id === projectId ? { ...p, ...updates, ...extra } : p));
    try { await db.updateProject(projectId, updates); } catch (e) { console.error(e); await refreshData(); }
  };

  // Save the people on a project
  const saveAssignments = async (projectId, list) => {
    setProjects(prev => prev.map(p => p.id === projectId ? { ...p, assignments: list } : p));
    try {
      const saved = await db.setProjectAssignments(projectId, list);
      setProjects(prev => prev.map(p => p.id === projectId ? { ...p, assignments: saved } : p));
    } catch (e) { console.error(e); alert('Could not save the people: ' + e.message); await refreshData(); }
  };

  // Mark tasks done (or not) and keep the project status right
  const setTasksDone = async (project, ids, value) => {
    if (!ids.length) return;
    const newTasks = project.tasks.map(t => ids.includes(t.id) ? { ...t, completed: value } : t);
    try {
      await Promise.all(ids.map(id => db.updateTask(id, { completed: value })));
      await applyTaskChange(project, newTasks);
    } catch (e) { console.error(e); await refreshData(); }
  };

  // Raw files and brief reference files for one editor (photos, video, floor_plan)
  const [groupProgress, setGroupProgress] = useState({});
  const addGroupFiles = async (projectId, group, purpose, files) => {
    const list = Array.from(files);
    const key = `${projectId}-${group}-${purpose}`;
    let added = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      setGroupProgress(prev => ({ ...prev, [key]: { current: i + 1, total: list.length, percent: 0 } }));
      try {
        const { fileName, fileUrl } = await db.uploadFile(`${projectId}/${purpose}/${group}`, f, (percent) => setGroupProgress(prev => ({ ...prev, [key]: { current: i + 1, total: list.length, percent } })));
        const row = await db.addProjectFile({ project_id: projectId, work_group: group, purpose, name: fileName, url: fileUrl, size: f.size });
        setProjects(prev => prev.map(p => p.id === projectId ? { ...p, files: [...(p.files || []), row] } : p));
        added++;
      } catch (e) { alert(`Could not upload ${f.name}: ${e.message}`); }
    }
    setGroupProgress(prev => { const { [key]: _, ...rest } = prev; return rest; });
    // Raw files are in: tick "handed to the editor" for this group's first-round tasks
    if (purpose === 'raw' && added) {
      setProjects(prev => {
        const project = prev.find(p => p.id === projectId);
        const ids = (project?.tasks || []).filter(t => t.is_editor_task && !t.revision_id && !t.completed && groupOf(t.text) === group).map(t => t.id);
        if (ids.length) setTimeout(() => setTasksDone(project, ids, true), 0);
        return prev;
      });
    }
  };
  const removeGroupFile = async (projectId, file) => {
    setProjects(prev => prev.map(p => p.id === projectId ? { ...p, files: (p.files || []).filter(f => f.id !== file.id) } : p));
    try { await db.deleteProjectFile(file.id); db.deleteFile(file.url).catch(console.error); } catch (e) { alert('Could not remove the file: ' + e.message); await refreshData(); }
  };
  const saveBrief = async (project, group, values) => {
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, (v || '').trim()]).filter(([, v]) => v));
    await updateProject(project.id, { briefs: { ...(project.briefs || {}), [group]: clean } });
  };

  // Optimistic project delete
  const deleteProject = async (projectId) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    setOpenId(null);
    try { await db.deleteProject(projectId); } catch (e) { console.error(e); await refreshData(); }
  };

  // Save a project's new task list and status after tasks were added or removed
  const applyTaskChange = async (project, newTasks, extra = {}) => {
    const newStatus = computeStatus(project, newTasks);
    const fields = newStatus !== project.status ? { ...extra, ...statusFields(project, newStatus) } : extra;
    setProjects(prev => prev.map(p => p.id !== project.id ? p : { ...p, ...fields, tasks: newTasks }));
    if (Object.keys(fields).length) await db.updateProject(project.id, fields);
  };

  // Add tasks after the project was made (from a service, or a custom task)
  const addTasks = async (projectId, tasks, newServices) => {
    const project = projects.find(p => p.id === projectId);
    if (!project || !tasks.length) return;
    try {
      const created = await db.createTasks(projectId, tasks);
      const extra = {};
      if (newServices?.length) {
        extra.services = [...new Set([...(project.services || []), ...newServices])];
        extra.service_types = [...new Set([...(project.service_types || []), ...tasks.map(t => t.text.match(/Submit (.+?) to (editor|client)/i)?.[1]).filter(Boolean)])];
      }
      await applyTaskChange(project, [...(project.tasks || []), ...created], extra);
    } catch (e) { console.error(e); alert('Could not add the task: ' + e.message); await refreshData(); }
  };

  const deleteTask = async (projectId, task) => {
    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    try {
      await db.deleteTask(task.id);
      if (task.file_url && task.file_url !== 'uploading') {
        // Remove the uploaded file(s) too; a leftover file is harmless if this fails
        const urls = task.file_url.startsWith('[') ? JSON.parse(task.file_url) : [task.file_url];
        for (const u of urls) db.deleteFile(u).catch(console.error);
      }
      await applyTaskChange(project, project.tasks.filter(t => t.id !== task.id));
    } catch (e) { console.error(e); alert('Could not delete the task: ' + e.message); await refreshData(); }
  };

  // Manual override: mark a project completed whatever its tasks say, or undo it
  const setManuallyCompleted = async (project, value) => {
    const updated = { ...project, manually_completed: value };
    const newStatus = computeStatus(updated);
    const fields = { manually_completed: value, ...statusFields(project, newStatus) };
    setProjects(prev => prev.map(p => p.id !== project.id ? p : { ...p, ...fields }));
    try {
      await db.updateProject(project.id, fields);
      if (newStatus === 'completed' && project.status !== 'completed') {
        notify('project_complete', { projectName: project.name, clientName: (getClient(project.client_id) || project.client)?.name || 'Unknown' });
      }
    } catch (e) { console.error(e); alert('Could not save: ' + e.message); await refreshData(); }
  };

  // Optimistic project create with double-tap prevention
  const createProject = async (projectData, tasks, assignments = []) => {
    if (creatingProject) return; // Prevent double-tap
    setCreatingProject(true);
    
    const tempId = 'temp-' + Date.now();
    const tempProject = {
      id: tempId,
      ...projectData,
      status: 'progress',
      tasks: tasks.map((t, i) => ({ id: tempId + '-' + i, ...t, completed: false })),
      revisions: [],
      client: clients.find(c => c.id === projectData.client_id)
    };
    setProjects(prev => [tempProject, ...prev]);
    try {
      const created = await db.createProject(projectData, tasks);
      if (assignments.length) await db.setProjectAssignments(created.id, assignments);
      await refreshData();
    } catch (e) { console.error(e); alert('Error'); await refreshData(); }
    finally { setCreatingProject(false); }
  };

  return (
    <div className="h-full flex relative">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 w-56 bg-gradient-to-b from-purple-700 to-purple-900 text-white flex flex-col transform transition-transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="p-4 border-b border-purple-600 flex justify-between items-center">
          <div className="flex items-center gap-3"><div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center text-purple-700 font-bold">PM</div><span className="font-semibold">Admin</span></div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-2xl">&times;</button>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {[{ id: 'projects', icon: '📁' }, { id: 'chat', icon: '💬' }, { id: 'database', icon: '🗄️' }, { id: 'emails', icon: '✉️' }, { id: 'team', icon: '👥' }].map(i => (
            <button key={i.id} onClick={() => { setTab(i.id); setSidebarOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg capitalize ${tab === i.id ? 'bg-white text-purple-700' : 'text-purple-200 hover:bg-purple-600'}`}>{i.icon} {i.id}</button>
          ))}
        </nav>
        <div className="p-2 border-t border-purple-600"><button onClick={refreshData} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-purple-200 hover:bg-purple-600 text-sm">🔄 Refresh</button></div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        {tab === 'projects' && !openProject && (
          <>
            <header className="bg-white border-b px-3 sm:px-6 py-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2"><button onClick={() => setSidebarOpen(true)} className="lg:hidden text-xl">☰</button><h1 className="text-lg font-bold">Projects</h1></div>
                <button onClick={() => setModal({ type: 'addProject' })} className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium">+ New project</button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex bg-gray-100 rounded-lg p-0.5 text-sm overflow-x-auto">
                  {PROJECT_VIEWS.map(v => <button key={v.id} onClick={() => setView(v.id)} className={`px-3 py-1.5 rounded-md whitespace-nowrap ${view === v.id ? 'bg-white shadow-sm font-medium text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}>{v.label} <span className="text-xs text-gray-400">{viewCounts[v.id]}</span></button>)}
                </div>
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search property or client" className="flex-1 min-w-[160px] border rounded-lg px-3 py-1.5 text-sm" />
                <select value={clientFilter} onChange={e => setClientFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm max-w-[180px]"><option value="all">All clients</option><option value="orphaned">⚠️ No client</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </div>
            </header>
            <div className="flex-1 overflow-auto p-2 sm:p-4 space-y-2">
              {filtered.map(project => <ProjectRow key={project.id} project={project} client={getClient(project.client_id) || project.client} workerName={workerName} onOpen={() => setOpenId(project.id)} />)}
              {filtered.length === 0 && <div className="text-center py-12 text-gray-400"><p className="text-4xl mb-2">📁</p><p>{projects.length ? 'No projects match' : 'No projects yet'}</p>{!projects.length && <button onClick={() => setModal({ type: 'addProject' })} className="text-purple-600 mt-2">Create your first project</button>}</div>}
            </div>
          </>
        )}
        {tab === 'projects' && openProject && (
          <ProjectView
            project={openProject}
            client={getClient(openProject.client_id) || openProject.client}
            workerName={workerName}
            uploadProgress={uploadProgress}
            onBack={() => setOpenId(null)}
            onMenu={() => setSidebarOpen(true)}
            onModal={setModal}
            onToggleTask={(t) => toggleTask(openProject.id, t.id, t.completed)}
            onUpload={(t, files) => handleFileUpload(openProject.id, t.id, files)}
            onRemoveFile={(t) => removeFile(openProject.id, t.id, t.file_url)}
            onManualComplete={(v) => setManuallyCompleted(openProject, v)}
            groupProgress={groupProgress}
            onGroupUpload={(g, purpose, files) => addGroupFiles(openProject.id, g, purpose, files)}
            onGroupRemove={(f) => removeGroupFile(openProject.id, f)}
            onSaveBrief={(g, values) => saveBrief(openProject, g, values)}
          />
        )}
        {tab === 'chat' && <div className="flex-1 flex items-center justify-center text-gray-400"><div className="text-center"><p className="text-4xl mb-2">💬</p><p>Chat coming soon</p></div></div>}
        {tab === 'team' && <Team currentUserId={currentUserId} setSidebarOpen={setSidebarOpen} />}
        {tab === 'emails' && <Emails projects={projects} clients={clients} workers={workers} setSidebarOpen={setSidebarOpen} />}
        {tab === 'database' && <Database packages={packages} setPackages={setPackages} clients={clients} setClients={setClients} services={services} setServices={setServices} setSidebarOpen={setSidebarOpen} refreshData={refreshData} />}
      </main>

      {modal?.type === 'addProject' && <ProjectFormModal clients={clients} services={services} packages={packages} workers={workers} onClose={() => setModal(null)} onSubmit={async (p, people, tasks) => { await createProject(p, tasks, people); setModal(null); }} />}
      {modal?.type === 'editProject' && (() => { const live = projects.find(p => p.id === modal.project.id) || modal.project; return <ProjectFormModal project={live} clients={clients} services={services} packages={packages} workers={workers} onClose={() => setModal(null)} onSubmit={async (u, people) => { await updateProject(live.id, u); const before = JSON.stringify((live.assignments || []).map(a => a.work_role + a.user_id).sort()); if (JSON.stringify(people.map(a => a.work_role + a.user_id).sort()) !== before) await saveAssignments(live.id, people); setModal(null); }} />; })()}
      {modal?.type === 'people' && <PeopleModal project={projects.find(p => p.id === modal.project.id) || modal.project} workers={workers} onClose={() => setModal(null)} onSave={async (list) => { await saveAssignments(modal.project.id, list); setModal(null); }} />}
      {modal?.type === 'addRevision' && <AddRevisionModal serviceTypes={modal.serviceTypes} onClose={() => setModal(null)} onSave={async (d) => { await addRevision(modal.project.id, d); setModal(null); }} />}
      {modal?.type === 'editRevision' && <EditRevisionModal revision={modal.revision} serviceTypes={modal.serviceTypes} onClose={() => setModal(null)} onSave={async (d) => { await updateRevision(modal.revision.id, d); setModal(null); }} onDelete={async () => { await deleteRevision(modal.revision.id); setModal(null); }} />}
      {modal?.type === 'client' && <ClientModal client={clients.find(c => c.id === modal.client.id) || modal.client} setClients={setClients} onClose={() => setModal(null)} onSave={async (u) => { await saveClient(modal.client.id, u); setModal(null); }} />}
      {modal?.type === 'deleteProject' && <DeleteProjectModal project={modal.project} onClose={() => setModal(null)} onDelete={async () => { await deleteProject(modal.project.id); setModal(null); }} />}
      {modal?.type === 'sendToClient' && <SendToClientModal project={modal.project} tasks={modal.tasks} client={modal.client} recipients={deliveryEmails(modal.client)} onClose={() => setModal(null)} onSend={async (ids, message) => sendToClient(modal.project, ids, modal.client, message)} />}
      {modal?.type === 'resend' && <SendToClientModal resend project={modal.project} tasks={modal.project.tasks.filter(t => t.is_client_task && t.sent && t.file_url)} client={modal.client} recipients={deliveryEmails(modal.client)} onClose={() => setModal(null)} onSend={async (_ids, message) => resendToClient(modal.project, modal.client, message)} />}
      {modal?.type === 'addTask' && <AddTaskModal project={modal.project} services={services} onClose={() => setModal(null)} onSave={async (tasks, newServices) => { await addTasks(modal.project.id, tasks, newServices); setModal(null); }} />}
      {modal?.type === 'deleteTask' && <DeleteTaskModal task={modal.task} onClose={() => setModal(null)} onDelete={async () => { await deleteTask(modal.project.id, modal.task); setModal(null); }} />}
    </div>
  );
}

// =============================================
// TEAM: invite people, set roles, switch accounts on/off
// =============================================
function Team({ currentUserId, setSidebarOpen }) {
  const [team, setTeam] = useState({ members: [], invites: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ email: '', name: '', role: 'shooter', password: db.makeTempPassword() });
  const [created, setCreated] = useState(null);
  const [changingPassword, setChangingPassword] = useState(false);

  const load = async () => {
    try { setTeam(await db.getTeam()); }
    catch (e) { console.error(e); alert('Could not load the team: ' + e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); await load(); }
    catch (e) { alert(e.message); }
    finally { setBusy(false); }
  };

  const addPerson = (e) => {
    e.preventDefault();
    if (!form.email.trim()) return;
    run(async () => {
      await db.createMember(form.email, form.role, form.name, form.password);
      setCreated({ email: form.email.trim().toLowerCase(), name: form.name, password: form.password });
      setForm({ email: '', name: '', role: form.role, password: db.makeTempPassword() });
    });
  };

  const resetPassword = (m) => {
    const temp = db.makeTempPassword();
    if (!confirm(`Give ${m.full_name || m.email} a new temporary password? They'll be signed out and asked to choose a new password next time.`)) return;
    run(async () => { await db.resetMemberPassword(m.user_id, temp); setCreated({ email: m.email, name: m.full_name, password: temp }); });
  };

  const toggleActive = (m) => {
    const name = m.full_name || m.email;
    if (m.active && !confirm(`Switch off ${name}? They'll be signed out straight away and won't be able to sign in until you switch them back on.`)) return;
    run(() => db.setMemberActive(m.user_id, !m.active));
  };

  if (changingPassword) return <div className="fixed inset-0 z-50"><ChangePasswordScreen onDone={() => { setChangingPassword(false); alert('Password changed'); }} onCancel={() => setChangingPassword(false)} /></div>;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="bg-white border-b p-3 sm:p-4 flex items-center gap-2"><button onClick={() => setSidebarOpen(true)} className="lg:hidden text-xl">☰</button><h1 className="text-lg font-bold">Team</h1></div>
      <div className="flex-1 overflow-auto p-3 sm:p-6 space-y-6">
        <form onSubmit={addPerson} className="bg-white rounded-xl border p-4">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h2 className="font-semibold">Add someone</h2>
            <button type="button" onClick={() => setChangingPassword(true)} className="text-sm text-purple-600 hover:underline">Change my password</button>
          </div>
          <p className="text-sm text-gray-500 mb-3">This creates their login straight away. Send them the email and temporary password; they'll choose their own password the first time they sign in.</p>
          <div className="grid gap-2 sm:grid-cols-5">
            <input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Email" className="border rounded-lg px-3 py-2" />
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Name" className="border rounded-lg px-3 py-2" />
            <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} className="border rounded-lg px-3 py-2">
              {db.ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <input value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Temporary password" className="border rounded-lg px-3 py-2 font-mono text-sm" required minLength={8} />
            <button type="submit" disabled={busy} className="bg-purple-600 text-white rounded-lg px-3 py-2 font-medium disabled:opacity-50">Add</button>
          </div>
          {created && (
            <div className="mt-3 p-3 rounded-lg bg-green-50 border border-green-200 text-sm">
              <p className="font-medium text-green-800">Login created. Send these to {created.name || created.email}:</p>
              <p className="mt-1 font-mono">Email: {created.email}<br />Temporary password: {created.password}</p>
              <button type="button" onClick={() => setCreated(null)} className="mt-2 text-green-700 underline">Done</button>
            </div>
          )}
        </form>

        {loading ? <p className="text-gray-400">Loading…</p> : (
          <>
            <div className="bg-white rounded-xl border overflow-hidden">
              <h2 className="font-semibold p-4 border-b">People ({team.members.length})</h2>
              {team.members.map(m => (
                <div key={m.user_id} className={`p-4 border-b last:border-b-0 flex flex-wrap items-center gap-3 ${m.active ? '' : 'bg-gray-50 opacity-70'}`}>
                  <div className="flex-1 min-w-[180px]">
                    <p className="font-medium">{m.full_name || m.email}{m.user_id === currentUserId && <span className="ml-2 text-xs text-purple-600">(you)</span>}</p>
                    {m.full_name && <p className="text-sm text-gray-500">{m.email}</p>}
                  </div>
                  <select value={m.role} disabled={busy || m.user_id === currentUserId} onChange={e => run(() => db.setMemberRole(m.user_id, e.target.value))} className="border rounded-lg px-2 py-1 text-sm">
                    {db.ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                  {m.role === 'admin' && (
                    <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 text-sm text-gray-600 order-last sm:order-none">
                      <span>Also works as:</span>
                      {db.ROLES.filter(r => r.id !== 'admin').map(r => {
                        const on = (m.also_works_as || []).includes(r.id);
                        return (
                          <label key={r.id} className="inline-flex items-center gap-1">
                            <input type="checkbox" checked={on} disabled={busy} onChange={() => run(() => db.setMemberAlsoWorksAs(m.user_id, on ? m.also_works_as.filter(x => x !== r.id) : [...(m.also_works_as || []), r.id]))} />
                            {r.label}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <span className={`text-xs px-2 py-1 rounded-full ${m.active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>{m.active ? 'Active' : 'Switched off'}</span>
                  {m.user_id !== currentUserId && m.active && (
                    <button disabled={busy} onClick={() => resetPassword(m)} className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-50">Reset password</button>
                  )}
                  {m.user_id !== currentUserId && (
                    <button disabled={busy} onClick={() => toggleActive(m)} className={`text-sm px-3 py-1 rounded-lg disabled:opacity-50 ${m.active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-700 hover:bg-green-100'}`}>{m.active ? 'Switch off' : 'Switch on'}</button>
                  )}
                </div>
              ))}
            </div>

            {team.invites.length > 0 && (
              <div className="bg-white rounded-xl border overflow-hidden">
                <h2 className="font-semibold p-4 border-b">Invited, no login yet ({team.invites.length})</h2>
                {team.invites.map(i => (
                  <div key={i.email} className="p-4 border-b last:border-b-0 flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-[180px]"><p className="font-medium">{i.full_name || i.email}</p>{i.full_name && <p className="text-sm text-gray-500">{i.email}</p>}</div>
                    <span className="text-sm text-gray-600">{db.roleLabel(i.role)}</span>
                    <button disabled={busy} onClick={() => run(() => db.cancelInvite(i.email))} className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-50">Cancel invite</button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// =============================================
// EMAILS: everything we've sent, and timed emails waiting to go
// =============================================
const EMAIL_KIND_LABEL = { client_delivery: 'Client files', internal: 'DXTR internal', team: 'Team', timed: 'Timed', test: 'Test' };
const EMAIL_STATUS_STYLE = {
  sent: 'bg-gray-100 text-gray-700', delivered: 'bg-green-100 text-green-700', opened: 'bg-green-100 text-green-700', clicked: 'bg-green-100 text-green-700',
  pending: 'bg-blue-100 text-blue-700', sending: 'bg-blue-100 text-blue-700', cancelled: 'bg-gray-100 text-gray-400',
  delivery_delayed: 'bg-amber-100 text-amber-700', failed: 'bg-red-100 text-red-700', bounced: 'bg-red-100 text-red-700', complained: 'bg-red-100 text-red-700', suppressed: 'bg-red-100 text-red-700'
};
const StatusPill = ({ status }) => <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${EMAIL_STATUS_STYLE[status] || 'bg-gray-100 text-gray-600'}`}>{(status || 'unknown').replace('_', ' ')}</span>;

function Emails({ projects, clients, workers, setSidebarOpen }) {
  const [view, setView] = useState('log');
  const [logs, setLogs] = useState([]);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null); // { log, html }
  const [busy, setBusy] = useState(false);
  const [myEmail, setMyEmail] = useState('');

  const load = async () => {
    try {
      const [l, q] = await Promise.all([db.getEmailLogs(300), db.getScheduledEmails()]);
      setLogs(l || []); setQueue(q || []);
    } catch (e) { console.error(e); alert('Could not load emails: ' + e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    load();
    db.supabase.auth.getSession().then(({ data }) => setMyEmail(data.session?.user?.email || ''));
  }, []);

  const projectName = (id) => projects.find(p => p.id === id)?.name;
  // Who an address belongs to: a client, someone on the team, or us
  const people = React.useMemo(() => {
    const map = {};
    clients.forEach(c => [...bookingEmails(c), ...deliveryEmails(c)].forEach(e => { map[e.toLowerCase()] = { name: c.name, group: 'client' }; }));
    workers.forEach(w => { if (w.email) map[w.email.toLowerCase()] = { name: `${w.full_name || w.email} (${db.roleLabel(w.work_role)})`, group: 'team' }; });
    ['contact@dxtr.au'].forEach(e => { map[e] = { name: 'DXTR', group: 'dxtr' }; });
    return map;
  }, [clients, workers]);
  const whoFor = (email) => people[(email || '').toLowerCase()];
  const groupsOf = (l) => new Set((l.recipients || []).map(e => whoFor(e)?.group || (l.kind === 'internal' ? 'dxtr' : l.kind === 'client_delivery' ? 'client' : 'other')));
  const recipientText = (list) => (list || []).map(e => { const w = whoFor(e); return w && w.name !== e ? `${w.name} <${e}>` : e; }).join(', ');
  const PROBLEMS = ['failed', 'bounced', 'complained', 'suppressed', 'delivery_delayed'];
  const matches = (l) => {
    if (filter === 'all') return true;
    if (filter === 'problems') return PROBLEMS.includes(l.status);
    if (filter === 'to_client') return groupsOf(l).has('client');
    if (filter === 'to_team') return groupsOf(l).has('team') || l.kind === 'team';
    if (filter === 'to_dxtr') return l.kind === 'internal' || groupsOf(l).has('dxtr');
    return l.kind === filter;
  };
  const shown = logs.filter(l => matches(l) &&
    (!search.trim() || [l.subject, recipientText(l.recipients), projectName(l.project_id)].join(' ').toLowerCase().includes(search.trim().toLowerCase())));

  const view_ = async (log) => {
    setOpen({ log, html: null });
    try { setOpen({ log, html: await db.getEmailLogHtml(log.id) }); } catch (e) { setOpen({ log, html: `<p>Could not load: ${e.message}</p>` }); }
  };

  const sendTest = async () => {
    const to = prompt('Send a test timed email to:', myEmail);
    if (!to) return;
    setBusy(true);
    try {
      const at = new Date(Date.now() + 5 * 60000);
      await db.scheduleEmail({
        send_at: at.toISOString(), kind: 'test', to_emails: [to.trim()],
        subject: 'Test: timed email from the project manager',
        html: `<div style="font-family:sans-serif"><h2>⏰ Timed email test</h2><p>This was queued at ${formatPerthDateTime(new Date().toISOString())} to go out at ${formatPerthDateTime(at.toISOString())} (Perth). If you're reading it, the timer works.</p></div>`
      });
      setView('queue');
      await load();
    } catch (e) { alert('Could not queue it: ' + e.message); }
    finally { setBusy(false); }
  };

  const runNow = async () => {
    setBusy(true);
    try {
      const res = await db.authFetch('/api/cron/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || res.statusText);
      alert(`Sent ${out.sent} due email${out.sent === 1 ? '' : 's'}${out.failed ? `, ${out.failed} failed` : ''}.`);
      await load();
    } catch (e) { alert('Could not send: ' + e.message); }
    finally { setBusy(false); }
  };

  const cancel = async (q) => {
    if (!confirm(`Cancel "${q.subject}"?`)) return;
    try { await db.cancelScheduledEmail(q.id); await load(); } catch (e) { alert(e.message); }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="bg-white border-b p-3 sm:p-4 space-y-3">
        <div className="flex items-center gap-2"><button onClick={() => setSidebarOpen(true)} className="lg:hidden text-xl">☰</button><h1 className="text-lg font-bold flex-1">Emails</h1><button onClick={load} className="text-sm text-purple-600">🔄 Refresh</button></div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setView('log')} className={`px-3 py-2 rounded-lg text-sm ${view === 'log' ? 'bg-purple-600 text-white' : 'bg-gray-100'}`}>Sent ({logs.length})</button>
          <button onClick={() => setView('queue')} className={`px-3 py-2 rounded-lg text-sm ${view === 'queue' ? 'bg-purple-600 text-white' : 'bg-gray-100'}`}>Timed ({queue.filter(q => q.status === 'pending').length} waiting)</button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-3 sm:p-4">
        {loading ? <p className="text-gray-400">Loading…</p> : view === 'log' ? (
          <>
            <div className="flex gap-2 mb-3 flex-wrap">
              <select value={filter} onChange={e => setFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm"><option value="all">All emails</option><option value="to_client">To clients</option><option value="to_team">To editors / shooters</option><option value="to_dxtr">To DXTR (internal notices)</option><option value="timed">Timed (automatic)</option><option value="test">Tests</option><option value="problems">⚠️ Problems only</option></select>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search subject, email or project" className="border rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[180px]" />
            </div>
            <div className="bg-white rounded-xl border divide-y">
              {shown.map(l => (
                <button key={l.id} onClick={() => view_(l)} className="w-full text-left p-3 hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <span className="text-xs text-gray-500 w-36 flex-shrink-0">{formatPerthDateTime(l.created_at)}</span>
                  <span className="text-xs text-gray-400 w-20 flex-shrink-0">{EMAIL_KIND_LABEL[l.kind] || l.kind || '-'}</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm truncate">{l.subject || '(no subject)'}</span><span className="block text-xs text-gray-500 truncate">To {recipientText(l.recipients)}{projectName(l.project_id) ? ` · ${projectName(l.project_id)}` : ''}</span>{l.error && <span className="block text-xs text-red-600 truncate">{l.error}</span>}</span>
                  <StatusPill status={l.status} />
                </button>
              ))}
              {!shown.length && <p className="p-6 text-center text-gray-400 text-sm">No emails yet. Every email sent from now on shows up here.</p>}
            </div>
            <p className="text-xs text-gray-400 mt-2">"Sent" means Resend accepted it. Delivered, bounced and so on appear when Resend reports back. Emails to editors and shooters (assignments, reminders) start appearing once their dashboards are built.</p>
          </>
        ) : (
          <>
            <div className="bg-white rounded-xl border p-3 mb-3 text-sm text-gray-600 space-y-2">
              <p>Timed emails go out automatically: every 5 minutes the system checks for any that are due.</p>
              <div className="flex gap-2 flex-wrap">
                <button disabled={busy} onClick={sendTest} className="bg-purple-600 text-white px-3 py-1.5 rounded-lg text-sm disabled:opacity-50">⏰ Queue a test email (5 min)</button>
                <button disabled={busy} onClick={runNow} className="border px-3 py-1.5 rounded-lg text-sm disabled:opacity-50">Send due emails now</button>
              </div>
            </div>
            <div className="bg-white rounded-xl border divide-y">
              {queue.map(q => (
                <div key={q.id} className="p-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <span className="text-xs text-gray-500 w-36 flex-shrink-0">{q.status === 'sent' && q.sent_at ? `Sent ${formatPerthDateTime(q.sent_at)}` : `Due ${formatPerthDateTime(q.send_at)}`}</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm truncate">{q.subject}</span><span className="block text-xs text-gray-500 truncate">To {(q.to_emails || []).join(', ')}{projectName(q.project_id) ? ` · ${projectName(q.project_id)}` : ''}</span>{q.last_error && <span className="block text-xs text-red-600 truncate">{q.last_error} (try {q.attempts} of 3)</span>}</span>
                  <StatusPill status={q.status} />
                  {q.status === 'pending' && <button onClick={() => cancel(q)} className="text-xs text-red-500">Cancel</button>}
                </div>
              ))}
              {!queue.length && <p className="p-6 text-center text-gray-400 text-sm">Nothing timed yet. Editor reminders will appear here once they're switched on.</p>}
            </div>
          </>
        )}
      </div>
      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpen(null)}>
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b flex justify-between gap-2"><div className="min-w-0"><h2 className="font-bold truncate">{open.log.subject}</h2><p className="text-xs text-gray-500">{formatPerthDateTime(open.log.created_at)} · To {recipientText(open.log.recipients)}</p><div className="mt-1"><StatusPill status={open.log.status} /></div></div><button onClick={() => setOpen(null)} className="text-2xl text-gray-400">&times;</button></div>
            {open.log.error && <p className="px-4 pt-3 text-sm text-red-600">Error: {open.log.error}</p>}
            <div className="flex-1 overflow-auto p-2">{open.html === null ? <p className="p-4 text-gray-400">Loading…</p> : <iframe title="Email" sandbox="" srcDoc={open.html} className="w-full h-[60vh] border-0" />}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function Database({ packages, setPackages, clients, setClients, services, setServices, setSidebarOpen, refreshData }) {
  const [tab, setTab] = useState('clients');
  const [modal, setModal] = useState(null);
  const api = {
    clients: { set: setClients, create: db.createNewClient, update: db.updateClient, remove: db.deleteClient },
    services: { set: setServices, create: db.createService, update: db.updateService, remove: db.deleteService },
    packages: { set: setPackages, create: db.createPackage, update: db.updatePackage, remove: db.deletePackage }
  }[tab];

  const handleSave = async (item, isEdit) => {
    try {
      if (isEdit) {
        api.set(prev => prev.map(x => x.id === item.id ? { ...x, ...item } : x));
        const { id, ...updates } = item;
        await api.update(id, updates);
        setModal(null);
      } else {
        const row = await api.create(item);
        const saved = tab === 'clients' ? { ...row, assets: [] } : row;
        api.set(prev => [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)));
        // A new client stays open so their files can be added straight away
        setModal(tab === 'clients' ? { item: saved, justCreated: true } : null);
      }
    } catch (e) {
      console.error(e);
      alert('Error: ' + e.message);
      await refreshData();
    }
  };

  const handleDelete = async (item) => {
    if (!confirm(`Delete ${item.name}?${tab === 'clients' ? ' Their projects stay, but show "No client".' : ''}`)) return;
    try {
      api.set(prev => prev.filter(x => x.id !== item.id));
      await api.remove(item.id);
    } catch (e) {
      console.error(e);
      alert('Error: ' + e.message);
      await refreshData();
    }
  };

  const data = { clients, services, packages }[tab];
  const subtitle = (item) => {
    if (tab === 'clients') return `Bookings: ${bookingEmails(item).join(', ') || '-'} · Files: ${deliveryEmails(item).join(', ') || '-'}`;
    if (tab === 'services') return item.tasks?.join(', ');
    return item.services?.join(', ');
  };
  const badge = (item) => tab === 'clients'
    ? <span className={`text-xs px-2 py-0.5 rounded-full ${item.price_tier === 'old' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>{item.price_tier === 'old' ? 'Old prices' : 'New prices'}</span>
    : <span className="text-xs text-gray-500">Old {money(item.price_old)} · New {money(item.price_new)}</span>;
  return (
    <div className="flex-1 overflow-auto">
      <div className="bg-white border-b p-3 sm:p-4"><div className="flex items-center gap-2 mb-4"><button onClick={() => setSidebarOpen(true)} className="lg:hidden text-xl">☰</button><h1 className="text-lg font-bold">Database</h1></div><div className="flex gap-2 flex-wrap">{['clients', 'services', 'packages'].map(t => <button key={t} onClick={() => setTab(t)} className={`px-3 py-2 rounded-lg text-sm capitalize ${tab === t ? 'bg-purple-600 text-white' : 'bg-gray-100'}`}>{t}</button>)}</div></div>
      <div className="p-3 sm:p-4">
        <div className="flex justify-between items-center mb-4 gap-2">
          <p className="text-xs text-gray-400">{tab === 'clients' ? 'Editors and shooters are on the Team page.' : 'Prices are in AUD, ex GST.'}</p>
          <button onClick={() => setModal({ item: null })} className="bg-purple-600 text-white px-3 py-2 rounded-lg text-sm">+ Add</button>
        </div>
        <div className="space-y-2">{data.map(item => <div key={item.id} className="bg-white rounded-lg border p-3 flex justify-between items-start gap-2"><div className="flex-1 min-w-0"><div className="flex items-center gap-2 flex-wrap"><p className="font-medium">{item.name}</p>{badge(item)}</div><p className="text-xs text-gray-500 truncate">{subtitle(item)}</p>{tab === 'clients' && item.phone && <p className="text-xs text-gray-500">📞 {item.phone}</p>}{item.notes && <p className="text-xs text-gray-400 mt-1 whitespace-pre-wrap">{item.notes}</p>}{tab === 'clients' && item.assets?.length > 0 && <p className="text-xs text-gray-400 mt-1">📎 {item.assets.length} file{item.assets.length > 1 ? 's' : ''}{item.assets.some(a => a.asset_type === 'floor_plan_template') ? ' incl. floor plan template' : ''}</p>}</div><div className="flex gap-2 flex-shrink-0"><button onClick={() => setModal({ item })} className="text-purple-600 text-sm">Edit</button><button onClick={() => handleDelete(item)} className="text-red-600 text-sm">Delete</button></div></div>)}{!data.length && <p className="text-gray-400 text-sm text-center py-8">Nothing here yet</p>}</div>
      </div>
      {modal && (tab === 'clients'
        ? <ClientModal key={modal.item?.id || 'new'} client={modal.item} justCreated={modal.justCreated} setClients={setClients} onClose={() => setModal(null)} onSave={(c) => handleSave(modal.item ? { ...c, id: modal.item.id } : c, !!modal.item)} />
        : <DatabaseModal tab={tab} item={modal.item} services={services} onClose={() => setModal(null)} onSave={(i) => handleSave(modal.item ? { ...i, id: modal.item.id } : i, !!modal.item)} />)}
    </div>
  );
}

const priceOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A list of email addresses: type one, press Enter or "+ Add"
function EmailListInput({ value, onChange, placeholder }) {
  const [text, setText] = useState('');
  const add = () => {
    const emails = text.split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean);
    if (!emails.length) return;
    const bad = emails.filter(e => !EMAIL_RE.test(e));
    if (bad.length) { alert(`This doesn't look like an email: ${bad.join(', ')}`); return; }
    onChange([...new Set([...value, ...emails])]);
    setText('');
  };
  return (
    <div>
      {value.length > 0 && <div className="flex flex-wrap gap-1.5 mb-2">{value.map(e => <span key={e} className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2 py-1 rounded-full text-xs">{e}<button type="button" onClick={() => onChange(value.filter(x => x !== e))} className="text-purple-500 hover:text-purple-800">&times;</button></span>)}</div>}
      <div className="flex gap-2"><input value={text} onChange={e => setText(e.target.value)} onBlur={add} onKeyDown={e => (e.key === 'Enter' || e.key === ',') && (e.preventDefault(), add())} placeholder={placeholder} className="flex-1 border rounded-lg px-3 py-2 text-sm" /><button type="button" onClick={add} className="px-3 py-2 bg-gray-100 rounded-lg text-sm hover:bg-gray-200">+ Add</button></div>
    </div>
  );
}

function ClientModal({ client, justCreated, setClients, onClose, onSave }) {
  const [form, setForm] = useState({
    name: client?.name || '',
    phone: client?.phone || '',
    booking_emails: bookingEmails(client),
    delivery_emails: client ? deliveryEmails(client) : [],
    price_tier: client?.price_tier || 'new',
    notes: client?.notes || ''
  });
  const [busy, setBusy] = useState(false);
  const sameAsBooking = form.delivery_emails.join() === form.booking_emails.join();
  const save = async () => {
    if (!form.name.trim()) { alert('Name required'); return; }
    if (!form.booking_emails.length) { alert('Add at least one booking email'); return; }
    const delivery = form.delivery_emails.length ? form.delivery_emails : form.booking_emails;
    setBusy(true);
    await onSave({ name: form.name.trim(), phone: form.phone.trim() || null, booking_emails: form.booking_emails, delivery_emails: delivery, email: form.booking_emails[0], additional_emails: [], price_tier: form.price_tier, notes: form.notes.trim() || null });
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">{client ? client.name : 'Add client'}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
      {justCreated && <p className="text-sm bg-green-50 border border-green-200 text-green-800 rounded-lg p-2">Client saved. Add their floor plan template and other files below, or close.</p>}
      {client && !justCreated && <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2">Any changes made to this client will apply to all their projects.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2"><label className="block text-sm font-medium mb-1">Name *</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Jane Smith, Ray White Perth" className="w-full border rounded-lg px-3 py-2" /></div>
        <div><label className="block text-sm font-medium mb-1">Phone</label><input type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div>
      </div>
      <div><label className="block text-sm font-medium mb-1">Booking emails *</label><p className="text-xs text-gray-400 mb-1">Get booking confirmations and changes, e.g. the agent and their assistant.</p><EmailListInput value={form.booking_emails} onChange={v => setForm(f => ({ ...f, booking_emails: v }))} placeholder="agent@agency.com.au" /></div>
      <div>
        <div className="flex justify-between items-end mb-1"><label className="block text-sm font-medium">File delivery emails</label>{!sameAsBooking && <button type="button" onClick={() => setForm(f => ({ ...f, delivery_emails: [...new Set([...f.booking_emails, ...f.delivery_emails])] }))} className="text-xs text-purple-600">+ Add the booking emails</button>}</div>
        <p className="text-xs text-gray-400 mb-1">Get the download links, e.g. agent, assistant and marketing. Left empty, files go to the booking emails.</p>
        <EmailListInput value={form.delivery_emails} onChange={v => setForm(f => ({ ...f, delivery_emails: v }))} placeholder="marketing@agency.com.au" />
      </div>
      <div><label className="block text-sm font-medium mb-1">Prices</label><div className="flex gap-2">{[['old', 'Old prices'], ['new', 'New prices']].map(([v, l]) => <button key={v} type="button" onClick={() => setForm({ ...form, price_tier: v })} className={`flex-1 py-2 rounded-lg text-sm border-2 ${form.price_tier === v ? 'border-purple-400 bg-purple-50 font-medium' : 'border-gray-200'}`}>{l}</button>)}</div></div>
      <div><label className="block text-sm font-medium mb-1">Notes</label><textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3} placeholder="Preferences, style, anything every shoot or edit should know" className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
      {client ? <ClientFiles client={client} setClients={setClients} /> : <p className="text-xs text-gray-400">After saving you can add their floor plan template, logo, music and other files.</p>}
      <button onClick={save} disabled={busy} className="w-full bg-purple-600 text-white py-2 rounded-lg font-medium disabled:opacity-50">{busy ? 'Saving...' : client ? 'Save' : 'Save and add files'}</button>
    </div></div></div>
  );
}

function DatabaseModal({ tab, item, services, onClose, onSave }) {
  const [form, setForm] = useState(item || { name: '', tasks: [], services: [], price_old: '', price_new: '' });
  const save = () => {
    if (!form.name?.trim()) { alert('Name required'); return; }
    const tasks = typeof form.tasks === 'string' ? form.tasks.split(',').map(t => t.trim()).filter(Boolean) : form.tasks;
    if (tab === 'services') onSave({ name: form.name, tasks, price_old: priceOrNull(form.price_old), price_new: priceOrNull(form.price_new) });
    else {
      if (!form.services?.length) { alert('Tick at least one service'); return; }
      onSave({ name: form.name, services: form.services, price_old: priceOrNull(form.price_old), price_new: priceOrNull(form.price_new) });
    }
  };
  const field = (label, key, props = {}) => <div><label className="block text-sm font-medium mb-1">{label}</label><input value={form[key] ?? ''} onChange={e => setForm({ ...form, [key]: e.target.value })} className="w-full border rounded-lg px-3 py-2" {...props} /></div>;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">{item ? 'Edit' : 'Add'} {tab === 'services' ? 'service' : 'package'}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
      {field('Name *', 'name')}
      {tab === 'services'
        ? <div><label className="block text-sm font-medium mb-1">Tasks * (comma separated)</label><textarea value={Array.isArray(form.tasks) ? form.tasks.join(', ') : form.tasks || ''} onChange={e => setForm({ ...form, tasks: e.target.value })} className="w-full border rounded-lg px-3 py-2" rows={3} /></div>
        : <div><label className="block text-sm font-medium mb-2">Services included *</label><div className="grid grid-cols-2 gap-2 max-h-48 overflow-auto">{services.map(s => <label key={s.id} className={`flex items-center gap-2 p-2 rounded-lg border-2 cursor-pointer text-sm ${form.services?.includes(s.name) ? 'border-purple-400 bg-purple-50' : 'border-gray-200'}`}><input type="checkbox" checked={!!form.services?.includes(s.name)} onChange={e => setForm({ ...form, services: e.target.checked ? [...(form.services || []), s.name] : form.services.filter(x => x !== s.name) })} className="w-4 h-4" /><span>{s.name}</span></label>)}</div></div>}
      <div className="grid grid-cols-2 gap-3">{field('Old price ($, ex GST)', 'price_old', { type: 'number', step: '0.01', min: '0', placeholder: '0.00' })}{field('New price ($, ex GST)', 'price_new', { type: 'number', step: '0.01', min: '0', placeholder: '0.00' })}</div>
      {tab === 'packages' && <p className="text-xs text-gray-400">On invoices a package is one priced line, with its services listed underneath.</p>}
      <button onClick={save} className="w-full bg-purple-600 text-white py-2 rounded-lg font-medium">Save</button>
    </div></div></div>
  );
}

const CLIENT_FILE_KINDS = { floor_plan_template: '📐 Floor plan template', logo: '🏷️ Logo / branding', image: '🖼️ Images', video: '🎬 Video', audio: '🎵 Music / sound', font: '🔤 Fonts', other: '📎 Other' };
const clientFileKindLabel = (k) => CLIENT_FILE_KINDS[k] || CLIENT_FILE_KINDS.other;

// A client's permanent files, grouped by kind. Uploads save straight away.
function ClientFiles({ client, setClients }) {
  const [assets, setAssets] = useState(client.assets || []);
  const [busy, setBusy] = useState(null);
  const sync = (next) => { setAssets(next); setClients(prev => prev.map(c => c.id === client.id ? { ...c, assets: next } : c)); };
  const upload = async (kind, files) => {
    setBusy(kind);
    try {
      let next = assets;
      for (const f of Array.from(files)) {
        const { fileName, fileUrl } = await db.uploadFile(`clients/${client.id}`, f);
        const row = await db.addClientAsset({ client_id: client.id, name: fileName, asset_type: kind, url: fileUrl, file_size: f.size });
        next = [...next, row];
      }
      sync(next);
    } catch (e) { alert('Upload failed: ' + e.message); }
    finally { setBusy(null); }
  };
  const remove = async (a) => {
    if (!confirm(`Delete ${a.name}?`)) return;
    try { await db.deleteClientAsset(a); sync(assets.filter(x => x.id !== a.id)); } catch (e) { alert(e.message); }
  };
  return (
    <div className="border rounded-lg p-3 bg-gray-50 space-y-2">
      <p className="text-sm font-medium">Client files <span className="text-xs text-gray-400 font-normal">(saved as soon as they upload)</span></p>
      {Object.keys(CLIENT_FILE_KINDS).map(kind => {
        const list = assets.filter(a => (CLIENT_FILE_KINDS[a.asset_type] ? a.asset_type : 'other') === kind);
        const inputId = `client-${client.id}-${kind}`;
        return (
          <div key={kind} className="bg-white border rounded-lg px-3 py-2">
            <div className="flex items-center justify-between gap-2"><span className="text-sm">{CLIENT_FILE_KINDS[kind]}</span><button type="button" disabled={!!busy} onClick={() => document.getElementById(inputId).click()} className="text-xs text-purple-600 disabled:opacity-50">{busy === kind ? 'Uploading...' : '+ Upload'}</button><input id={inputId} type="file" multiple className="hidden" onChange={e => { if (e.target.files?.length) upload(kind, e.target.files); e.target.value = ''; }} /></div>
            {list.map(a => <div key={a.id} className="flex items-center gap-2 text-xs mt-1"><a href={a.url} target="_blank" rel="noopener noreferrer" className="flex-1 truncate text-purple-700 hover:underline">{a.name}</a><button type="button" onClick={() => remove(a)} className="text-gray-400 hover:text-red-500">🗑️</button></div>)}
          </div>
        );
      })}
    </div>
  );
}

// Editor due: a date and a time (Perth)
function EditorDueInput({ value, onChange }) {
  const { date, time } = perthParts(value);
  return (
    <div className="flex gap-2">
      <div className="flex-1"><AuDateInput value={date} onChange={d => onChange(d ? perthToIso(d, time || '17:00') : null)} /></div>
      <input type="time" value={time} disabled={!date} onChange={e => onChange(perthToIso(date, e.target.value || '17:00'))} className="border rounded-lg px-2 py-2 w-32 disabled:bg-gray-50" />
    </div>
  );
}

// One drop-down per job: who's shooting, who's editing. value = [{ user_id, work_role }]
function PeoplePicker({ workers, value, onChange, roles = db.WORK_ROLES }) {
  const pick = (role, userId) => onChange([...value.filter(a => a.work_role !== role), ...(userId ? [{ user_id: userId, work_role: role }] : [])]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {roles.map(r => {
        const options = workers.filter(w => w.work_role === r.id);
        const current = value.find(a => a.work_role === r.id)?.user_id || '';
        return (
          <div key={r.id}>
            <label className="block text-xs text-gray-500 mb-1">{r.label}</label>
            <select value={current} onChange={e => pick(r.id, e.target.value)} className="w-full border rounded-lg px-2 py-2 text-sm">
              <option value="">{options.length ? 'Nobody' : 'Nobody on the team does this yet'}</option>
              {options.map(w => <option key={w.user_id} value={w.user_id}>{w.full_name || w.email}</option>)}
            </select>
          </div>
        );
      })}
    </div>
  );
}

// Services a project gets from its packages plus any picked on their own
const servicesFor = (pickedPackages, pickedServices, packages) => [...new Set([...pickedPackages.flatMap(n => packages.find(p => p.name === n)?.services || []), ...pickedServices])];

function PackagePicker({ packages, value, onChange }) {
  if (!packages.length) return null;
  return (
    <div><label className="block text-sm font-medium mb-2">Packages</label><div className="grid grid-cols-2 gap-2">{packages.map(p => <label key={p.id} className={`flex items-start gap-2 p-2 rounded-lg border-2 cursor-pointer ${value.includes(p.name) ? 'border-purple-400 bg-purple-50' : 'border-gray-200'}`}><input type="checkbox" checked={value.includes(p.name)} onChange={e => onChange(e.target.checked ? [...value, p.name] : value.filter(x => x !== p.name))} className="w-4 h-4 mt-0.5" /><span className="text-sm">{p.name}<span className="block text-xs text-gray-400">{p.services.join(', ')}</span></span></label>)}</div></div>
  );
}

// ---------- Projects: list, project page and the project form ----------

const PROJECT_VIEWS = [
  { id: 'open', label: 'Open', test: p => p.status !== 'completed' },
  { id: 'revision', label: 'Revisions', test: p => p.status === 'revision' },
  { id: 'unassigned', label: 'Nobody assigned', test: p => p.status !== 'completed' && !(p.assignments || []).length },
  { id: 'completed', label: 'Completed', test: p => p.status === 'completed' },
  { id: 'all', label: 'All', test: () => true }
];
const STATUS_META = {
  progress: { label: 'In progress', dot: 'bg-amber-400', pill: 'bg-amber-50 text-amber-700' },
  revision: { label: 'Revision', dot: 'bg-red-500', pill: 'bg-red-50 text-red-700' },
  completed: { label: 'Completed', dot: 'bg-green-500', pill: 'bg-green-50 text-green-700' }
};
const statusLabel = (p) => (p.status === 'completed' && p.manually_completed ? 'Completed (by hand)' : (STATUS_META[p.status] || STATUS_META.progress).label);
const ROLE_SHORT = { shooter: 'Shooter', photo_editor: 'Photo editor', video_editor: 'Video editor', floor_plan_editor: 'Floor plans' };
const initials = (name = '') => name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join('') || '?';
// "Tomorrow", "3 days", "2d overdue" for a plain date
const dueText = (d) => (d ? formatDueDate(d) : '');

function Person({ name, role }) {
  return <span className="inline-flex items-center gap-1.5 bg-gray-50 border rounded-full pl-0.5 pr-2 py-0.5 text-xs whitespace-nowrap"><span className="w-5 h-5 rounded-full bg-purple-600 text-white text-[10px] font-semibold flex items-center justify-center">{initials(name)}</span><span className="text-gray-800">{name}</span>{role && <span className="text-gray-400">· {role}</span>}</span>;
}

function Assignees({ project, workerName }) {
  const list = [...(project.assignments || [])].sort((a, b) => db.WORK_ROLES.findIndex(r => r.id === a.work_role) - db.WORK_ROLES.findIndex(r => r.id === b.work_role));
  if (!list.length) return <span className="inline-flex items-center gap-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">⚠️ Nobody assigned</span>;
  return <div className="flex flex-wrap gap-1">{list.map(a => <Person key={a.user_id + a.work_role} name={workerName(a.user_id)} role={ROLE_SHORT[a.work_role]} />)}</div>;
}

function ProjectRow({ project, client, workerName, onOpen }) {
  const meta = STATUS_META[project.status] || STATUS_META.progress;
  const done = project.tasks?.filter(t => t.completed).length || 0;
  const total = project.tasks?.length || 0;
  const editorOpen = (project.tasks || []).some(t => t.is_editor_task && !t.completed);
  const open = project.status !== 'completed';
  return (
    <button onClick={onOpen} className="w-full text-left bg-white rounded-xl border hover:border-purple-300 hover:shadow-sm transition px-3 sm:px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center">
      <div className="md:col-span-4 flex items-center gap-3 min-w-0">
        <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${meta.dot}`} />
        <div className="min-w-0">
          <p className="font-semibold truncate">{project.name}</p>
          <p className="text-xs text-gray-500 truncate">{client?.name || <span className="text-red-500">⚠️ No client</span>}{project.services?.length ? ` · ${project.services.join(', ')}` : ''}</p>
        </div>
      </div>
      <div className="md:col-span-4 pl-5 md:pl-0"><Assignees project={project} workerName={workerName} /></div>
      <div className="md:col-span-4 pl-5 md:pl-0 flex flex-wrap md:justify-end items-center gap-1.5 text-xs">
        {project.shoot_date && <span className="text-gray-500">Shoot {formatAuDate(project.shoot_date).slice(0, 5)}</span>}
        {open && project.editor_due_at && editorOpen && <span title={`Editor due ${formatPerthDateTime(project.editor_due_at)}`} className={`px-2 py-0.5 rounded-full ${new Date(project.editor_due_at) < new Date() ? 'bg-orange-500 text-white' : 'bg-blue-50 text-blue-700'}`}>{formatEditorDue(project.editor_due_at)}</span>}
        {open && project.due_date && <span title={`Client due ${formatAuDate(project.due_date)}`} className={`px-2 py-0.5 rounded-full ${isOverdue(project.due_date, project.status) ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-600'}`}>Client {dueText(project.due_date).toLowerCase()}</span>}
        {project.status !== 'progress' && <span className={`px-2 py-0.5 rounded-full ${meta.pill}`}>{statusLabel(project)}</span>}
        <span className="text-gray-400 tabular-nums">{done}/{total}</span>
      </div>
    </button>
  );
}

function Card({ title, action, onAction, children, className = '' }) {
  return (
    <section className={`bg-white rounded-xl border ${className}`}>
      <div className="flex justify-between items-center px-4 py-2.5 border-b"><h3 className="text-sm font-semibold text-gray-800">{title}</h3>{action && <button onClick={onAction} className="text-xs font-medium text-purple-600 hover:text-purple-800">{action}</button>}</div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function InfoRow({ label, children }) {
  return <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-gray-500">{label}</span><span className="text-right text-gray-900">{children}</span></div>;
}

function DeliverableCard({ project, t, progress, onUpload, onRemove, onDelete }) {
  const inputId = `file-${t.id}`;
  const state = t.sent ? 'sent' : t.file_url === 'uploading' ? 'uploading' : t.file_url ? 'ready' : 'empty';
  const style = { sent: 'border-green-200 bg-green-50/50', ready: 'border-amber-200 bg-amber-50/50', uploading: 'border-blue-200 bg-blue-50/40', empty: 'border-gray-200' }[state];
  const badge = { sent: <span className="text-green-700">✓ Sent</span>, ready: <span className="text-amber-700">Ready to send</span>, uploading: <span className="text-blue-600">Uploading…</span>, empty: <span className="text-gray-400">Waiting for files</span> }[state];
  return (
    <div className={`rounded-lg border p-3 ${style}`}>
      <div className="flex justify-between items-center gap-2 mb-2"><span className="font-medium text-sm flex-1 truncate">{taskLabel(t)}</span><span className="text-xs">{badge}</span>{state !== 'uploading' && <button title="Delete task" onClick={onDelete} className="text-gray-300 hover:text-red-500 text-sm">🗑️</button>}</div>
      {state === 'empty' ? (
        <div
          className="border-2 border-dashed border-gray-200 rounded-lg p-3 text-center cursor-pointer hover:bg-gray-50 hover:border-purple-400 transition-colors"
          onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-purple-500', 'bg-purple-50'); }}
          onDragLeave={e => { e.preventDefault(); e.currentTarget.classList.remove('border-purple-500', 'bg-purple-50'); }}
          onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('border-purple-500', 'bg-purple-50'); if (e.dataTransfer.files?.length) onUpload(e.dataTransfer.files); }}
          onClick={() => document.getElementById(inputId).click()}
        >
          <p className="text-gray-500 text-sm">Drop files or click to upload</p>
          <input id={inputId} type="file" multiple className="hidden" onChange={e => e.target.files?.length && onUpload(e.target.files)} />
        </div>
      ) : (
        <div>
          <p className="text-sm text-gray-700 truncate">📎 {t.file_name}</p>
          {state !== 'uploading' && <div className="flex gap-3 mt-1"><a href={t.file_url} target="_blank" rel="noopener noreferrer" download className="text-xs text-purple-600 hover:underline">Download</a>{state === 'ready' && <button onClick={onRemove} className="text-xs text-red-500">Remove</button>}</div>}
          {progress && (
            <div className="mt-2">
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden"><div className="h-full bg-purple-600 transition-all" style={{ width: `${progress.progress}%` }} /></div>
              <div className="flex justify-between text-xs text-gray-500 mt-1"><span>{progress.progress}% {progress.totalFiles > 1 ? `(${progress.currentFile}/${progress.totalFiles})` : ''}</span><span>{progress.speed > 0 ? `${(progress.speed / 1024 / 1024).toFixed(1)} MB/s` : ''}</span></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProjectView({ project, client, workerName, uploadProgress, groupProgress, onBack, onMenu, onModal, onToggleTask, onUpload, onRemoveFile, onManualComplete, onGroupUpload, onGroupRemove, onSaveBrief }) {
  const meta = STATUS_META[project.status] || STATUS_META.progress;
  const editorTasks = project.tasks?.filter(t => t.is_editor_task) || [];
  const clientTasks = project.tasks?.filter(t => t.is_client_task) || [];
  const readyToSend = clientTasks.filter(t => t.file_url && t.file_url !== 'uploading' && !t.sent);
  const editorDone = editorTasks.filter(t => t.completed).length;
  const serviceTypes = project.service_types?.length ? project.service_types : getServiceTypesFromTasks(project.tasks);
  const roles = rolesForTasks((project.tasks || []).map(t => t.text), project.assignments);
  const groups = projectGroups(project);
  const peopleFor = (role) => (project.assignments || []).filter(a => a.work_role === role).map(a => workerName(a.user_id));
  const open = project.status !== 'completed';
  return (
    <div className="flex-1 overflow-auto">
      <header className="bg-white border-b px-3 sm:px-6 py-3 sticky top-0 z-10">
        <div className="flex items-center gap-2 text-sm mb-1"><button onClick={onMenu} className="lg:hidden text-xl mr-1">☰</button><button onClick={onBack} className="text-purple-600 hover:text-purple-800">← Projects</button></div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap"><h1 className="text-xl font-bold truncate">{project.name}</h1><span className={`text-xs px-2 py-0.5 rounded-full ${meta.pill}`}>{statusLabel(project)}</span></div>
            <p className="text-sm text-gray-500">{client?.name || <span className="text-red-500">⚠️ No client, edit the project to pick one</span>}{project.packages?.length ? ` · ${project.packages.join(', ')}` : ''}{project.services?.length ? ` · ${project.services.join(', ')}` : ''}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onModal({ type: 'editProject', project })} className="border rounded-lg px-3 py-1.5 text-sm hover:bg-gray-50">Edit project</button>
            {project.manually_completed
              ? <button onClick={() => onManualComplete(false)} className="border rounded-lg px-3 py-1.5 text-sm hover:bg-gray-50">↩️ Undo completed</button>
              : open && <button onClick={() => { if (confirm(`Mark "${project.name}" as completed? Any unticked tasks stay as they are.`)) onManualComplete(true); }} className="border border-green-300 text-green-700 rounded-lg px-3 py-1.5 text-sm hover:bg-green-50">✓ Mark completed</button>}
          </div>
        </div>
      </header>

      <div className="p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Card title="Raw files and briefs" action="+ Add task" onAction={() => onModal({ type: 'addTask', project })}>
            <div className="space-y-4">
              {groups.map(g => <WorkGroup key={g.id} project={project} group={g} client={client} people={peopleFor(g.role)} progress={groupProgress} onUpload={(gid, purpose, files) => onGroupUpload(gid, purpose, files)} onRemoveFile={onGroupRemove} onToggleTask={onToggleTask} onSaveBrief={onSaveBrief} onAssign={() => onModal({ type: 'people', project })} />)}
            </div>
            {!groups.length && <p className="text-gray-400 text-sm">Nothing for the editors on this job. Use "+ Add task" to add a service.</p>}
          </Card>

          <Card title="Deliver to client">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs text-gray-500 min-w-0">Goes to: {deliveryEmails(client).join(', ') || <span className="text-red-500">no email on the client</span>}</p>
              <div className="flex gap-2">
                {clientTasks.some(t => t.sent) && <button onClick={() => onModal({ type: 'resend', project, client })} className="border border-blue-300 text-blue-700 px-3 py-1.5 rounded-lg text-xs hover:bg-blue-50">Resend all</button>}
                {readyToSend.length > 0 && <button onClick={() => onModal({ type: 'sendToClient', project, tasks: readyToSend, client })} className="bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium">📤 Send {readyToSend.length} file{readyToSend.length > 1 ? 's' : ''}</button>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {clientTasks.map(t => <DeliverableCard key={t.id} project={project} t={t} progress={uploadProgress[`${project.id}-${t.id}`]} onUpload={files => onUpload(t, files)} onRemove={() => onRemoveFile(t)} onDelete={() => onModal({ type: 'deleteTask', project, task: t })} />)}
            </div>
            {!clientTasks.length && <p className="text-gray-400 text-sm">Nothing to deliver yet. Use "+ Add task" above.</p>}
          </Card>

          <Card title="Revisions" action="+ Add revision" onAction={() => onModal({ type: 'addRevision', project, serviceTypes })}>
            {project.revisions?.length ? <div className="divide-y">{project.revisions.map(r => <div key={r.id} className="flex items-start gap-2 py-2 text-sm"><p className="flex-1"><span className="font-medium text-purple-700">{r.type}:</span> {r.note}</p><button onClick={() => onModal({ type: 'editRevision', project, revision: r, serviceTypes })} className="text-xs text-purple-600">Edit</button></div>)}</div> : <p className="text-gray-400 text-sm">No revisions</p>}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Dates" action="Edit" onAction={() => onModal({ type: 'editProject', project })}>
            <InfoRow label="Shoot">{formatAuDate(project.shoot_date) || '-'}</InfoRow>
            <InfoRow label="Editor due">{project.editor_due_at ? <>{formatPerthDateTime(project.editor_due_at)}{open && editorTasks.some(t => !t.completed) && <span className={`block text-xs ${new Date(project.editor_due_at) < new Date() ? 'text-orange-600' : 'text-gray-400'}`}>{formatEditorDue(project.editor_due_at).replace(/^Editor /, '')}</span>}</> : <span className="text-gray-400">Not set</span>}</InfoRow>
            <InfoRow label="Client due">{project.due_date ? <>{formatAuDate(project.due_date)}{open && <span className={`block text-xs ${isOverdue(project.due_date, project.status) ? 'text-red-600' : 'text-gray-400'}`}>{dueText(project.due_date)}</span>}</> : '-'}</InfoRow>
          </Card>

          <Card title="Team" action="Change" onAction={() => onModal({ type: 'people', project })}>
            <div className="space-y-2">
              {roles.map(r => { const people = (project.assignments || []).filter(a => a.work_role === r.id); return <div key={r.id} className="flex justify-between items-center gap-2 text-sm"><span className="text-gray-500">{r.label}</span>{people.length ? <div className="flex flex-wrap justify-end gap-1">{people.map(a => <Person key={a.user_id} name={workerName(a.user_id)} />)}</div> : <button onClick={() => onModal({ type: 'people', project })} className="text-xs text-amber-700">Not assigned</button>}</div>; })}
            </div>
          </Card>


          <Card title="Client" action={client ? 'Edit client' : null} onAction={() => onModal({ type: 'client', client })}>
            {client ? <div className="text-sm space-y-1.5">
              <p className="font-medium">{client.name} <span className={`ml-1 text-xs px-1.5 py-0.5 rounded ${client.price_tier === 'old' ? 'bg-amber-50 text-amber-700' : 'bg-green-50 text-green-700'}`}>{client.price_tier === 'old' ? 'Old prices' : 'New prices'}</span></p>
              {client.phone && <p className="text-gray-600">📞 {client.phone}</p>}
              {client.notes && <p className="text-gray-600 whitespace-pre-wrap text-xs bg-gray-50 rounded p-2">{client.notes}</p>}
              {client.assets?.length > 0 && <div className="pt-1 space-y-0.5">{client.assets.map(a => <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-purple-700 hover:underline">{clientFileKindLabel(a.asset_type).split(' ')[0]} {a.name}</a>)}</div>}
            </div> : <p className="text-sm text-gray-400">No client</p>}
          </Card>

          <div className="text-right"><button onClick={() => onModal({ type: 'deleteProject', project })} className="text-xs text-gray-400 hover:text-red-600">Delete project</button></div>
        </div>
      </div>
    </div>
  );
}

function FormSection({ n, title, hint, children }) {
  return (
    <section>
      <div className="flex items-baseline gap-2 mb-3"><span className="w-6 h-6 flex-shrink-0 rounded-full bg-purple-100 text-purple-700 text-xs font-semibold flex items-center justify-center">{n}</span><h3 className="font-semibold">{title}</h3>{hint && <span className="text-xs text-gray-400">{hint}</span>}</div>
      <div className="sm:pl-8 space-y-3">{children}</div>
    </section>
  );
}
const Field = ({ label, hint, children }) => <div><label className="block text-sm text-gray-600 mb-1">{label}{hint && <span className="text-gray-400"> {hint}</span>}</label>{children}</div>;

// One form for making and editing a project
function ProjectFormModal({ project, clients, services, packages, workers, onClose, onSubmit }) {
  const editing = !!project;
  const today = perthParts(new Date().toISOString()).date;
  const startPackages = project?.packages || [];
  const [form, setForm] = useState({
    name: project?.name || '',
    client_id: project?.client_id || '',
    shoot_date: project?.shoot_date || today,
    due_date: project?.due_date || '',
    editor_due_at: project?.editor_due_at || null,
    packages: startPackages,
    extras: (project?.services || []).filter(s => !servicesFor(startPackages, [], packages).includes(s)),
    people: (project?.assignments || []).map(a => ({ user_id: a.user_id, work_role: a.work_role })),
  });
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const fromPackages = servicesFor(form.packages, [], packages);
  const allServices = servicesFor(form.packages, form.extras, packages);
  const client = clients.find(c => c.id === form.client_id);
  // Tasks a new project gets (a site plan replaces the client floor plan upload)
  const hasSitePlan = allServices.some(sn => services.find(s => s.name === sn)?.tasks.some(t => t.toLowerCase().includes('site plan')));
  const previewTasks = splitWebPrint(allServices.flatMap(sn => services.find(s => s.name === sn)?.tasks || []).filter(t => !(hasSitePlan && t.toLowerCase().includes('floor plan') && t.toLowerCase().includes('client'))));
  const roleTasks = editing && !allServices.length ? (project.tasks || []).map(t => t.text) : previewTasks;
  const roles = rolesForTasks(roleTasks, form.people);
  const missing = [!form.name.trim() && 'property / project name', !form.client_id && 'client', !allServices.length && 'what\'s booked', !form.due_date && 'client due date'].filter(Boolean);
  const toggleService = (name) => set('extras', form.extras.includes(name) ? form.extras.filter(x => x !== name) : [...form.extras, name]);
  const submit = async () => {
    setTried(true);
    if (missing.length) return;
    setBusy(true);
    const base = { name: form.name.trim(), client_id: form.client_id, shoot_date: form.shoot_date || today, due_date: form.due_date, editor_due_at: form.editor_due_at, packages: form.packages, services: allServices };
    const people = form.people.filter(a => roles.some(r => r.id === a.work_role));
    try {
      if (editing) { await onSubmit(base, people); return; }
      const serviceTypes = [...new Set(previewTasks.map(t => t.match(/Submit (.+?) to (editor|client)/i)?.[1]).filter(Boolean))];
      const tasks = previewTasks.map(tt => ({ text: tt, is_editor_task: tt.toLowerCase().includes('editor'), is_client_task: tt.toLowerCase().includes('client') }));
      await onSubmit({ ...base, service_types: serviceTypes }, people, tasks);
    } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-0 sm:p-4">
      <div className="bg-white sm:rounded-2xl max-w-2xl w-full h-full sm:h-auto sm:max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b flex justify-between items-center"><h2 className="text-lg font-bold">{editing ? `Edit ${project.name}` : 'New project'}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div>
        <div className="flex-1 overflow-auto px-5 py-5 space-y-7">
          <FormSection n={1} title="Client and property">
            <Field label="Client">
              <select value={form.client_id} onChange={e => set('client_id', e.target.value)} className={`w-full border rounded-lg px-3 py-2 ${tried && !form.client_id ? 'border-red-400' : ''}`}><option value="">Pick a client…</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              {client && <p className="text-xs text-gray-500 mt-1">{client.price_tier === 'old' ? 'Old' : 'New'} prices · files go to {deliveryEmails(client).join(', ') || 'no email yet'}</p>}
            </Field>
            <Field label="Property address or project name"><input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. 12 Smith St, Subiaco" className={`w-full border rounded-lg px-3 py-2 ${tried && !form.name.trim() ? 'border-red-400' : ''}`} /></Field>
          </FormSection>

          <FormSection n={2} title="What's booked" hint="pick a package, services, or both">
            {packages.length > 0 && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{packages.map(p => { const on = form.packages.includes(p.name); return <button type="button" key={p.id} onClick={() => set('packages', on ? form.packages.filter(x => x !== p.name) : [...form.packages, p.name])} className={`text-left p-3 rounded-lg border-2 ${on ? 'border-purple-500 bg-purple-50' : 'border-gray-200 hover:border-gray-300'}`}><span className="font-medium text-sm">{on ? '✓ ' : ''}{p.name}</span><span className="block text-xs text-gray-500">{p.services.join(', ')}</span></button>; })}</div>}
            <div className="flex flex-wrap gap-2">{services.map(s => { const inPkg = fromPackages.includes(s.name); const on = inPkg || form.extras.includes(s.name); return <button type="button" key={s.id} disabled={inPkg} onClick={() => toggleService(s.name)} title={inPkg ? 'Included in the package' : ''} className={`px-3 py-1.5 rounded-full text-sm border ${on ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 hover:border-purple-400'} ${inPkg ? 'opacity-70' : ''}`}>{on ? '✓ ' : ''}{s.name}</button>; })}</div>
            {!editing && previewTasks.length > 0 && <details className="text-xs text-gray-500"><summary className="cursor-pointer">Creates {previewTasks.length} task{previewTasks.length > 1 ? 's' : ''}</summary><ul className="mt-1 space-y-0.5 pl-4 list-disc">{previewTasks.map((t, i) => <li key={i}>{t}</li>)}</ul></details>}
            {editing && <p className="text-xs text-gray-400">Changing this doesn't add or remove tasks. Use "+ Add task" on the project for that.</p>}
          </FormSection>

          <FormSection n={3} title="Dates">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Shoot date"><AuDateInput value={form.shoot_date} onChange={v => set('shoot_date', v)} /></Field>
              <Field label="Client due" hint="(internal)"><AuDateInput value={form.due_date} onChange={v => set('due_date', v)} className={tried && !form.due_date ? 'border-red-400' : ''} /></Field>
            </div>
            <Field label="Editor due" hint="(date and time, reminders use this)"><EditorDueInput value={form.editor_due_at} onChange={v => set('editor_due_at', v)} />{form.editor_due_at && <button type="button" onClick={() => set('editor_due_at', null)} className="text-xs text-gray-400 mt-1 underline">Clear</button>}</Field>
          </FormSection>

          <FormSection n={4} title="Who's on it">
            <PeoplePicker workers={workers} roles={roles} value={form.people} onChange={v => set('people', v)} />
          </FormSection>

        </div>
        <div className="px-5 py-3 border-t bg-gray-50 sm:rounded-b-2xl flex items-center gap-3">
          <p className="flex-1 text-xs text-red-600">{tried && missing.length ? `Still needed: ${missing.join(', ')}` : ''}</p>
          <button onClick={onClose} className="px-4 py-2 rounded-lg border bg-white text-sm">Cancel</button>
          <button onClick={submit} disabled={busy} className="px-5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save changes' : 'Create project'}</button>
        </div>
      </div>
    </div>
  );
}

function PeopleModal({ project, workers, onClose, onSave }) {
  const [people, setPeople] = useState((project.assignments || []).map(a => ({ user_id: a.user_id, work_role: a.work_role })));
  const [busy, setBusy] = useState(false);
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">People on {project.name}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
    <PeoplePicker workers={workers} roles={rolesForTasks((project.tasks || []).map(t => t.text), project.assignments)} value={people} onChange={setPeople} />
    <p className="text-xs text-gray-400">Add people (and the jobs they do) on the Team page.</p>
    <button disabled={busy} onClick={async () => { setBusy(true); await onSave(people); }} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium disabled:opacity-50">{busy ? 'Saving...' : 'Save'}</button>
  </div></div></div>;
}

// ---------- Raw files and briefs, one block per editor ----------
// Which editor a task belongs to, from its wording ("Submit Listing Video to editor" -> video)
const WORK_GROUPS = [
  { id: 'photos', label: 'Photos', role: 'photo_editor', raw: 'Raw photos', rawHint: 'Every photo from the shoot, drone photos included',
    fields: [{ key: 'notes', label: 'Brief for the photo editor', placeholder: 'e.g. Sky replacement on the front, remove the bins, warm interiors' }] },
  { id: 'video', label: 'Video', role: 'video_editor', raw: 'Raw footage', rawHint: 'One upload for every video on this job (listing video, social promo and so on)',
    fields: [{ key: 'music', label: 'Music', placeholder: 'Track name or link, or attach it below' }, { key: 'notes', label: 'Brief for the video editor', placeholder: 'e.g. Open on the drone shot, 60 seconds, agent intro at the end' }] },
  { id: 'floor_plan', label: 'Floor plan', role: 'floor_plan_editor', raw: 'Source files', rawHint: 'Building plans, scans, sketches or drone photos',
    fields: [{ key: 'notes', label: 'Floor plan instructions', placeholder: 'e.g. Label the alfresco, leave out the shed' }] }
];
const groupOf = (text = '') => (/floor ?plan|site ?plan/i.test(text) ? 'floor_plan' : /photo|\bvs\b|virtual staging|marker/i.test(text) ? 'photos' : 'video');
const editorTaskLabel = (t) => t.text.replace(/^Submit /, '').replace(/ to editor$/i, '');
// Editor groups a list of task texts needs, in a fixed order
const groupsForTasks = (texts) => { const ids = new Set(texts.filter(t => /to editor$/i.test(t)).map(groupOf)); return WORK_GROUPS.filter(g => ids.has(g.id)); };
const projectGroups = (project) => { const ids = new Set([...(project.tasks || []).filter(t => t.is_editor_task).map(t => groupOf(t.text)), ...(project.files || []).map(f => f.work_group)]); return WORK_GROUPS.filter(g => ids.has(g.id)); };
// Jobs worth offering: always the shooter, plus the editors this work needs (or anyone already on it)
const rolesForTasks = (texts, assignments = []) => {
  const needed = groupsForTasks(texts).map(g => g.role);
  if (!texts.length) return db.WORK_ROLES;
  return db.WORK_ROLES.filter(r => r.id === 'shooter' || needed.includes(r.id) || assignments.some(a => a.work_role === r.id));
};
// Photo deliveries get separate Web and Print upload boxes
const splitWebPrint = (texts) => texts.flatMap(t => {
  const m = /^Submit (.+?) to client$/i.exec(t);
  if (!m || groupOf(m[1]) !== 'photos' || !/photo/i.test(m[1]) || /\((web|print)\)/i.test(m[1])) return [t];
  return [`Submit ${m[1]} (Web) to client`, `Submit ${m[1]} (Print) to client`];
});
const fileSize = (b) => (!b ? '' : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

function DropZone({ id, label, busy, onFiles }) {
  return (
    <div
      className={`border-2 border-dashed rounded-lg p-3 text-center text-sm cursor-pointer transition-colors ${busy ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-500 hover:border-purple-400 hover:bg-purple-50/40'}`}
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); if (!busy && e.dataTransfer.files?.length) onFiles(e.dataTransfer.files); }}
      onClick={() => !busy && document.getElementById(id).click()}
    >
      {busy || label}
      <input id={id} type="file" multiple className="hidden" onChange={e => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

function WorkGroup({ project, group, client, people, progress, onUpload, onRemoveFile, onToggleTask, onSaveBrief, onAssign }) {
  const tasks = (project.tasks || []).filter(t => t.is_editor_task && groupOf(t.text) === group.id);
  const raw = (project.files || []).filter(f => f.work_group === group.id && f.purpose === 'raw');
  const refs = (project.files || []).filter(f => f.work_group === group.id && f.purpose === 'brief');
  const saved = project.briefs?.[group.id] || {};
  const [brief, setBrief] = useState(saved);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setBrief(project.briefs?.[group.id] || {}); }, [project.id, JSON.stringify(project.briefs?.[group.id] || {})]);
  const dirty = group.fields.some(f => (brief[f.key] || '') !== (saved[f.key] || ''));
  const allDone = tasks.length > 0 && tasks.every(t => t.completed);
  const template = group.id === 'floor_plan' ? (client?.assets || []).filter(a => a.asset_type === 'floor_plan_template') : [];
  const busy = (purpose) => { const p = progress[`${project.id}-${group.id}-${purpose}`]; return p ? `Uploading ${p.current} of ${p.total}… ${p.percent}%` : null; };
  return (
    <div className="border rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 bg-gray-50 border-b">
        <h4 className="font-semibold text-sm">{group.label}</h4>
        <span className="text-xs text-gray-500">{people.length ? people.join(', ') : <button onClick={onAssign} className="text-amber-700">No {group.label.toLowerCase()} editor yet</button>}</span>
        <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${allDone ? 'bg-green-50 text-green-700' : raw.length ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>{allDone ? '✓ Raw files in' : raw.length ? `${raw.length} raw file${raw.length > 1 ? 's' : ''}` : 'Waiting for raw files'}</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
        <div className="space-y-2 min-w-0">
          <p className="text-sm font-medium">{group.raw} <span className="font-normal text-xs text-gray-400">{group.rawHint}</span></p>
          <DropZone id={`raw-${project.id}-${group.id}`} label="Drop raw files or click to upload" busy={busy('raw')} onFiles={files => onUpload(group.id, 'raw', files)} />
          {raw.length > 0 && <ul className="text-xs divide-y border rounded-lg">{raw.map(f => <li key={f.id} className="flex items-center gap-2 px-2 py-1.5"><a href={f.url} target="_blank" rel="noopener noreferrer" className="flex-1 truncate text-purple-700 hover:underline">{f.name}</a><span className="text-gray-400">{fileSize(f.size)}</span><button title="Remove" onClick={() => { if (confirm(`Remove ${f.name}?`)) onRemoveFile(f); }} className="text-gray-300 hover:text-red-500">&times;</button></li>)}</ul>}
          {tasks.length > 0 && <div className="pt-1 space-y-1">{tasks.map(t => <label key={t.id} className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer"><input type="checkbox" checked={t.completed} onChange={() => onToggleTask(t)} className="w-3.5 h-3.5 accent-purple-600" /><span className={t.completed ? 'line-through text-gray-400' : ''}>{editorTaskLabel(t)} handed to the editor</span></label>)}<p className="text-[11px] text-gray-400">Ticked automatically when raw files are uploaded.</p></div>}
        </div>
        <div className="space-y-2 min-w-0">
          {group.fields.map(f => <div key={f.key}><label className="block text-sm font-medium mb-1">{f.label}</label><textarea value={brief[f.key] || ''} onChange={e => setBrief({ ...brief, [f.key]: e.target.value })} rows={f.key === 'music' ? 1 : 3} placeholder={f.placeholder} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>)}
          {dirty && <button disabled={saving} onClick={async () => { setSaving(true); await onSaveBrief(group.id, brief); setSaving(false); }} className="bg-purple-600 text-white text-xs px-3 py-1.5 rounded-lg disabled:opacity-50">{saving ? 'Saving…' : 'Save brief'}</button>}
          <div className="flex items-center justify-between"><span className="text-xs text-gray-500">Reference files</span><button onClick={() => document.getElementById(`ref-${project.id}-${group.id}`).click()} className="text-xs text-purple-600">{busy('brief') || '+ Attach'}</button><input id={`ref-${project.id}-${group.id}`} type="file" multiple className="hidden" onChange={e => { if (e.target.files?.length) onUpload(group.id, 'brief', e.target.files); e.target.value = ''; }} /></div>
          <FileChips files={refs} onRemove={onRemoveFile} />
          {group.id === 'floor_plan' && <p className="text-xs text-gray-500">📐 Client template: {template.length ? template.map(t => <a key={t.id} href={t.url} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline mr-2">{t.name}</a>) : <span className="italic">none on file (add it on the client)</span>}</p>}
        </div>
      </div>
    </div>
  );
}

function FileChips({ files, onRemove }) {
  if (!files.length) return null;
  return <div className="flex flex-wrap gap-1.5 mt-1">{files.map(f => <span key={f.url} className="inline-flex items-center gap-1 bg-white border rounded-full px-2 py-0.5 text-xs max-w-full"><a href={f.url} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline truncate">📎 {f.name}</a>{onRemove && <button title="Remove" onClick={() => { if (confirm(`Remove ${f.name}?`)) onRemove(f); }} className="text-gray-400 hover:text-red-500">&times;</button>}</span>)}</div>;
}

function AddRevisionModal({ serviceTypes, onClose, onSave }) {
  const [form, setForm] = useState({ type: '', note: '' });
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Add Revision</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4"><div><label className="block text-sm font-medium mb-1">Service Type</label><select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className="w-full border rounded-lg px-3 py-2"><option value="">Select...</option>{serviceTypes.map(s => <option key={s} value={s}>{s}</option>)}</select></div><div><label className="block text-sm font-medium mb-1">Note</label><textarea value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} className="w-full border rounded-lg px-3 py-2" rows={3} /></div>{form.type && <div className="bg-blue-50 border border-blue-200 rounded-lg p-3"><p className="text-sm font-medium text-blue-800 mb-2">📋 This will create:</p><ul className="text-xs text-blue-700"><li>• Submit {form.type} Revision to editor</li><li>• Submit {form.type} Revision to client</li></ul></div>}<button onClick={() => { if (!form.type) { alert('Select type'); return; } onSave(form); }} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Add Revision</button></div></div></div>;
}

function EditRevisionModal({ revision, serviceTypes, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({ type: revision.type, note: revision.note });
  const [showDel, setShowDel] = useState(false);
  if (showDel) return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b bg-red-50"><h2 className="text-lg font-bold text-red-700">🗑️ Delete Revision</h2></div><div className="p-4 space-y-4"><p>Delete the <strong>{revision.type}</strong> revision?</p><div className="flex gap-3"><button onClick={() => setShowDel(false)} className="flex-1 border py-2 rounded-lg">Cancel</button><button onClick={onDelete} className="flex-1 bg-red-600 text-white py-2 rounded-lg">Delete</button></div></div></div></div>;
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Edit Revision</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4"><div><label className="block text-sm font-medium mb-1">Service Type</label><select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className="w-full border rounded-lg px-3 py-2">{serviceTypes.map(s => <option key={s} value={s}>{s}</option>)}</select></div><div><label className="block text-sm font-medium mb-1">Note</label><textarea value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} className="w-full border rounded-lg px-3 py-2" rows={3} /></div><button onClick={() => onSave(form)} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Save</button><button onClick={() => setShowDel(true)} className="w-full border border-red-300 text-red-600 py-2 rounded-lg text-sm">🗑️ Delete Revision</button></div></div></div>;
}

function DeleteProjectModal({ project, onClose, onDelete }) {
  const [confirm, setConfirm] = useState('');
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b bg-red-50"><h2 className="text-lg font-bold text-red-700">⚠️ Delete Project</h2></div><div className="p-4 space-y-4"><div className="bg-red-100 border border-red-300 rounded-lg p-3 text-sm text-red-800"><p className="font-bold mb-2">Permanently delete:</p><p>• "{project.name}"</p><p>• {project.tasks?.length || 0} tasks</p><p>• All uploaded files</p></div><div><label className="block text-sm mb-1">Type "DELETE" to confirm:</label><input value={confirm} onChange={e => setConfirm(e.target.value)} className="w-full border border-red-300 rounded-lg px-3 py-2" /></div><div className="flex gap-3"><button onClick={onClose} className="flex-1 border py-2 rounded-lg">Cancel</button><button onClick={onDelete} disabled={confirm !== 'DELETE'} className="flex-1 bg-red-600 text-white py-2 rounded-lg disabled:opacity-50">Delete</button></div></div></div></div>;
}

function SendToClientModal({ project, tasks, client, recipients, onClose, onSend, resend = false }) {
  const [selected, setSelected] = useState(tasks.reduce((a, t) => ({ ...a, [t.id]: true }), {}));
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const ids = resend ? tasks.map(t => t.id) : tasks.filter(t => selected[t.id]).map(t => t.id);
  const send = async () => {
    setSending(true);
    const ok = await onSend(ids, message.trim());
    setSending(false);
    if (ok) setSent(true);
  };
  const allEmails = recipients || deliveryEmails(client);
  if (sent) return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full p-8 text-center"><p className="text-6xl mb-4">✅</p><p className="text-xl font-bold text-green-700">Email Sent!</p><p className="text-gray-500">{resend ? 'New download link' : 'Download link'} sent to {allEmails.join(', ')}</p><button onClick={onClose} className="mt-4 bg-purple-600 text-white px-6 py-2 rounded-lg">Done</button></div></div>;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto">
      <div className={`p-4 border-b ${resend ? 'bg-blue-50' : 'bg-green-50'}`}><h2 className={`text-lg font-bold ${resend ? 'text-blue-700' : 'text-green-700'}`}>{resend ? '🔄 Resend all files' : '📤 Send to Client'}</h2></div>
      <div className="p-4 space-y-4">
        <div className="bg-gray-50 rounded-lg p-3 text-sm"><p><strong>Project:</strong> {project.name}</p><p><strong>To:</strong></p><div className="mt-1 flex flex-wrap gap-1">{allEmails.map(e => <span key={e} className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">{e}</span>)}</div></div>
        {resend
          ? <div className="space-y-1 max-h-48 overflow-auto">{tasks.map(t => <p key={t.id} className="text-sm p-2 rounded-lg border bg-gray-50">📎 {taskLabel(t)}</p>)}<p className="text-xs text-gray-500 pt-1">The client gets a fresh link to all the files above. Older links keep working until they expire.</p></div>
          : <div className="space-y-2 max-h-48 overflow-auto">{tasks.map(t => <label key={t.id} className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer ${selected[t.id] ? 'border-green-400 bg-green-50' : 'border-gray-200'}`}><input type="checkbox" checked={!!selected[t.id]} onChange={() => setSelected({ ...selected, [t.id]: !selected[t.id] })} className="w-4 h-4" /><div><p className="font-medium text-sm">{taskLabel(t)}</p><p className="text-xs text-gray-500">📎 {t.file_name}</p></div></label>)}</div>}
        <div>
          <label className="block text-sm font-medium mb-1">Message to the client <span className="text-gray-400 font-normal">(optional)</span></label>
          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} maxLength={2000} placeholder="e.g. Here are the photos with the sky replacement you asked for." className="w-full border rounded-lg px-3 py-2 text-sm" />
          <p className="text-xs text-gray-400 mt-1">Shown near the top of the email.</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">📧 Email will be sent to {allEmails.length} recipient{allEmails.length > 1 ? 's' : ''}</div>
        <div className="flex gap-3"><button onClick={onClose} className="flex-1 border py-2 rounded-lg">Cancel</button><button onClick={send} disabled={!ids.length || sending} className={`flex-1 text-white py-2 rounded-lg disabled:opacity-50 ${resend ? 'bg-blue-600' : 'bg-green-600'}`}>{sending ? '⏳ Sending...' : resend ? 'Resend' : `Send ${ids.length} File${ids.length > 1 ? 's' : ''}`}</button></div>
      </div>
    </div></div>
  );
}

function AddTaskModal({ project, services, onClose, onSave }) {
  const [mode, setMode] = useState('service');
  const [serviceName, setServiceName] = useState('');
  const [custom, setCustom] = useState({ text: '', kind: 'client' });
  const [saving, setSaving] = useState(false);
  const serviceTasks = services.find(s => s.name === serviceName)?.tasks || [];
  const toTask = (text) => ({ text, is_editor_task: text.toLowerCase().includes('editor'), is_client_task: text.toLowerCase().includes('client') });
  const save = async () => {
    let tasks = [];
    let newServices = [];
    if (mode === 'service') {
      if (!serviceTasks.length) { alert('Pick a service'); return; }
      tasks = splitWebPrint(serviceTasks).map(toTask);
      newServices = [serviceName];
    } else {
      const name = custom.text.trim();
      if (!name) { alert('Type what needs submitting'); return; }
      // Same wording as service tasks, so the client email and status logic recognise it
      const text = custom.kind === 'both' ? null : `Submit ${name} to ${custom.kind}`;
      tasks = text ? [toTask(text)] : [toTask(`Submit ${name} to editor`), toTask(`Submit ${name} to client`)];
    }
    setSaving(true);
    try { await onSave(tasks, newServices); } finally { setSaving(false); }
  };
  const preview = mode === 'service' ? splitWebPrint(serviceTasks) : custom.text.trim() ? (custom.kind === 'both' ? [`Submit ${custom.text.trim()} to editor`, `Submit ${custom.text.trim()} to client`] : [`Submit ${custom.text.trim()} to ${custom.kind}`]) : [];
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-auto">
      <div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Add task to {project.name}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div>
      <div className="p-4 space-y-4">
        <div className="flex gap-2">
          <button onClick={() => setMode('service')} className={`flex-1 py-2 rounded-lg text-sm border-2 ${mode === 'service' ? 'border-purple-400 bg-purple-50 font-medium' : 'border-gray-200'}`}>Add a service</button>
          <button onClick={() => setMode('custom')} className={`flex-1 py-2 rounded-lg text-sm border-2 ${mode === 'custom' ? 'border-purple-400 bg-purple-50 font-medium' : 'border-gray-200'}`}>One-off task</button>
        </div>
        {mode === 'service' ? (
          <div><label className="block text-sm font-medium mb-1">Service</label><select value={serviceName} onChange={e => setServiceName(e.target.value)} className="w-full border rounded-lg px-3 py-2"><option value="">Select...</option>{services.map(s => <option key={s.id} value={s.name}>{s.name}{project.services?.includes(s.name) ? ' (already on this project)' : ''}</option>)}</select></div>
        ) : (
          <>
            <div><label className="block text-sm font-medium mb-1">What needs submitting?</label><input value={custom.text} onChange={e => setCustom({ ...custom, text: e.target.value })} placeholder="e.g. Twilight Photos" className="w-full border rounded-lg px-3 py-2" /></div>
            <div><label className="block text-sm font-medium mb-1">Who is it for?</label><select value={custom.kind} onChange={e => setCustom({ ...custom, kind: e.target.value })} className="w-full border rounded-lg px-3 py-2"><option value="client">Client (upload and send to client)</option><option value="editor">Editor (tick-off task)</option><option value="both">Both</option></select></div>
          </>
        )}
        {preview.length > 0 && <div className="bg-blue-50 border border-blue-200 rounded-lg p-3"><p className="text-sm font-medium text-blue-800 mb-2">📋 This will add:</p><ul className="text-xs text-blue-700 space-y-1">{preview.map((t, i) => <li key={i}>• {t}</li>)}</ul></div>}
        <button onClick={save} disabled={saving} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium disabled:opacity-50">{saving ? 'Adding...' : 'Add'}</button>
      </div>
    </div></div>
  );
}

function DeleteTaskModal({ task, onClose, onDelete }) {
  const [busy, setBusy] = useState(false);
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b bg-red-50"><h2 className="text-lg font-bold text-red-700">🗑️ Delete task</h2></div><div className="p-4 space-y-4"><p>Delete <strong>{task.text}</strong>?</p>{task.file_url && <p className="text-sm text-red-600">The file uploaded to this task ({task.file_name}) will be deleted too.</p>}{task.sent && <p className="text-sm text-gray-500">This was already sent. Download links the client already has will stop showing it.</p>}<div className="flex gap-3"><button onClick={onClose} className="flex-1 border py-2 rounded-lg">Cancel</button><button disabled={busy} onClick={async () => { setBusy(true); await onDelete(); }} className="flex-1 bg-red-600 text-white py-2 rounded-lg disabled:opacity-50">Delete</button></div></div></div></div>;
}
