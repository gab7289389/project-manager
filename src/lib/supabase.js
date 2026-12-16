import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// =============================================
// AUTH
// =============================================

export const signIn = async (email, password) => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
};

export const signOut = async () => {
  await supabase.auth.signOut();
};

export const getAccessToken = async () => {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
};

// =============================================
// TEAM: accounts, roles, switching people off
// =============================================

export const ROLES = [
  { id: 'admin', label: 'Admin' },
  { id: 'shooter', label: 'Shooter (photo + video)' },
  { id: 'photo_editor', label: 'Photo editor' },
  { id: 'video_editor', label: 'Video editor' },
  { id: 'floor_plan_editor', label: 'Floor plan editor' }
];
export const roleLabel = (id) => ROLES.find(r => r.id === id)?.label || id;

// The signed-in person's own team record, or null if they aren't on the team
export const getMyMembership = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase
    .from('team_members')
    .select('*')
    .eq('user_id', session.user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
};

export const getTeam = async () => {
  const [{ data: members, error: e1 }, { data: invites, error: e2 }] = await Promise.all([
    supabase.from('team_members').select('*').order('created_at'),
    supabase.from('team_invites').select('*').order('created_at')
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return { members: members || [], invites: invites || [] };
};

// Add a person and create their login with a temporary password
export const createMember = async (email, role, fullName, tempPassword) => {
  const { error } = await supabase.rpc('admin_create_member', { new_email: email, new_role: role, new_name: fullName || null, temp_password: tempPassword });
  if (error) throw error;
};

export const resetMemberPassword = async (userId, tempPassword) => {
  const { error } = await supabase.rpc('admin_reset_member_password', { member_id: userId, temp_password: tempPassword });
  if (error) throw error;
};

// Set your own password (also used after signing in with a temporary one)
export const changeMyPassword = async (newPassword) => {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  const { error: flagError } = await supabase.rpc('clear_my_password_flag');
  if (flagError) throw flagError;
};

// A readable random temporary password, e.g. "plum-river-4821"
export const makeTempPassword = () => {
  const words = ['plum', 'river', 'cedar', 'harbor', 'maple', 'comet', 'amber', 'falcon', 'meadow', 'coral', 'summit', 'willow', 'ember', 'lagoon', 'pepper', 'orbit'];
  const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  return `${words[rand(words.length)]}-${words[rand(words.length)]}-${1000 + rand(9000)}`;
};

export const inviteMember = async (email, role, fullName) => {
  const { error } = await supabase.rpc('admin_invite_member', { invite_email: email, invite_role: role, invite_name: fullName || null });
  if (error) throw error;
};

export const cancelInvite = async (email) => {
  const { error } = await supabase.from('team_invites').delete().eq('email', email);
  if (error) throw error;
};

export const setMemberRole = async (userId, role) => {
  const { error } = await supabase.rpc('admin_set_member_role', { member_id: userId, new_role: role });
  if (error) throw error;
};

// Extra jobs an admin can be assigned to, e.g. ['shooter', 'video_editor']
export const setMemberAlsoWorksAs = async (userId, workRoles) => {
  const { error } = await supabase.rpc('admin_set_member_also_works_as', { member_id: userId, work_roles: workRoles });
  if (error) throw error;
};

export const setMemberActive = async (userId, active) => {
  const { error } = await supabase.rpc('admin_set_member_active', { member_id: userId, make_active: active });
  if (error) throw error;
};

// fetch() for our own /api routes, with the signed-in user's token attached
export const authFetch = async (url, options = {}) => {
  const token = await getAccessToken();
  return fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  });
};

// =============================================
// DATABASE FUNCTIONS
// =============================================

// CLIENTS
export const getClients = async () => {
  const { data, error } = await supabase.from('clients').select('*, assets:client_assets(*)').order('name');
  if (error) throw error;
  return data;
};

export const createNewClient = async (client) => {
  const { data, error } = await supabase.from('clients').insert(client).select().single();
  if (error) throw error;
  return data;
};

export const updateClient = async (id, updates) => {
  const { data, error } = await supabase.from('clients').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

export const deleteClient = async (id) => {
  const { error } = await supabase.from('clients').delete().eq('id', id);
  if (error) throw error;
};

// CLIENT FILES (floor plan template, logos, ...)
export const addClientAsset = async (asset) => {
  const { data, error } = await supabase.from('client_assets').insert(asset).select().single();
  if (error) throw error;
  return data;
};

export const deleteClientAsset = async (asset) => {
  const { error } = await supabase.from('client_assets').delete().eq('id', asset.id);
  if (error) throw error;
  deleteFile(asset.url).catch(console.error);
};

// PACKAGES (a bundle of services with its own price)
export const getPackages = async () => {
  const { data, error } = await supabase.from('packages').select('*').order('name');
  if (error) throw error;
  return data;
};

export const createPackage = async (pkg) => {
  const { data, error } = await supabase.from('packages').insert(pkg).select().single();
  if (error) throw error;
  return data;
};

export const updatePackage = async (id, updates) => {
  const { data, error } = await supabase.from('packages').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

export const deletePackage = async (id) => {
  const { error } = await supabase.from('packages').delete().eq('id', id);
  if (error) throw error;
};

// PEOPLE ON PROJECTS
export const WORK_ROLES = [
  { id: 'shooter', label: 'Shooter' },
  { id: 'photo_editor', label: 'Photo editor' },
  { id: 'video_editor', label: 'Video editor' },
  { id: 'floor_plan_editor', label: 'Floor plan editor' }
];

// Everyone who can be given work, one row per job they can do
export const getTeamWorkers = async () => {
  const { data, error } = await supabase.from('team_workers').select('*').order('full_name');
  if (error) throw error;
  return data;
};

// Replace a project's people with this list: [{ user_id, work_role }]
export const setProjectAssignments = async (projectId, list) => {
  const { error: delError } = await supabase.from('project_assignments').delete().eq('project_id', projectId);
  if (delError) throw delError;
  if (!list.length) return [];
  const { data, error } = await supabase.from('project_assignments').insert(list.map(a => ({ ...a, project_id: projectId }))).select();
  if (error) throw error;
  return data;
};

// EMAILS: log of everything sent, and timed emails waiting to go
export const getEmailLogs = async (limit = 200) => {
  const { data, error } = await supabase
    .from('email_logs')
    .select('id, created_at, updated_at, kind, subject, recipients, status, error, email_id, project_id, client_id')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
};

export const getEmailLogHtml = async (id) => {
  const { data, error } = await supabase.from('email_logs').select('html').eq('id', id).single();
  if (error) throw error;
  return data?.html || '';
};

export const getScheduledEmails = async () => {
  const { data, error } = await supabase
    .from('scheduled_emails')
    .select('id, send_at, kind, to_emails, subject, status, attempts, last_error, sent_at, project_id, created_at')
    .order('send_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data;
};

export const scheduleEmail = async (email) => {
  const { data, error } = await supabase.from('scheduled_emails').insert(email).select().single();
  if (error) throw error;
  return data;
};

export const cancelScheduledEmail = async (id) => {
  const { error } = await supabase.from('scheduled_emails').update({ status: 'cancelled' }).eq('id', id).eq('status', 'pending');
  if (error) throw error;
};

// SERVICES
export const getServices = async () => {
  const { data, error } = await supabase.from('services').select('*').order('name');
  if (error) throw error;
  return data;
};

export const createService = async (service) => {
  const { data, error } = await supabase.from('services').insert(service).select().single();
  if (error) throw error;
  return data;
};

export const updateService = async (id, updates) => {
  const { data, error } = await supabase.from('services').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

export const deleteService = async (id) => {
  const { error } = await supabase.from('services').delete().eq('id', id);
  if (error) throw error;
};

// EDITORS
export const getEditors = async () => {
  const { data, error } = await supabase.from('editors').select('*').order('name');
  if (error) throw error;
  return data;
};

export const createEditor = async (editor) => {
  const { data, error } = await supabase.from('editors').insert(editor).select().single();
  if (error) throw error;
  return data;
};

export const updateEditor = async (id, updates) => {
  const { data, error } = await supabase.from('editors').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

export const deleteEditor = async (id) => {
  const { error } = await supabase.from('editors').delete().eq('id', id);
  if (error) throw error;
};

// PROJECTS
export const getProjects = async () => {
  const { data, error } = await supabase
    .from('projects')
    .select(`
      *,
      client:clients!projects_client_id_fkey(*),
      tasks(*),
      assignments:project_assignments(*),
      files:project_files(*),
      revisions(*)
    `)
    .order('due_date');
  if (error) throw error;
  return data;
};

export const createProject = async (project, tasks) => {
  const { data: projectData, error: projectError } = await supabase
    .from('projects')
    .insert(project)
    .select()
    .single();
  
  if (projectError) throw projectError;
  
  if (tasks.length > 0) {
    const tasksWithProjectId = tasks.map(t => ({ ...t, project_id: projectData.id }));
    const { error: tasksError } = await supabase.from('tasks').insert(tasksWithProjectId);
    if (tasksError) throw tasksError;
  }
  
  return projectData;
};

export const updateProject = async (id, updates) => {
  const { data, error } = await supabase.from('projects').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

export const deleteProject = async (id) => {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw error;
};

// TASKS
export const updateTask = async (id, updates) => {
  const { data, error } = await supabase.from('tasks').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

// Add tasks to a project after it was created
export const createTasks = async (projectId, tasks) => {
  if (!tasks.length) return [];
  const { data, error } = await supabase
    .from('tasks')
    .insert(tasks.map(t => ({ ...t, project_id: projectId })))
    .select();
  if (error) throw error;
  return data || [];
};

export const deleteTask = async (id) => {
  const { error } = await supabase.from('tasks').delete().eq('id', id);
  if (error) throw error;
};

// REVISIONS
export const createRevision = async (revision, tasks) => {
  const { data: revisionData, error: revisionError } = await supabase
    .from('revisions')
    .insert(revision)
    .select()
    .single();
  
  if (revisionError) throw revisionError;
  
  let createdTasks = [];
  if (tasks.length > 0) {
    const tasksWithIds = tasks.map(t => ({ ...t, revision_id: revisionData.id }));
    const { data: tasksData, error: tasksError } = await supabase
      .from('tasks')
      .insert(tasksWithIds)
      .select();
    if (tasksError) throw tasksError;
    createdTasks = tasksData || [];
  }
  
  return { revision: revisionData, tasks: createdTasks };
};

export const updateRevision = async (id, updates) => {
  const { data, error } = await supabase.from('revisions').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
};

export const deleteRevision = async (id) => {
  const { error: tasksError } = await supabase.from('tasks').delete().eq('revision_id', id);
  if (tasksError) throw tasksError;
  
  const { error } = await supabase.from('revisions').delete().eq('id', id);
  if (error) throw error;
};

// MAGIC LINKS
export const createMagicLink = async (projectId, clientId, taskIds, pendingTaskIds = []) => {
  const { data, error } = await supabase
    .from('magic_links')
    .insert({
      project_id: projectId,
      client_id: clientId,
      task_ids: taskIds,
      pending_task_ids: pendingTaskIds
    })
    .select()
    .single();
  
  if (error) throw error;
  return data;
};

export const getMagicLink = async (token) => {
  const { data, error } = await supabase.rpc('validate_magic_link', { link_token: token });
  if (error) {
    console.error('validate_magic_link error:', error);
    throw error;
  }
  return data?.[0];
};

export const markMagicLinkAccessed = async (token) => {
  // Clients aren't signed in, so this goes through a database function that
  // can only touch the one link matching the token.
  const { error } = await supabase.rpc('mark_magic_link_accessed', { link_token: token });
  if (error) throw error;
};

// FILE STORAGE with progress and speed tracking
// folder is a project id, or e.g. "clients/<id>" for client files
export const uploadFile = async (projectId, file, onProgress) => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not signed in');
  // Storage only accepts plain characters in file paths. macOS screenshot
  // names contain a hidden special space, so swap anything unusual for "-".
  const safeName = file.name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-');
  const fileName = `${projectId}/${Date.now()}-${safeName}`;
  
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const startTime = Date.now();
    let lastLoaded = 0;
    let lastTime = startTime;
    let currentSpeed = 0;
    
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable && onProgress) {
        const percent = Math.round((e.loaded / e.total) * 100);
        const now = Date.now();
        const timeDiff = (now - lastTime) / 1000;
        
        if (timeDiff >= 0.2) {
          const bytesDiff = e.loaded - lastLoaded;
          currentSpeed = bytesDiff / timeDiff;
          lastLoaded = e.loaded;
          lastTime = now;
        }
        
        const remaining = e.total - e.loaded;
        const eta = currentSpeed > 0 ? remaining / currentSpeed : 0;
        
        onProgress(percent, currentSpeed, eta);
      }
    });
    
    xhr.addEventListener('load', async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const { data: urlData } = supabase.storage
          .from('project-files')
          .getPublicUrl(fileName);
        
        resolve({
          fileName: file.name,
          fileUrl: urlData.publicUrl
        });
      } else {
        reject(new Error(`Upload failed: ${xhr.status}`));
      }
    });
    
    xhr.addEventListener('error', () => reject(new Error('Upload failed')));
    xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));
    
    const url = `${supabaseUrl}/storage/v1/object/project-files/${fileName}`;
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', supabaseAnonKey);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.send(file);
  });
};

export const deleteFile = async (fileUrl) => {
  const path = fileUrl.split('/project-files/')[1];
  if (path) {
    const { error } = await supabase.storage.from('project-files').remove([path]);
    if (error) throw error;
  }
};

// Raw files and brief files, one row each, grouped by editor (photos, video, floor_plan)
export const addProjectFile = async (row) => {
  const { data, error } = await supabase.from('project_files').insert(row).select().single();
  if (error) throw error;
  return data;
};
export const deleteProjectFile = async (id) => {
  const { error } = await supabase.from('project_files').delete().eq('id', id);
  if (error) throw error;
};
