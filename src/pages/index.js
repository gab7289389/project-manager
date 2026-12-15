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
// Everyone who should get a project's files (primary and second client)
const projectRecipients = (clients) => [...new Set(clients.filter(Boolean).flatMap(deliveryEmails))];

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
  const [expanded, setExpanded] = useState(null);
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const [uploadProgress, setUploadProgress] = useState({});
  const [creatingProject, setCreatingProject] = useState(false);

  const getClient = id => clients.find(c => c.id === id);
  const workerName = (userId) => { const w = workers.find(x => x.user_id === userId); return w?.full_name || w?.email || 'Someone (switched off?)'; };
  const filtered = projects.filter(p => {
    if (clientFilter === 'all') return true;
    if (clientFilter === 'orphaned') return !p.client_id || !clients.find(c => c.id === p.client_id);
    return p.client_id === clientFilter;
  }).sort((a, b) => {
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
    const allEmails = projectRecipients([client, getClient(project.second_client_id)]);
    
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
    
    const allEmails = projectRecipients([client, getClient(project.second_client_id)]);
    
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

  // Brief attachments: upload, then save the list on the project
  const addBriefFiles = async (project, files, section = 'notes') => {
    const added = [];
    try {
      for (const f of Array.from(files)) {
        const { fileName, fileUrl } = await db.uploadFile(`${project.id}/brief`, f);
        added.push({ name: fileName, url: fileUrl, size: f.size, section });
      }
    } catch (e) { alert('Upload failed: ' + e.message); }
    if (added.length) await updateProject(project.id, { brief_attachments: [...(project.brief_attachments || []), ...added] });
  };
  const removeBriefFile = async (project, file) => {
    await updateProject(project.id, { brief_attachments: (project.brief_attachments || []).filter(a => a.url !== file.url) });
    db.deleteFile(file.url).catch(console.error);
  };

  // Optimistic project delete
  const deleteProject = async (projectId) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    setExpanded(null);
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
        {tab === 'projects' && (
          <>
            <header className="bg-white border-b px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-4 flex-1">
                <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-xl">☰</button>
                <h1 className="text-lg font-bold hidden sm:block">Projects</h1>
                <select value={clientFilter} onChange={e => setClientFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm"><option value="all">All Clients</option><option value="orphaned">⚠️ No Client</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </div>
              <button onClick={() => setModal({ type: 'addProject' })} className="bg-purple-600 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-medium">+ New</button>
            </header>
            <div className="flex-1 overflow-auto p-2 sm:p-4 space-y-3">
              {filtered.map(project => {
                const client = getClient(project.client_id) || project.client;
                const isOrphaned = !client && project.client_id;
                const isExp = expanded === project.id;
                const editorTasks = project.tasks?.filter(t => t.is_editor_task) || [];
                const clientTasks = project.tasks?.filter(t => t.is_client_task) || [];
                const readyToSend = clientTasks.filter(t => t.file_url && t.file_url !== 'uploading' && !t.sent);
                const completedCount = project.tasks?.filter(t => t.completed).length || 0;
                const totalCount = project.tasks?.length || 0;
                const serviceTypes = project.service_types?.length ? project.service_types : getServiceTypesFromTasks(project.tasks);
                return (
                  <div key={project.id} className="bg-white rounded-xl shadow-sm border overflow-hidden">
                    <div className="px-3 sm:px-4 py-3 flex items-center gap-2 sm:gap-4 cursor-pointer hover:bg-gray-50" onClick={() => setExpanded(isExp ? null : project.id)}>
                      <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${project.status === 'completed' ? 'bg-green-500' : project.status === 'revision' ? 'bg-red-500' : 'bg-yellow-400'}`} />
                      <div className="flex-1 min-w-0">
                        <span className="font-semibold text-sm sm:text-base">{project.name}</span>
                        <span className={`text-xs ml-2 hidden sm:inline ${isOrphaned ? 'text-red-500' : 'text-gray-500'}`}>• {client?.name || (isOrphaned ? '⚠️ No Client' : 'No Client')}</span>
                        <p className="text-xs text-gray-400 truncate">{project.services?.join(', ')}</p>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                        <span className="text-xs text-gray-500">{completedCount}/{totalCount}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${project.status === 'completed' ? 'bg-green-100 text-green-700' : project.status === 'revision' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{project.status === 'completed' ? (project.manually_completed ? 'Completed (manual)' : 'Completed') : project.status === 'revision' ? 'Revision' : 'Active'}</span>
                        {project.status !== 'completed' && project.editor_due_at && editorTasks.some(t => !t.completed) && <span title={`Editor due ${formatPerthDateTime(project.editor_due_at)}`} className={`text-xs px-2 py-0.5 rounded-full hidden sm:inline ${new Date(project.editor_due_at) < new Date() ? 'bg-orange-500 text-white' : 'bg-blue-100 text-blue-700'}`}>{formatEditorDue(project.editor_due_at)}</span>}
                        {project.status !== 'completed' && <span title="Client due date" className={`text-xs px-2 py-0.5 rounded-full ${isOverdue(project.due_date, project.status) ? 'bg-red-500 text-white' : 'bg-gray-100'}`}>{formatDueDate(project.due_date)}</span>}
                        <span className={`${isExp ? 'rotate-180' : ''} transition-transform`}>▼</span>
                      </div>
                    </div>
                    {isExp && (
                      <div className="border-t">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3 sm:p-4 bg-gray-50 text-sm">
                          <div><div className="flex justify-between mb-2"><span className="font-medium text-gray-600">Details</span><button onClick={() => setModal({ type: 'editProject', project })} className="text-purple-600 text-xs">Edit</button></div><p className={isOrphaned ? 'text-red-500' : 'text-gray-500'}>Client: {client?.name || (isOrphaned ? '⚠️ Deleted - Please reassign' : 'None')}{client && <span className="text-gray-400"> ({client.price_tier === 'old' ? 'old' : 'new'} prices)</span>}</p>{project.second_client_id && <p className="text-gray-500">Second client: {getClient(project.second_client_id)?.name || '⚠️ Deleted'}</p>}<p className="text-gray-500">Shoot: {formatAuDate(project.shoot_date) || '-'}</p><p className="text-gray-500">Client due: {formatAuDate(project.due_date)}</p><p className="text-gray-500">Editor due: {project.editor_due_at ? formatPerthDateTime(project.editor_due_at) : <span className="text-gray-400 italic">not set</span>}</p>{project.packages?.length > 0 && <p className="text-gray-500">Packages: {project.packages.join(', ')}</p>}<div className="flex justify-between mt-3 mb-1"><span className="font-medium text-gray-600">People</span><button onClick={() => setModal({ type: 'people', project })} className="text-purple-600 text-xs">Edit</button></div>{(project.assignments || []).length ? db.WORK_ROLES.map(r => { const names = (project.assignments || []).filter(a => a.work_role === r.id).map(a => workerName(a.user_id)); return names.length ? <p key={r.id} className="text-gray-500 text-xs">{r.label}: {names.join(', ')}</p> : null; }) : <p className="text-gray-400 text-xs italic">Nobody assigned</p>}</div>
                          <div><div className="flex justify-between mb-2"><span className="font-medium text-gray-600">Revisions</span><button onClick={() => setModal({ type: 'addRevision', project, serviceTypes })} className="text-purple-600 text-xs">+ Add</button></div>{project.revisions?.map(r => <div key={r.id} className="flex items-center gap-1 mb-1"><p className="text-xs flex-1"><span className="text-purple-600">{r.type}:</span> {r.note}</p><button onClick={() => setModal({ type: 'editRevision', project, revision: r, serviceTypes })} className="text-xs hover:bg-gray-200 p-1 rounded">✏️</button></div>)}{!project.revisions?.length && <p className="text-gray-400 text-xs italic">None</p>}</div>
                          <div><div className="flex justify-between mb-2"><span className="font-medium text-gray-600">Client{client ? `: ${client.name}` : ''}</span>{client && <button onClick={() => setModal({ type: 'client', client })} className="text-purple-600 text-xs">Edit client</button>}</div>{client ? <div className="text-xs text-gray-500 space-y-1">{client.phone && <p>📞 {client.phone}</p>}<p>Files go to: {projectRecipients([client, getClient(project.second_client_id)]).join(', ')}</p>{client.notes ? <p className="whitespace-pre-wrap">{client.notes}</p> : <p className="italic text-gray-400">No notes</p>}{client.assets?.length > 0 && <div className="pt-1">{client.assets.map(a => <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className="block truncate text-purple-700 hover:underline">{clientFileKindLabel(a.asset_type).split(' ')[0]} {a.name}</a>)}</div>}</div> : <p className="text-xs text-gray-400 italic">No client</p>}</div>
                        </div>
                        <ProjectBrief project={project} client={client} onEdit={() => setModal({ type: 'brief', project })} />
                        <div className="p-3 sm:p-4 border-t bg-blue-50"><div className="flex justify-between items-center mb-3"><h4 className="font-medium text-sm">🎬 Editor Tasks</h4><button onClick={() => setModal({ type: 'addTask', project })} className="text-purple-600 text-xs font-medium">+ Add task</button></div><div className="space-y-2">{editorTasks.map(t => <div key={t.id} className="flex items-center gap-2 p-2 bg-white rounded-lg border"><label className="flex items-center gap-3 flex-1 cursor-pointer"><input type="checkbox" checked={t.completed} onChange={() => toggleTask(project.id, t.id, t.completed)} className="w-4 h-4" /><span className={t.completed ? 'line-through text-gray-400' : ''}>{t.text}</span></label><button title="Delete task" onClick={() => setModal({ type: 'deleteTask', project, task: t })} className="text-gray-400 hover:text-red-500 text-sm px-1">🗑️</button></div>)}{!editorTasks.length && <p className="text-gray-400 text-xs italic">No editor tasks</p>}</div></div>
                        <div className="p-3 sm:p-4 border-t bg-purple-50">
                          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mb-3">
                            <h4 className="font-medium text-sm">📧 Submit to Client</h4>
                            <div className="flex gap-2">
                              {clientTasks.some(t => t.sent) && <button onClick={() => setModal({ type: 'resend', project, client })} className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs">🔄 Resend All</button>}
                              {readyToSend.length > 0 && <button onClick={() => setModal({ type: 'sendToClient', project, tasks: readyToSend, client })} className="bg-green-600 text-white px-3 py-1.5 rounded-lg text-xs">📤 Send {readyToSend.length} File{readyToSend.length > 1 ? 's' : ''}</button>}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{clientTasks.map(t => {
                            const label = t.text.replace('Submit ', '').replace(' to client', '');
                            const uploadKey = `${project.id}-${t.id}`;
                            const progress = uploadProgress[uploadKey];
                            return (<div key={t.id} className={`p-3 rounded-lg border-2 ${t.sent ? 'bg-green-50 border-green-300' : t.file_url ? 'bg-yellow-50 border-yellow-300' : 'bg-white border-gray-200'}`}>
                              <div className="flex justify-between items-center gap-2 mb-2"><span className="font-medium text-sm flex-1">{label}</span>{t.sent && <span className="text-green-600 text-xs">✓ Sent</span>}{t.file_url && t.file_url !== 'uploading' && !t.sent && <span className="text-yellow-600 text-xs">Ready</span>}{t.file_url === 'uploading' && <span className="text-blue-600 text-xs">Uploading...</span>}{t.file_url !== 'uploading' && <button title="Delete task" onClick={() => setModal({ type: 'deleteTask', project, task: t })} className="text-gray-400 hover:text-red-500 text-sm">🗑️</button>}</div>
                              {t.sent ? (
                                <div>
                                  <p className="text-sm text-green-600 mb-2">📎 {t.file_name}</p>
                                  <a href={t.file_url} target="_blank" rel="noopener noreferrer" download className="text-xs text-purple-600 hover:underline">📥 Download</a>
                                </div>
                              ) : t.file_url ? (
                                <div>
                                  <p className="text-sm text-yellow-700 mb-1">📎 {t.file_name}</p>
                                  {t.file_url !== 'uploading' && (
                                    <div className="flex gap-2">
                                      <a href={t.file_url} target="_blank" rel="noopener noreferrer" download className="text-xs text-purple-600 hover:underline">📥 Download</a>
                                      <button onClick={() => removeFile(project.id, t.id, t.file_url)} className="text-xs text-red-500">Remove</button>
                                    </div>
                                  )}
                                  {progress && (
                                    <div className="mt-2">
                                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                                        <div className="h-full bg-purple-600 transition-all" style={{ width: `${progress.progress}%` }} />
                                      </div>
                                      <div className="flex justify-between text-xs text-gray-500 mt-1">
                                        <span>{progress.progress}% {progress.totalFiles > 1 ? `(${progress.currentFile}/${progress.totalFiles})` : ''}</span>
                                        <span>{progress.speed > 0 ? `${(progress.speed / 1024 / 1024).toFixed(1)} MB/s` : ''}</span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div 
                                  className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center cursor-pointer hover:bg-gray-50 hover:border-purple-400 transition-colors"
                                  onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-purple-500', 'bg-purple-50'); }}
                                  onDragLeave={e => { e.preventDefault(); e.currentTarget.classList.remove('border-purple-500', 'bg-purple-50'); }}
                                  onDrop={e => { 
                                    e.preventDefault(); 
                                    e.currentTarget.classList.remove('border-purple-500', 'bg-purple-50');
                                    if (e.dataTransfer.files?.length) handleFileUpload(project.id, t.id, e.dataTransfer.files);
                                  }}
                                  onClick={() => document.getElementById(`file-${t.id}`).click()}
                                >
                                  <p className="text-gray-400 text-sm">📁 Drop files or click to upload</p>
                                  <p className="text-gray-300 text-xs">Multiple files allowed</p>
                                  <input id={`file-${t.id}`} type="file" multiple className="hidden" onChange={e => e.target.files?.length && handleFileUpload(project.id, t.id, e.target.files)} />
                                </div>
                              )}
                            </div>);
                          })}</div>
                          {!clientTasks.length && <p className="text-gray-400 text-xs italic">No client tasks. Use "+ Add task" above to add one.</p>}
                        </div>
                        <div className="p-3 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
                          {project.manually_completed
                            ? <button onClick={() => setManuallyCompleted(project, false)} className="text-xs text-gray-600 border rounded-lg px-3 py-1.5 bg-white">↩️ Undo "mark completed"</button>
                            : project.status !== 'completed'
                              ? <button onClick={() => { if (confirm(`Mark "${project.name}" as completed? Any unticked tasks stay as they are.`)) setManuallyCompleted(project, true); }} className="text-xs text-green-700 border border-green-300 rounded-lg px-3 py-1.5 bg-white">✅ Mark completed</button>
                              : <span />}
                          <button onClick={() => setModal({ type: 'deleteProject', project })} className="text-xs text-red-500">🗑️ Delete Project</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filtered.length === 0 && <div className="text-center py-12 text-gray-400"><p className="text-4xl mb-2">📁</p><p>No projects yet</p><button onClick={() => setModal({ type: 'addProject' })} className="text-purple-600 mt-2">Create your first project</button></div>}
            </div>
          </>
        )}
        {tab === 'chat' && <div className="flex-1 flex items-center justify-center text-gray-400"><div className="text-center"><p className="text-4xl mb-2">💬</p><p>Chat coming soon</p></div></div>}
        {tab === 'team' && <Team currentUserId={currentUserId} setSidebarOpen={setSidebarOpen} />}
        {tab === 'emails' && <Emails projects={projects} clients={clients} workers={workers} setSidebarOpen={setSidebarOpen} />}
        {tab === 'database' && <Database packages={packages} setPackages={setPackages} clients={clients} setClients={setClients} services={services} setServices={setServices} setSidebarOpen={setSidebarOpen} refreshData={refreshData} />}
      </main>

      {modal?.type === 'addProject' && <AddProjectModal clients={clients} services={services} packages={packages} workers={workers} onClose={() => setModal(null)} onCreate={async (p, t, a) => { await createProject(p, t, a); setModal(null); }} />}
      {modal?.type === 'editProject' && <EditProjectModal project={modal.project} clients={clients} services={services} packages={packages} onClose={() => setModal(null)} onSave={async (u) => { await updateProject(modal.project.id, u); setModal(null); }} />}
      {modal?.type === 'people' && <PeopleModal project={modal.project} workers={workers} onClose={() => setModal(null)} onSave={async (list) => { await saveAssignments(modal.project.id, list); setModal(null); }} />}
      {modal?.type === 'brief' && (() => { const live = projects.find(p => p.id === modal.project.id) || modal.project; return <BriefModal project={live} onClose={() => setModal(null)} onSave={async (u) => { await updateProject(live.id, u); setModal(null); }} onAddFiles={(files, section) => addBriefFiles(live, files, section)} onRemoveFile={f => removeBriefFile(live, f)} />; })()}
      {modal?.type === 'addRevision' && <AddRevisionModal serviceTypes={modal.serviceTypes} onClose={() => setModal(null)} onSave={async (d) => { await addRevision(modal.project.id, d); setModal(null); }} />}
      {modal?.type === 'editRevision' && <EditRevisionModal revision={modal.revision} serviceTypes={modal.serviceTypes} onClose={() => setModal(null)} onSave={async (d) => { await updateRevision(modal.revision.id, d); setModal(null); }} onDelete={async () => { await deleteRevision(modal.revision.id); setModal(null); }} />}
      {modal?.type === 'client' && <ClientModal client={clients.find(c => c.id === modal.client.id) || modal.client} setClients={setClients} onClose={() => setModal(null)} onSave={async (u) => { await saveClient(modal.client.id, u); setModal(null); }} />}
      {modal?.type === 'deleteProject' && <DeleteProjectModal project={modal.project} onClose={() => setModal(null)} onDelete={async () => { await deleteProject(modal.project.id); setModal(null); }} />}
      {modal?.type === 'sendToClient' && <SendToClientModal project={modal.project} tasks={modal.tasks} client={modal.client} recipients={projectRecipients([modal.client, getClient(modal.project.second_client_id)])} onClose={() => setModal(null)} onSend={async (ids, message) => sendToClient(modal.project, ids, modal.client, message)} />}
      {modal?.type === 'resend' && <SendToClientModal resend project={modal.project} tasks={modal.project.tasks.filter(t => t.is_client_task && t.sent && t.file_url)} client={modal.client} recipients={projectRecipients([modal.client, getClient(modal.project.second_client_id)])} onClose={() => setModal(null)} onSend={async (_ids, message) => resendToClient(modal.project, modal.client, message)} />}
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
function PeoplePicker({ workers, value, onChange }) {
  const pick = (role, userId) => onChange([...value.filter(a => a.work_role !== role), ...(userId ? [{ user_id: userId, work_role: role }] : [])]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {db.WORK_ROLES.map(r => {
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

function AddProjectModal({ clients, services, packages, workers, onClose, onCreate }) {
  const today = perthParts(new Date().toISOString()).date;
  const [form, setForm] = useState({ name: '', client_id: '', second_client_id: '', shoot_date: today, due_date: '', editor_due_at: null, selectedPackages: [], selectedServices: [], people: [] });
  const allServices = servicesFor(form.selectedPackages, form.selectedServices, packages);
  const hasSitePlan = allServices.some(sn => services.find(s => s.name === sn)?.tasks.some(t => t.toLowerCase().includes('site plan')));
  const previewTasks = allServices.flatMap(sn => services.find(s => s.name === sn)?.tasks || []);
  const filteredTasks = hasSitePlan ? previewTasks.filter(t => !(t.toLowerCase().includes('floor plan') && t.toLowerCase().includes('client'))) : previewTasks;
  const create = () => {
    if (!form.name || !form.client_id || !form.due_date || !allServices.length) { alert('Fill in the name, client, client due date and at least one package or service'); return; }
    if (form.second_client_id && form.second_client_id === form.client_id) { alert('The second client is the same as the main client'); return; }
    const serviceTypes = [...new Set(filteredTasks.map(t => { const m = t.match(/Submit (.+?) to (editor|client)/i); return m ? m[1] : null; }).filter(Boolean))];
    const tasks = filteredTasks.map(tt => ({ text: tt, is_editor_task: tt.toLowerCase().includes('editor'), is_client_task: tt.toLowerCase().includes('client') }));
    onCreate({ name: form.name, client_id: form.client_id, second_client_id: form.second_client_id || null, shoot_date: form.shoot_date || today, due_date: form.due_date, editor_due_at: form.editor_due_at, packages: form.selectedPackages, services: allServices, service_types: serviceTypes }, tasks, form.people);
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">New Project</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
      <div><label className="block text-sm font-medium mb-1">Project Name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div><label className="block text-sm font-medium mb-1">Client (billed)</label><select value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} className="w-full border rounded-lg px-3 py-2"><option value="">Select...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{form.client_id && (() => { const c = clients.find(x => x.id === form.client_id); return c && <p className="text-xs text-gray-500 mt-1">{c.price_tier === 'old' ? 'Old' : 'New'} prices · files go to {deliveryEmails(c).join(', ')}</p>; })()}</div>
        <div><label className="block text-sm font-medium mb-1">Second client <span className="text-gray-400 font-normal">(optional)</span></label><select value={form.second_client_id} onChange={e => setForm({ ...form, second_client_id: e.target.value })} className="w-full border rounded-lg px-3 py-2"><option value="">None</option>{clients.filter(c => c.id !== form.client_id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div><label className="block text-sm font-medium mb-1">Shoot date</label><AuDateInput value={form.shoot_date} onChange={v => setForm(f => ({ ...f, shoot_date: v }))} /></div>
        <div><label className="block text-sm font-medium mb-1">Client due</label><AuDateInput value={form.due_date} onChange={v => setForm(f => ({ ...f, due_date: v }))} /></div>
        <div className="sm:col-span-2"><label className="block text-sm font-medium mb-1">Editor due <span className="text-gray-400 font-normal">(date + time)</span></label><EditorDueInput value={form.editor_due_at} onChange={v => setForm(f => ({ ...f, editor_due_at: v }))} /></div>
      </div>
      <PackagePicker packages={packages} value={form.selectedPackages} onChange={v => setForm(f => ({ ...f, selectedPackages: v }))} />
      <div><label className="block text-sm font-medium mb-2">{packages.length ? 'Extra services' : 'Services'}</label><div className="grid grid-cols-2 gap-2">{services.map(s => { const inPackage = servicesFor(form.selectedPackages, [], packages).includes(s.name); return <label key={s.id} className={`flex items-center gap-2 p-2 rounded-lg border-2 cursor-pointer ${form.selectedServices.includes(s.name) || inPackage ? 'border-purple-400 bg-purple-50' : 'border-gray-200'}`}><input type="checkbox" disabled={inPackage} checked={inPackage || form.selectedServices.includes(s.name)} onChange={e => setForm({ ...form, selectedServices: e.target.checked ? [...form.selectedServices, s.name] : form.selectedServices.filter(x => x !== s.name) })} className="w-4 h-4" /><span className="text-sm">{s.name}{inPackage && <span className="text-xs text-gray-400"> (in package)</span>}</span></label>; })}</div></div>
      <div><label className="block text-sm font-medium mb-2">People</label><PeoplePicker workers={workers} value={form.people} onChange={v => setForm(f => ({ ...f, people: v }))} /></div>
      {filteredTasks.length > 0 && <div className="bg-blue-50 border border-blue-200 rounded-lg p-3"><p className="text-sm font-medium text-blue-800 mb-2">📋 This will create:</p><ul className="text-xs text-blue-700 space-y-1 max-h-40 overflow-auto">{filteredTasks.map((t, i) => <li key={i}>• {t}</li>)}</ul>{hasSitePlan && <p className="text-xs text-orange-600 mt-2">ℹ️ Floor Plan client upload removed (Site Plan replaces it)</p>}</div>}
      <button onClick={create} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Create Project</button>
    </div></div></div>
  );
}

function EditProjectModal({ project, clients, services, packages, onClose, onSave }) {
  const [form, setForm] = useState({
    name: project.name,
    due_date: project.due_date,
    shoot_date: project.shoot_date,
    editor_due_at: project.editor_due_at,
    client_id: project.client_id,
    second_client_id: project.second_client_id || '',
    packages: project.packages || [],
    services: project.services || []
  });
  const save = () => {
    if (form.second_client_id && form.second_client_id === form.client_id) { alert('The second client is the same as the main client'); return; }
    onSave({ ...form, second_client_id: form.second_client_id || null });
  };
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Edit Project</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
    <div><label className="block text-sm font-medium mb-1">Name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div>
    <div className="grid grid-cols-2 gap-3">
      <div><label className="block text-sm font-medium mb-1">Shoot date</label><AuDateInput value={form.shoot_date} onChange={v => setForm(f => ({ ...f, shoot_date: v }))} /></div>
      <div><label className="block text-sm font-medium mb-1">Client due</label><AuDateInput value={form.due_date} onChange={v => setForm(f => ({ ...f, due_date: v }))} /></div>
    </div>
    <div><label className="block text-sm font-medium mb-1">Editor due (date + time)</label><EditorDueInput value={form.editor_due_at} onChange={v => setForm(f => ({ ...f, editor_due_at: v }))} />{form.editor_due_at && <button type="button" onClick={() => setForm(f => ({ ...f, editor_due_at: null }))} className="text-xs text-gray-500 mt-1 underline">Clear editor due</button>}</div>
    <div><label className="block text-sm font-medium mb-1">Client (billed)</label><select value={form.client_id || ''} onChange={e => setForm({ ...form, client_id: e.target.value || null })} className={`w-full border rounded-lg px-3 py-2 ${!form.client_id ? 'border-red-300 bg-red-50' : ''}`}><option value="">Select client...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{!form.client_id && <p className="text-xs text-red-500 mt-1">⚠️ Please assign a client</p>}</div>
    <div><label className="block text-sm font-medium mb-1">Second client <span className="text-gray-400 font-normal">(optional, also gets the files)</span></label><select value={form.second_client_id} onChange={e => setForm({ ...form, second_client_id: e.target.value })} className="w-full border rounded-lg px-3 py-2"><option value="">None</option>{clients.filter(c => c.id !== form.client_id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
    <PackagePicker packages={packages} value={form.packages} onChange={v => setForm(f => ({ ...f, packages: v }))} />
    <div><label className="block text-sm font-medium mb-2">Services</label><div className="grid grid-cols-2 gap-2 max-h-40 overflow-auto">{services.map(s => <label key={s.id} className={`flex items-center gap-2 p-2 rounded-lg border-2 cursor-pointer text-sm ${form.services.includes(s.name) ? 'border-purple-400 bg-purple-50' : 'border-gray-200'}`}><input type="checkbox" checked={form.services.includes(s.name)} onChange={e => setForm({ ...form, services: e.target.checked ? [...form.services, s.name] : form.services.filter(x => x !== s.name) })} className="w-4 h-4" /><span>{s.name}</span></label>)}</div><p className="text-xs text-gray-400 mt-1">To add a service's tasks, use "+ Add task" on the project</p></div>
    <button onClick={save} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Save</button>
  </div></div></div>;
}

function PeopleModal({ project, workers, onClose, onSave }) {
  const [people, setPeople] = useState((project.assignments || []).map(a => ({ user_id: a.user_id, work_role: a.work_role })));
  const [busy, setBusy] = useState(false);
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">People on {project.name}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
    <PeoplePicker workers={workers} value={people} onChange={setPeople} />
    <p className="text-xs text-gray-400">Add people (and the jobs they do) on the Team page.</p>
    <button disabled={busy} onClick={async () => { setBusy(true); await onSave(people); }} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium disabled:opacity-50">{busy ? 'Saving...' : 'Save'}</button>
  </div></div></div>;
}

// Does this project include a floor plan or site plan?
const needsFloorPlan = (project) => [...(project.services || []), ...(project.tasks || []).map(t => t.text)].some(x => /floor ?plan|site ?plan/i.test(x || ''));
const BRIEF_SECTIONS = [
  { id: 'music', label: '🎵 Music', field: 'brief_music', placeholder: 'Track name or link, mood. Or attach the track.' },
  { id: 'notes', label: '📝 Notes', field: 'brief_notes', placeholder: 'Anything the shooter or editors need to know' },
  { id: 'floor_plan', label: '📐 Floor plan', field: 'brief_floor_plan', placeholder: 'e.g. Label the alfresco, leave out the shed. Attach building plans, scans or sketches.' }
];
const briefSections = (project) => BRIEF_SECTIONS.filter(s => s.id !== 'floor_plan' || needsFloorPlan(project) || project.brief_floor_plan);
const sectionFiles = (project, id) => (project.brief_attachments || []).filter(a => (a.section || 'notes') === id);

function FileChips({ files, onRemove }) {
  if (!files.length) return null;
  return <div className="flex flex-wrap gap-1.5 mt-1">{files.map(f => <span key={f.url} className="inline-flex items-center gap-1 bg-white border rounded-full px-2 py-0.5 text-xs max-w-full"><a href={f.url} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline truncate">📎 {f.name}</a>{onRemove && <button title="Remove" onClick={() => { if (confirm(`Remove ${f.name}?`)) onRemove(f); }} className="text-gray-400 hover:text-red-500">&times;</button>}</span>)}</div>;
}

// The brief on the project card: read-only summary
function ProjectBrief({ project, client, onEdit }) {
  const sections = briefSections(project);
  const filled = sections.filter(s => project[s.field] || sectionFiles(project, s.id).length);
  const template = (client?.assets || []).filter(a => a.asset_type === 'floor_plan_template');
  return (
    <div className="p-3 sm:p-4 border-t bg-amber-50 text-sm">
      <div className="flex justify-between items-center mb-2"><h4 className="font-medium">Brief</h4><button onClick={onEdit} className="text-purple-600 text-xs font-medium">{filled.length ? 'Edit brief' : '+ Add brief'}</button></div>
      {!filled.length ? <p className="text-gray-400 text-xs italic">No brief yet</p> : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-gray-700">
          {filled.map(s => <div key={s.id} className="min-w-0"><p className="font-medium text-gray-500">{s.label}</p>{project[s.field] && <p className="whitespace-pre-wrap">{project[s.field]}</p>}<FileChips files={sectionFiles(project, s.id)} /></div>)}
        </div>
      )}
      {needsFloorPlan(project) && <p className="text-xs text-gray-500 mt-2">📐 Client floor plan template: {template.length ? template.map(t => <a key={t.id} href={t.url} target="_blank" rel="noopener noreferrer" className="text-purple-700 hover:underline mr-2">{t.name}</a>) : <span className="italic">none on file (add it on the client)</span>}</p>}
    </div>
  );
}

function BriefModal({ project, onClose, onSave, onAddFiles, onRemoveFile }) {
  const sections = briefSections(project);
  const [form, setForm] = useState({ editor_due_at: project.editor_due_at, brief_music: project.brief_music || '', brief_notes: project.brief_notes || '', brief_floor_plan: project.brief_floor_plan || '' });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(null);
  const save = async () => {
    setBusy(true);
    const updates = { editor_due_at: form.editor_due_at };
    sections.forEach(s => { updates[s.field] = form[s.field].trim() || null; });
    await onSave(updates);
  };
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Brief: {project.name}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4">
    <div><label className="block text-sm font-medium mb-1">Editor due (date + time)</label><EditorDueInput value={form.editor_due_at} onChange={v => setForm(f => ({ ...f, editor_due_at: v }))} /></div>
    {sections.map(s => {
      const inputId = `brief-${project.id}-${s.id}`;
      return (
        <div key={s.id}>
          <div className="flex justify-between items-end mb-1"><label className="block text-sm font-medium">{s.label}</label><button type="button" disabled={!!uploading} onClick={() => document.getElementById(inputId).click()} className="text-xs text-purple-600 disabled:opacity-50">{uploading === s.id ? 'Uploading...' : '+ Attach files'}</button><input id={inputId} type="file" multiple className="hidden" onChange={async e => { const list = e.target.files; if (!list?.length) return; setUploading(s.id); await onAddFiles(list, s.id); setUploading(null); e.target.value = ''; }} /></div>
          <textarea value={form[s.field]} onChange={e => setForm({ ...form, [s.field]: e.target.value })} rows={s.id === 'notes' ? 4 : 2} placeholder={s.placeholder} className="w-full border rounded-lg px-3 py-2 text-sm" />
          <FileChips files={sectionFiles(project, s.id)} onRemove={onRemoveFile} />
        </div>
      );
    })}
    {!sections.some(s => s.id === 'floor_plan') && <p className="text-xs text-gray-400">Floor plan instructions appear here when the project includes a floor plan or site plan.</p>}
    <p className="text-xs text-gray-400">Attached files save straight away. Press Save for the text and editor due.</p>
    <button disabled={busy} onClick={save} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium disabled:opacity-50">{busy ? 'Saving...' : 'Save'}</button>
  </div></div></div>;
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
      tasks = serviceTasks.map(toTask);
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
  const preview = mode === 'service' ? serviceTasks : custom.text.trim() ? (custom.kind === 'both' ? [`Submit ${custom.text.trim()} to editor`, `Submit ${custom.text.trim()} to client`] : [`Submit ${custom.text.trim()} to ${custom.kind}`]) : [];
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
