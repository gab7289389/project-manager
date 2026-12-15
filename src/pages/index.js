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
  const [portal, setPortal] = useState('admin');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [clients, setClients] = useState([]);
  const [services, setServices] = useState([]);
  const [editors, setEditors] = useState([]);
  const [projects, setProjects] = useState([]);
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
      setLoading(true);
      const [c, s, e, p] = await Promise.all([db.getClients(), db.getServices(), db.getEditors(), db.getProjects()]);
      setClients(c || []); setServices(s || []); setEditors(e || []);
      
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
        <span className="text-gray-400 hidden sm:inline">Portal:</span>
        <div className="flex gap-1 sm:gap-2">
          {['admin', 'editor', 'client'].map(p => (
            <button key={p} onClick={() => setPortal(p)} className={`px-2 sm:px-3 py-1 rounded text-xs sm:text-sm capitalize ${portal === p ? (p === 'admin' ? 'bg-purple-600' : p === 'editor' ? 'bg-blue-600' : 'bg-green-600') : 'bg-gray-700'}`}>
              {p === 'admin' ? '👤' : p === 'editor' ? '🎬' : '🏠'} {p}
            </button>
          ))}
        </div>
        <button onClick={handleLogout} className="text-gray-400 hover:text-white text-xs">🚪 Logout</button>
      </div>
      <div className="flex-1 overflow-hidden">
        {portal === 'admin' ? <AdminPortal currentUserId={member.user_id} clients={clients} setClients={setClients} services={services} setServices={setServices} editors={editors} setEditors={setEditors} projects={projects} setProjects={setProjects} sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} refreshData={loadAllData} /> : <Placeholder type={portal} />}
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

function Placeholder({ type }) {
  const cfg = { editor: { icon: '🎬' }, client: { icon: '🏠' } }[type];
  return <div className="h-full flex items-center justify-center bg-gray-50"><div className="text-center text-gray-400"><p className="text-6xl mb-4">{cfg.icon}</p><p className="text-xl font-medium capitalize">{type} Portal</p><p className="text-sm mt-2">Coming soon</p></div></div>;
}

function AdminPortal({ currentUserId, clients, setClients, services, setServices, editors, setEditors, projects, setProjects, sidebarOpen, setSidebarOpen, refreshData }) {
  const [tab, setTab] = useState('projects');
  const [clientFilter, setClientFilter] = useState('all');
  const [expanded, setExpanded] = useState(null);
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const [uploadProgress, setUploadProgress] = useState({});
  const [creatingProject, setCreatingProject] = useState(false);

  const getClient = id => clients.find(c => c.id === id);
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
    
    // Gather all emails (primary + additional)
    const allEmails = [client.email, ...(client.additional_emails || [])].filter(Boolean);
    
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
        body: JSON.stringify({ to: allEmails, projectName: project.name, clientName: client.name, magicLinkToken: magicLink.token, expiresAt: magicLink.expires_at, files, pendingFiles, previouslySentFiles, message, isRevision: project.tasks.some(t => taskIds.includes(t.id) && t.revision_id) }) 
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
        notify('revision_sent', { projectName: project.name, clientName: client.name, clientEmail: allEmails.join(', '), files: revisionFiles, message });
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
    
    // Gather all emails (primary + additional)
    const allEmails = [client.email, ...(client.additional_emails || [])].filter(Boolean);
    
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
      
      const res = await db.authFetch('/api/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: allEmails, projectName: project.name, clientName: client.name, magicLinkToken: magicLink.token, expiresAt: magicLink.expires_at, files, pendingFiles, previouslySentFiles: [], isResend: true, message }) });
      
      const resData = await res.json();
      
      if (!res.ok) {
        const errorMsg = resData.error || 'Email failed to send';
        const errorType = resData.errorType || 'unknown';
        throw new Error(`${errorMsg} (${errorType})`);
      }
      
      // Tell us straight away that a resend went out (delivery receipt still comes via the webhook)
      notify('resend_sent', { projectName: project.name, clientName: client.name, clientEmail: allEmails.join(', '), files: fileNames, message });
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

  // Optimistic client notes update
  const updateClientNotes = async (clientId, notes) => {
    setClients(prev => prev.map(c => c.id === clientId ? { ...c, notes } : c));
    try { await db.updateClient(clientId, { notes }); } catch (e) { console.error(e); await refreshData(); }
  };

  // Optimistic project update
  const updateProject = async (projectId, updates) => {
    // Keep the attached client in step when the client is changed
    const extra = 'client_id' in updates ? { client: clients.find(c => c.id === updates.client_id) || null } : {};
    setProjects(prev => prev.map(p => p.id === projectId ? { ...p, ...updates, ...extra } : p));
    try { await db.updateProject(projectId, updates); } catch (e) { console.error(e); await refreshData(); }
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
  const createProject = async (projectData, tasks) => {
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
      await db.createProject(projectData, tasks);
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
          {[{ id: 'projects', icon: '📁' }, { id: 'chat', icon: '💬' }, { id: 'database', icon: '🗄️' }, { id: 'team', icon: '👥' }].map(i => (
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
                        {project.status !== 'completed' && <span className={`text-xs px-2 py-0.5 rounded-full ${isOverdue(project.due_date, project.status) ? 'bg-red-500 text-white' : 'bg-gray-100'}`}>{formatDueDate(project.due_date)}</span>}
                        <span className={`${isExp ? 'rotate-180' : ''} transition-transform`}>▼</span>
                      </div>
                    </div>
                    {isExp && (
                      <div className="border-t">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3 sm:p-4 bg-gray-50 text-sm">
                          <div><div className="flex justify-between mb-2"><span className="font-medium text-gray-600">Details</span><button onClick={() => setModal({ type: 'editProject', project })} className="text-purple-600 text-xs">Edit</button></div><p className={isOrphaned ? 'text-red-500' : 'text-gray-500'}>Client: {client?.name || (isOrphaned ? '⚠️ Deleted - Please reassign' : 'None')}</p><p className="text-gray-500">Due: {formatAuDate(project.due_date)}</p></div>
                          <div><div className="flex justify-between mb-2"><span className="font-medium text-gray-600">Revisions</span><button onClick={() => setModal({ type: 'addRevision', project, serviceTypes })} className="text-purple-600 text-xs">+ Add</button></div>{project.revisions?.map(r => <div key={r.id} className="flex items-center gap-1 mb-1"><p className="text-xs flex-1"><span className="text-purple-600">{r.type}:</span> {r.note}</p><button onClick={() => setModal({ type: 'editRevision', project, revision: r, serviceTypes })} className="text-xs hover:bg-gray-200 p-1 rounded">✏️</button></div>)}{!project.revisions?.length && <p className="text-gray-400 text-xs italic">None</p>}</div>
                          <div><div className="flex justify-between mb-2"><span className="font-medium text-gray-600">Client Notes</span><button onClick={() => setModal({ type: 'editNotes', client })} className="text-purple-600 text-xs">Edit</button></div><p className="text-xs text-gray-500">{client?.notes || 'No notes'}</p></div>
                        </div>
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
        {tab === 'database' && <Database clients={clients} setClients={setClients} services={services} setServices={setServices} editors={editors} setEditors={setEditors} setSidebarOpen={setSidebarOpen} refreshData={refreshData} />}
      </main>

      {modal?.type === 'addProject' && <AddProjectModal clients={clients} services={services} onClose={() => setModal(null)} onCreate={async (p, t) => { await createProject(p, t); setModal(null); }} />}
      {modal?.type === 'editProject' && <EditProjectModal project={modal.project} clients={clients} services={services} onClose={() => setModal(null)} onSave={async (u) => { await updateProject(modal.project.id, u); setModal(null); }} />}
      {modal?.type === 'addRevision' && <AddRevisionModal serviceTypes={modal.serviceTypes} onClose={() => setModal(null)} onSave={async (d) => { await addRevision(modal.project.id, d); setModal(null); }} />}
      {modal?.type === 'editRevision' && <EditRevisionModal revision={modal.revision} serviceTypes={modal.serviceTypes} onClose={() => setModal(null)} onSave={async (d) => { await updateRevision(modal.revision.id, d); setModal(null); }} onDelete={async () => { await deleteRevision(modal.revision.id); setModal(null); }} />}
      {modal?.type === 'editNotes' && <EditNotesModal client={modal.client} onClose={() => setModal(null)} onSave={async (n) => { await updateClientNotes(modal.client.id, n); setModal(null); }} />}
      {modal?.type === 'deleteProject' && <DeleteProjectModal project={modal.project} onClose={() => setModal(null)} onDelete={async () => { await deleteProject(modal.project.id); setModal(null); }} />}
      {modal?.type === 'sendToClient' && <SendToClientModal project={modal.project} tasks={modal.tasks} client={modal.client} onClose={() => setModal(null)} onSend={async (ids, message) => sendToClient(modal.project, ids, modal.client, message)} />}
      {modal?.type === 'resend' && <SendToClientModal resend project={modal.project} tasks={modal.project.tasks.filter(t => t.is_client_task && t.sent && t.file_url)} client={modal.client} onClose={() => setModal(null)} onSend={async (_ids, message) => resendToClient(modal.project, modal.client, message)} />}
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

function Database({ clients, setClients, services, setServices, editors, setEditors, setSidebarOpen, refreshData }) {
  const [tab, setTab] = useState('clients');
  const [modal, setModal] = useState(null);
  
  const handleSave = async (type, item, isEdit) => {
    const tempId = 'temp-' + Date.now();
    try {
      if (type === 'clients') {
        if (isEdit) {
          setClients(prev => prev.map(c => c.id === item.id ? { ...c, ...item } : c));
          const { id, ...updates } = item;
          await db.updateClient(id, updates);
        } else {
          setClients(prev => [...prev, { ...item, id: tempId }]);
          await db.createNewClient(item);
          await refreshData();
        }
      } else if (type === 'services') {
        if (isEdit) {
          setServices(prev => prev.map(s => s.id === item.id ? { ...s, ...item } : s));
          const { id, ...updates } = item;
          await db.updateService(id, updates);
        } else {
          setServices(prev => [...prev, { ...item, id: tempId }]);
          await db.createService(item);
          await refreshData();
        }
      } else if (type === 'editors') {
        if (isEdit) {
          setEditors(prev => prev.map(e => e.id === item.id ? { ...e, ...item } : e));
          const { id, ...updates } = item;
          await db.updateEditor(id, updates);
        } else {
          setEditors(prev => [...prev, { ...item, id: tempId }]);
          await db.createEditor(item);
          await refreshData();
        }
      }
      setModal(null);
    } catch (e) { 
      console.error(e);
      alert('Error: ' + e.message); 
      await refreshData();
    }
  };
  
  const handleDelete = async (type, id) => {
    if (!confirm('Delete?')) return;
    try {
      if (type === 'clients') {
        setClients(prev => prev.filter(c => c.id !== id));
        await db.deleteClient(id);
      } else if (type === 'services') {
        setServices(prev => prev.filter(s => s.id !== id));
        await db.deleteService(id);
      } else if (type === 'editors') {
        setEditors(prev => prev.filter(e => e.id !== id));
        await db.deleteEditor(id);
      }
    } catch (e) { 
      console.error(e);
      alert('Error'); 
      await refreshData();
    }
  };
  
  const data = tab === 'clients' ? clients : tab === 'services' ? services : editors;
  return (
    <div className="flex-1 overflow-auto">
      <div className="bg-white border-b p-3 sm:p-4"><div className="flex items-center gap-2 mb-4"><button onClick={() => setSidebarOpen(true)} className="lg:hidden text-xl">☰</button><h1 className="text-lg font-bold">Database</h1></div><div className="flex gap-2">{['clients', 'services', 'editors'].map(t => <button key={t} onClick={() => setTab(t)} className={`px-3 py-2 rounded-lg text-sm capitalize ${tab === t ? 'bg-purple-600 text-white' : 'bg-gray-100'}`}>{t}</button>)}</div></div>
      <div className="p-3 sm:p-4"><div className="flex justify-end mb-4"><button onClick={() => setModal({ item: null })} className="bg-purple-600 text-white px-3 py-2 rounded-lg text-sm">+ Add</button></div><div className="space-y-2">{data.map(item => <div key={item.id} className="bg-white rounded-lg border p-3 flex justify-between items-start"><div className="flex-1 min-w-0"><p className="font-medium">{item.avatar || ''} {item.name}</p><p className="text-xs text-gray-500 truncate">{item.email || item.tasks?.join(', ')}</p>{item.notes && <p className="text-xs text-gray-400 mt-1">{item.notes}</p>}</div><div className="flex gap-2 flex-shrink-0"><button onClick={() => setModal({ item })} className="text-purple-600 text-sm">Edit</button><button onClick={() => handleDelete(tab, item.id)} className="text-red-600 text-sm">Delete</button></div></div>)}</div></div>
      {modal && <DatabaseModal tab={tab} item={modal.item} onClose={() => setModal(null)} onSave={(i) => handleSave(tab, modal.item ? { ...i, id: modal.item.id } : i, !!modal.item)} />}
    </div>
  );
}

function DatabaseModal({ tab, item, onClose, onSave }) {
  const [form, setForm] = useState(item || { name: '', email: '', notes: '', tasks: [], additional_emails: [] });
  const [additionalEmailInput, setAdditionalEmailInput] = useState('');
  
  const addAdditionalEmail = () => {
    const email = additionalEmailInput.trim();
    if (!email) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) { alert('Invalid email format'); return; }
    if (form.additional_emails?.includes(email) || email === form.email) { alert('Email already added'); return; }
    setForm({ ...form, additional_emails: [...(form.additional_emails || []), email] });
    setAdditionalEmailInput('');
  };
  
  const removeAdditionalEmail = (email) => {
    setForm({ ...form, additional_emails: form.additional_emails.filter(e => e !== email) });
  };
  
  const save = () => {
    if (!form.name?.trim()) { alert('Name required'); return; }
    if (tab !== 'services' && !form.email?.trim()) { alert('Email required'); return; }
    const tasks = typeof form.tasks === 'string' ? form.tasks.split(',').map(t => t.trim()).filter(Boolean) : form.tasks;
    
    // Build save object based on tab type
    if (tab === 'services') {
      onSave({ name: form.name, tasks });
    } else if (tab === 'editors') {
      onSave({ name: form.name, email: form.email, avatar: item?.avatar || '👤' });
    } else {
      // Clients - include additional_emails
      onSave({ name: form.name, email: form.email, notes: form.notes, additional_emails: form.additional_emails || [] });
    }
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">{item ? 'Edit' : 'Add'} {tab.slice(0,-1)}</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4"><div><label className="block text-sm font-medium mb-1">Name *</label><input value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div>{tab !== 'services' && <div><label className="block text-sm font-medium mb-1">Email *</label><input value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div>}{tab === 'clients' && <div><label className="block text-sm font-medium mb-1">Additional Emails</label><div className="flex gap-2 mb-2"><input value={additionalEmailInput} onChange={e => setAdditionalEmailInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addAdditionalEmail())} placeholder="marketing@company.com" className="flex-1 border rounded-lg px-3 py-2 text-sm" /><button type="button" onClick={addAdditionalEmail} className="px-3 py-2 bg-gray-100 rounded-lg text-sm hover:bg-gray-200">+ Add</button></div>{form.additional_emails?.length > 0 && <div className="flex flex-wrap gap-2">{form.additional_emails.map(email => <span key={email} className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2 py-1 rounded-full text-xs">{email}<button type="button" onClick={() => removeAdditionalEmail(email)} className="text-purple-500 hover:text-purple-700">&times;</button></span>)}</div>}</div>}{tab === 'clients' && <div><label className="block text-sm font-medium mb-1">Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} className="w-full border rounded-lg px-3 py-2" rows={2} /></div>}{tab === 'services' && <div><label className="block text-sm font-medium mb-1">Tasks * (comma separated)</label><textarea value={Array.isArray(form.tasks) ? form.tasks.join(', ') : form.tasks || ''} onChange={e => setForm({ ...form, tasks: e.target.value })} className="w-full border rounded-lg px-3 py-2" rows={3} /></div>}<button onClick={save} className="w-full bg-purple-600 text-white py-2 rounded-lg font-medium">Save</button></div></div></div>
  );
}

function AddProjectModal({ clients, services, onClose, onCreate }) {
  const [form, setForm] = useState({ name: '', client_id: '', due_date: '', selectedServices: [] });
  const hasSitePlan = form.selectedServices.some(sn => services.find(s => s.name === sn)?.tasks.some(t => t.toLowerCase().includes('site plan')));
  const previewTasks = form.selectedServices.flatMap(sn => services.find(s => s.name === sn)?.tasks || []);
  const filteredTasks = hasSitePlan ? previewTasks.filter(t => !(t.toLowerCase().includes('floor plan') && t.toLowerCase().includes('client'))) : previewTasks;
  const create = () => {
    if (!form.name || !form.client_id || !form.due_date || !form.selectedServices.length) { alert('Fill all fields'); return; }
    const serviceTypes = [...new Set(filteredTasks.map(t => { const m = t.match(/Submit (.+?) to (editor|client)/i); return m ? m[1] : null; }).filter(Boolean))];
    const tasks = filteredTasks.map(tt => ({ text: tt, is_editor_task: tt.toLowerCase().includes('editor'), is_client_task: tt.toLowerCase().includes('client') }));
    onCreate({ name: form.name, client_id: form.client_id, due_date: form.due_date, services: form.selectedServices, service_types: serviceTypes }, tasks);
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">New Project</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4"><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label className="block text-sm font-medium mb-1">Project Name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div><div><label className="block text-sm font-medium mb-1">Client</label><select value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} className="w-full border rounded-lg px-3 py-2"><option value="">Select...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></div><div><label className="block text-sm font-medium mb-1">Due Date</label><AuDateInput value={form.due_date} onChange={v => setForm(f => ({ ...f, due_date: v }))} /></div><div><label className="block text-sm font-medium mb-2">Services</label><div className="grid grid-cols-2 gap-2">{services.map(s => <label key={s.id} className={`flex items-center gap-2 p-2 rounded-lg border-2 cursor-pointer ${form.selectedServices.includes(s.name) ? 'border-purple-400 bg-purple-50' : 'border-gray-200'}`}><input type="checkbox" checked={form.selectedServices.includes(s.name)} onChange={e => setForm({ ...form, selectedServices: e.target.checked ? [...form.selectedServices, s.name] : form.selectedServices.filter(x => x !== s.name) })} className="w-4 h-4" /><span className="text-sm">{s.name}</span></label>)}</div></div>{filteredTasks.length > 0 && <div className="bg-blue-50 border border-blue-200 rounded-lg p-3"><p className="text-sm font-medium text-blue-800 mb-2">📋 This will create:</p><ul className="text-xs text-blue-700 space-y-1 max-h-40 overflow-auto">{filteredTasks.map((t, i) => <li key={i}>• {t}</li>)}</ul>{hasSitePlan && <p className="text-xs text-orange-600 mt-2">ℹ️ Floor Plan client upload removed (Site Plan replaces it)</p>}</div>}<button onClick={create} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Create Project</button></div></div></div>
  );
}

function EditProjectModal({ project, clients, services, onClose, onSave }) {
  const [form, setForm] = useState({ 
    name: project.name, 
    due_date: project.due_date, 
    client_id: project.client_id,
    services: project.services || []
  });
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-auto"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Edit Project</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4"><div><label className="block text-sm font-medium mb-1">Name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2" /></div><div><label className="block text-sm font-medium mb-1">Due Date</label><AuDateInput value={form.due_date} onChange={v => setForm(f => ({ ...f, due_date: v }))} /></div><div><label className="block text-sm font-medium mb-1">Client</label><select value={form.client_id || ''} onChange={e => setForm({ ...form, client_id: e.target.value || null })} className={`w-full border rounded-lg px-3 py-2 ${!form.client_id ? 'border-red-300 bg-red-50' : ''}`}><option value="">Select client...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{!form.client_id && <p className="text-xs text-red-500 mt-1">⚠️ Please assign a client</p>}</div><div><label className="block text-sm font-medium mb-2">Services</label><div className="grid grid-cols-2 gap-2 max-h-40 overflow-auto">{services.map(s => <label key={s.id} className={`flex items-center gap-2 p-2 rounded-lg border-2 cursor-pointer text-sm ${form.services.includes(s.name) ? 'border-purple-400 bg-purple-50' : 'border-gray-200'}`}><input type="checkbox" checked={form.services.includes(s.name)} onChange={e => setForm({ ...form, services: e.target.checked ? [...form.services, s.name] : form.services.filter(x => x !== s.name) })} className="w-4 h-4" /><span>{s.name}</span></label>)}</div><p className="text-xs text-gray-400 mt-1">To add a service's tasks, use "+ Add task" on the project</p></div><button onClick={() => onSave(form)} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Save</button></div></div></div>;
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

function EditNotesModal({ client, onClose, onSave }) {
  const [notes, setNotes] = useState(client?.notes || '');
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b flex justify-between"><h2 className="text-lg font-bold">Edit Client Notes</h2><button onClick={onClose} className="text-2xl text-gray-400">&times;</button></div><div className="p-4 space-y-4"><p className="text-sm text-gray-500">Client: {client?.name}</p><textarea value={notes} onChange={e => setNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2" rows={4} /><button onClick={() => onSave(notes)} className="w-full bg-purple-600 text-white py-3 rounded-lg font-medium">Save</button></div></div></div>;
}

function DeleteProjectModal({ project, onClose, onDelete }) {
  const [confirm, setConfirm] = useState('');
  return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full"><div className="p-4 border-b bg-red-50"><h2 className="text-lg font-bold text-red-700">⚠️ Delete Project</h2></div><div className="p-4 space-y-4"><div className="bg-red-100 border border-red-300 rounded-lg p-3 text-sm text-red-800"><p className="font-bold mb-2">Permanently delete:</p><p>• "{project.name}"</p><p>• {project.tasks?.length || 0} tasks</p><p>• All uploaded files</p></div><div><label className="block text-sm mb-1">Type "DELETE" to confirm:</label><input value={confirm} onChange={e => setConfirm(e.target.value)} className="w-full border border-red-300 rounded-lg px-3 py-2" /></div><div className="flex gap-3"><button onClick={onClose} className="flex-1 border py-2 rounded-lg">Cancel</button><button onClick={onDelete} disabled={confirm !== 'DELETE'} className="flex-1 bg-red-600 text-white py-2 rounded-lg disabled:opacity-50">Delete</button></div></div></div></div>;
}

function SendToClientModal({ project, tasks, client, onClose, onSend, resend = false }) {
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
  const allEmails = [client?.email, ...(client?.additional_emails || [])].filter(Boolean);
  if (sent) return <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-md w-full p-8 text-center"><p className="text-6xl mb-4">✅</p><p className="text-xl font-bold text-green-700">Email Sent!</p><p className="text-gray-500">{resend ? 'New download link' : 'Download link'} sent to {allEmails.join(', ')}</p><button onClick={onClose} className="mt-4 bg-purple-600 text-white px-6 py-2 rounded-lg">Done</button></div></div>;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-auto">
      <div className={`p-4 border-b ${resend ? 'bg-blue-50' : 'bg-green-50'}`}><h2 className={`text-lg font-bold ${resend ? 'text-blue-700' : 'text-green-700'}`}>{resend ? '🔄 Resend all files' : '📤 Send to Client'}</h2></div>
      <div className="p-4 space-y-4">
        <div className="bg-gray-50 rounded-lg p-3 text-sm"><p><strong>Project:</strong> {project.name}</p><p><strong>To:</strong> {client?.email}{client?.additional_emails?.length > 0 && <span className="text-gray-500"> + {client.additional_emails.length} more</span>}</p>{client?.additional_emails?.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{client.additional_emails.map(e => <span key={e} className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">{e}</span>)}</div>}</div>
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
