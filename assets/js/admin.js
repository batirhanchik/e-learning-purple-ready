// === Supabase Init ===
// sb is initialized globally in js/supabase-config.js

let currentUser = null;

// === Auth Check ===
(async () => {
  try {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { location.href = 'index.html'; return; }
    const { data: profile } = await sb.from('users').select('*').eq('id', user.id).single();
    if (!profile || profile.role !== 'admin') {
      if (!profile) await sb.auth.signOut();
      location.href = profile ? 'student.html' : 'index.html';
      return;
    }

    currentUser = { ...user, ...profile };
    const fullName = profile.full_name || 'Админ';

    const elName = document.getElementById('tb-user-name');
    const elAvatar = document.getElementById('avatar-letter');
    const elSName = document.getElementById('s-user-name');

    if (elName) elName.textContent = fullName;
    if (elAvatar) elAvatar.textContent = fullName[0].toUpperCase();
    if (elSName) elSName.textContent = fullName;

    if (document.getElementById('prof-name')) {
      document.getElementById('prof-name').textContent = fullName;
      document.getElementById('prof-email').textContent = user.email;
      document.getElementById('prof-avatar').textContent = fullName[0].toUpperCase();
    }
    init();
  } catch (err) {
    console.error("Auth Error:", err);
  }
})();

async function init() {
  loadStats();
  const urlParams = new URLSearchParams(window.location.search);
  const pageParam = urlParams.get('page');
  const editId = urlParams.get('edit');

  const lastTab = pageParam || localStorage.getItem('admin_last_tab') || 'home';
  go(lastTab);

  if (editId) {
    showLoader();
    if (pageParam === 'tests' || pageParam === 'exams') {
      setTimeout(() => { hideLoader(); editTest(editId); }, 500);
    } else if (pageParam === 'lectures') {
      const { data } = await sb.from('lectures').select('*').eq('id', editId).single();
      hideLoader();
      if (data) setTimeout(() => editLec(data), 500);
    } else if (pageParam === 'practicals') {
      const { data } = await sb.from('practicals').select('*').eq('id', editId).single();
      hideLoader();
      if (data) setTimeout(() => editPrac(data), 500);
    } else {
      hideLoader();
    }
    // Clean up URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

// === Navigation ===
window.go = function (id, btn) {
  localStorage.setItem('admin_last_tab', id);
  document.querySelectorAll('section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById('sec-' + id);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  let currentBtn = btn || Array.from(document.querySelectorAll('.nav-btn')).find(b => b.getAttribute('onclick')?.includes(`'${id}'`));
  if (currentBtn) currentBtn.classList.add('active');
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = currentBtn ? currentBtn.textContent.trim() : 'Басты бет';

  if (window.innerWidth < 1024) {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
  }

  if (id === 'users') loadUsers();
  if (id === 'lectures') loadLectures();
  if (id === 'practicals') loadPracticals();
  if (id === 'homeworks') loadHomeworks();
  if (id === 'tests') loadTests();
  if (id === 'exams') loadExams();
  if (id === 'stats') loadStudentMonitoring();
}

// === Stats & Dashboard ===
let activityChartInstance = null;
async function loadStats() {
  try {
    const [u, l, p, t, res] = await Promise.all([
      sb.from('users').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      sb.from('lectures').select('id', { count: 'exact', head: true }),
      sb.from('practicals').select('id', { count: 'exact', head: true }),
      sb.from('results').select('id', { count: 'exact', head: true }),
      sb.from('results').select('created_at').order('created_at', { ascending: true })
    ]);

    if (document.getElementById('st-users')) document.getElementById('st-users').textContent = u.count || 0;
    if (document.getElementById('st-lec')) document.getElementById('st-lec').textContent = l.count || 0;
    if (document.getElementById('st-prac')) document.getElementById('st-prac').textContent = p.count || 0;
    if (document.getElementById('st-test-res')) document.getElementById('st-test-res').textContent = t.count || 0;

    const canvas = document.getElementById('activityChart');
    if (canvas) {
      if (activityChartInstance) activityChartInstance.destroy();
      const ctx = canvas.getContext('2d');

      const countMap = {};
      if (res.data && res.data.length > 0) {
        const dates = res.data.map(r => new Date(r.created_at).toLocaleDateString('kk-KZ'));
        dates.forEach(d => countMap[d] = (countMap[d] || 0) + 1);
      }

      const labels = Object.keys(countMap).length > 0 ? Object.keys(countMap).slice(-7) : ['Дүй', 'Сей', 'Сәр', 'Бей', 'Жұм', 'Сен', 'Жек'];
      const dataVals = Object.keys(countMap).length > 0 ? labels.map(lbl => countMap[lbl]) : [0, 0, 0, 0, 0, 0, 0];

      activityChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [{
            label: 'Тапсырылған тесттер',
            data: dataVals,
            borderColor: '#581c87',
            backgroundColor: 'rgba(88, 28, 135, 0.12)',
            fill: true,
            tension: 0.4,
            borderWidth: 3,
            pointBackgroundColor: '#fff',
            pointBorderColor: '#581c87',
            pointBorderWidth: 2,
            pointRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, grid: { display: false } },
            x: { grid: { display: false } }
          }
        }
      });
    }
  } catch (err) { console.error("Stats Error:", err); }
}

window.sendGlobalNotification = async function () {
  const msg = document.getElementById('global-msg').value.trim();
  if (!msg) return toast("Мәтінді енгізіңіз", false);
  showLoader();
  const { error } = await sb.from('notifications').insert({ message: msg });
  hideLoader();
  if (error) toast(error.message, false); else { toast("Жіберілді!", true); document.getElementById('global-msg').value = ''; }
}

// === Users ===
async function loadUsers() {
  const { data } = await sb.from('users').select('*').order('full_name', { ascending: true });
  const tbody = document.getElementById('users-table-body');
  if (!tbody) return;
  tbody.innerHTML = (data || []).map(u => {
    const roleStr = (u.role || '').toLowerCase();
    const isAd = roleStr === 'admin';
    return `
      <tr class="table-row-hover">
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:36px; height:36px; background:#f1f5f9; border-radius:10px; display:flex; align-items:center; justify-content:center; font-weight:700; color:#581c87; font-size:0.9rem;">
              ${u.full_name?.charAt(0) || 'U'}
            </div>
            <div style="font-weight:700; color:#1e293b;">${u.full_name}</div>
          </div>
        </td>
        <td style="color:#64748b; font-size:0.9rem;">${u.email}</td>
        <td style="color:#64748b; font-size:0.9rem; font-weight:500;">${u.phone || '-'}</td>
        <td>
          <span style="display:inline-flex; align-items:center; padding:5px 12px; border-radius:20px; font-weight:800; font-size:0.75rem; text-transform:uppercase; ${isAd ? 'background:#faf5ff; color:#581c87; border:1px solid #f3e8ff;' : 'background:#f8fafc; color:#64748b; border:1px solid #e2e8f0;'}">
            ${isAd ? 'Админ' : 'Студент'}
          </span>
        </td>
        <td>
          <div style="display:flex; gap:10px;">
            <button class="action-btn" style="width:32px; height:32px; border-radius:8px; border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:all 0.2s; color:#581c87; background:#faf5ff;" onclick="editUserModal('${u.id}')" title="Өңдеу"><i data-lucide="pencil" style="width:16px"></i></button>
            <button class="action-btn" style="width:32px; height:32px; border-radius:8px; border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:all 0.2s; color:#ef4444; background:#fef2f2;" onclick="deleteUser('${u.id}')" title="Өшіру"><i data-lucide="trash-2" style="width:16px"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
  if (window.lucide) lucide.createIcons();
}

window.createUser = async function () {
  const full_name = document.getElementById('add-name').value;
  const email = document.getElementById('add-email').value;
  const phone = document.getElementById('add-phone').value;
  const password = document.getElementById('add-password').value;
  const role = document.getElementById('add-role').value;
  if (!full_name || !email || !password) return toast("Барлық өрістерді толтырыңыз", false);

  showLoader();
  try {
    // 1. Админнің қазіргі сессиясын сақтап қою
    const { data: { session: adminSession } } = await sb.auth.getSession();

    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name, phone, role } } });
    if (error) throw error;

    // 2. Егер жаңа қолданушы кіріп кетсе, Админ сессиясын дереу қайтару
    if (adminSession) {
      await sb.auth.setSession(adminSession);
    }

    toast("Қолданушы сәтті қосылды!", true);
    closeModals();
    loadUsers();
  } catch (err) {
    toast(err.message, false);
  } finally {
    hideLoader();
  }
}

window.editUserModal = async (id) => {
  showLoader();
  try {
    const { data } = await sb.from('users').select('*').eq('id', id).single();
    if (data) {
      document.getElementById('edit-user-id').value = data.id;
      document.getElementById('edit-name').value = data.full_name;
      document.getElementById('edit-email').value = data.email;
      document.getElementById('edit-phone').value = data.phone || '';
      document.getElementById('edit-role').value = data.role;
      openModal('modal-user-edit');
    }
  } catch (err) { console.error(err); }
  finally { hideLoader(); }
}

window.updateUser = async function () {
  const id = document.getElementById('edit-user-id').value;
  const full_name = document.getElementById('edit-name').value;
  const phone = document.getElementById('edit-phone').value;
  const role = document.getElementById('edit-role').value;
  const password = document.getElementById('edit-password').value;

  showLoader();
  try {
    console.log("Updating user:", { id, full_name, phone, role });
    const { data, error } = await sb.from('users').update({ full_name, phone, role }).eq('id', id).select();

    if (error) {
      console.error("Supabase Update Error:", error);
      throw new Error(error.message || "Дерекқорды жаңарту мүмкін болмады");
    }

    console.log("Update Success:", data);

    if (!data || data.length === 0) {
      throw new Error("Өзгеріс енгізілмеді. Дерекқордағы RLS саясаты бұл әрекетке рұқсат бермей тұрған сияқты.");
    }

    if (password) {
      toast("Ескерту: Құпиясөзді тек қолданушы өзі ауыстыра алады", false);
    }

    toast("Мәліметтер сәтті жаңартылды!", true);
    closeModals();
    loadUsers();
  } catch (err) {
    console.error("Full Error Object:", err);
    toast("Қате: " + err.message, false);
  } finally {
    hideLoader();
  }
}

window.deleteUser = async (id) => {
  askConfirm("Қолданушыны базадан ТОЛЫҚ өшіруді растайсыз ба? Бұл әрекетті қайтару мүмкін емес.", async () => {
    showLoader();
    try {
      // 1. Алдымен auth.users-тен өшіру (RPC арқылы)
      const { error: rpcError } = await sb.rpc('delete_auth_user', { user_id: id });
      if (rpcError) {
        // Егер RPC жоқ болса немесе қате берсе, жай ғана public.users-тен өшіруге тырысамыз
        console.warn("RPC Error, falling back to public table delete:", rpcError);
        const { error: dbError } = await sb.from('users').delete().eq('id', id);
        if (dbError) throw dbError;
      }

      toast("Қолданушы базадан толық өшірілді!", true);
      loadUsers();
    } catch (err) {
      console.error("Delete Error:", err);
      toast("Қате: " + err.message, false);
    } finally {
      hideLoader();
    }
  });
}

window.maskPhone = (input) => {
  let val = input.value.replace(/\D/g, '');
  if (val.length > 0) {
    if (val[0] === '7' || val[0] === '8') val = val.substring(1);
    let formatted = '+7 ';
    if (val.length > 0) formatted += '(' + val.substring(0, 3);
    if (val.length >= 4) formatted += ') ' + val.substring(3, 6);
    if (val.length >= 7) formatted += '-' + val.substring(6, 8);
    if (val.length >= 9) formatted += '-' + val.substring(8, 10);
    input.value = formatted;
  }
}

window.previewContent = (type, id) => {
  window.open(`viewer.html?type=${type}&id=${id}`, '_blank');
}

window.gradeHWModal = (id, grade, feedback) => {
  const modal = `
    <div class="modal-bg show" id="modal-hw-grade">
      <div class="modal">
        <h2>Тапсырманы бағалау</h2>
        <div class="form-group"><label>Баға (0-100)</label><input type="number" id="hw-grade" value="${grade}" min="0" max="100"></div>
        <div class="form-group"><label>Кері байланыс</label><textarea id="hw-feedback" style="height:100px">${feedback}</textarea></div>
        <div style="display:flex; justify-content:space-between; margin-top:20px">
          <button class="btn-primary" onclick="saveHWGrade('${id}')">Сақтау</button>
          <button class="btn-primary" style="background:#64748b" onclick="document.getElementById('modal-hw-grade').remove()">Жабу</button>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modal);
}

window.saveHWGrade = async (id) => {
  const grade = parseInt(document.getElementById('hw-grade').value);
  const feedback = document.getElementById('hw-feedback').value;
  showLoader();
  const { error } = await sb.from('practical_completions').update({ grade, feedback, status: 'graded' }).eq('id', id);
  hideLoader();
  if (error) toast(error.message, false); else {
    toast("Бағаланды!", true);
    document.getElementById('modal-hw-grade').remove();
    loadHomeworks();
  }
}

// === Lectures ===
let editingLecId = null;
async function loadLectures() {
  const { data } = await sb.from('lectures').select('*').order('created_at', { ascending: true });
  const container = document.getElementById('lec-list');
  if (!container) return;
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><i data-lucide="book-open"></i><p>Лекциялар жоқ</p></div>';
    if (window.lucide) lucide.createIcons();
    return;
  }
  container.classList.add('content-grid');
  container.innerHTML = data.map(item => `
    <div class="content-card">
      <div style="display:flex; justify-content:space-between; align-items:start">
        <div class="card-icon"><i data-lucide="book-open"></i></div>
        <div style="display:flex; gap:8px">
          <button class="btn-icon btn-edit" onclick="editLec(${JSON.stringify(item).replace(/"/g, '&quot;')})"><i data-lucide="edit-3"></i></button>
          <button class="btn-icon btn-delete" onclick="deleteLec('${item.id}')"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
      <div class="card-info"><h3>${item.title}</h3><p>${item.content ? item.content.substring(0, 100).replace(/<[^>]*>/g, '') : 'Мазмұны жоқ'}</p></div>
      <div style="margin-top:auto; padding-top:15px; display:flex; gap:10px;">
        <button class="btn-read" style="flex:1" onclick="previewContent('lecture', '${item.id}')"><i data-lucide="eye"></i> Қарау</button>
        <button class="btn-read" style="flex:1" onclick="copyPublicLink('lecture', '${item.id}')"><i data-lucide="share-2"></i> Сілтеме</button>
      </div>
    </div>
  `).join('');
  if (window.lucide) lucide.createIcons();
}

// === Quill Editors ===
let lecEditor, pracEditor;
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('lec-editor')) {
    lecEditor = new Quill('#lec-editor', { theme: 'snow', modules: { toolbar: [['bold', 'italic', 'underline'], [{ 'list': 'ordered' }, { 'list': 'bullet' }], ['clean']] } });
  }
  if (document.getElementById('prac-editor')) {
    pracEditor = new Quill('#prac-editor', { theme: 'snow', modules: { toolbar: [['bold', 'italic', 'underline'], [{ 'list': 'ordered' }, { 'list': 'bullet' }], ['clean']] } });
  }
});

window.openLecModal = () => {
  editingLecId = null;
  document.getElementById('lec-title').value = '';
  if (lecEditor) lecEditor.root.innerHTML = '';
  document.getElementById('modal-lec').classList.add('show');
}
window.editLec = (l) => {
  editingLecId = l.id;
  document.getElementById('lec-title').value = l.title;
  if (lecEditor) lecEditor.root.innerHTML = l.content || '';

  const fileTabBtn = document.querySelector('#modal-lec [onclick*="lec-file-tab"]');
  const textTabBtn = document.querySelector('#modal-lec [onclick*="lec-text-tab"]');

  if (l.file_url) {
    switchTab(fileTabBtn, 'lec-file-tab');
    document.getElementById('lec-file-name').innerHTML = `<div style="color:#581c87; font-weight:600; margin-top:10px; display:flex; align-items:center; gap:5px;"><i data-lucide="file-text" style="width:14px"></i> Жүктелген файл бар</div>`;
  } else {
    switchTab(textTabBtn, 'lec-text-tab');
    document.getElementById('lec-file-name').textContent = '';
  }

  document.getElementById('modal-lec').classList.add('show');
  if (window.lucide) lucide.createIcons();
}
window.saveLec = async function () {
  const title = document.getElementById('lec-title').value;
  const content = lecEditor ? lecEditor.root.innerHTML : '';
  const file = document.getElementById('lec-file-input').files[0];
  if (!title) return toast("Тақырыпты енгізіңіз", false);
  showLoader();
  let file_url = file ? await uploadFile(file) : '';
  let res = editingLecId ? await sb.from('lectures').update({ title, content, ...(file_url && { file_url }) }).eq('id', editingLecId) : await sb.from('lectures').insert({ title, content, file_url });
  hideLoader();
  if (res.error) toast(res.error.message, false); else { toast("Сақталды!", true); closeModals(); loadLectures(); }
}
window.deleteLec = async (id) => { askConfirm("Өшіруді растайсыз ба?", async () => { showLoader(); await sb.from("lectures").delete().eq("id", id); hideLoader(); loadLectures(); }); }

// === Practicals ===
let editingPracId = null;
async function loadPracticals() {
  const { data } = await sb.from('practicals').select('*').order('created_at', { ascending: true });
  const container = document.getElementById('prac-list');
  if (!container) return;
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><i data-lucide="flask-conical"></i><p>Практикалар жоқ</p></div>';
    if (window.lucide) lucide.createIcons();
    return;
  }
  container.classList.add('content-grid');
  container.innerHTML = data.map(item => `
    <div class="content-card">
      <div style="display:flex; justify-content:space-between; align-items:start">
        <div class="card-icon"><i data-lucide="flask-conical"></i></div>
        <div style="display:flex; gap:8px">
          <button class="btn-icon btn-edit" onclick="editPrac(${JSON.stringify(item).replace(/"/g, '&quot;')})"><i data-lucide="edit-3"></i></button>
          <button class="btn-icon btn-delete" onclick="deletePrac('${item.id}')"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
      <div class="card-info"><h3>${item.title}</h3><p>${item.content ? item.content.substring(0, 100).replace(/<[^>]*>/g, '') : 'Мазмұны жоқ'}</p></div>
      <div style="margin-top:auto; padding-top:15px; display:flex; gap:10px;">
        <button class="btn-read" style="flex:1" onclick="previewContent('practical', '${item.id}')"><i data-lucide="eye"></i> Қарау</button>
        <button class="btn-read" style="flex:1" onclick="copyPublicLink('practical', '${item.id}')"><i data-lucide="share-2"></i> Сілтеме</button>
      </div>
    </div>
  `).join('');
  if (window.lucide) lucide.createIcons();
}
window.openPracModal = () => {
  editingPracId = null;
  document.getElementById('prac-title').value = '';
  if (pracEditor) pracEditor.root.innerHTML = '';
  document.getElementById('modal-prac').classList.add('show');
}
window.editPrac = (p) => {
  editingPracId = p.id;
  document.getElementById('prac-title').value = p.title;
  if (pracEditor) pracEditor.root.innerHTML = p.content || '';

  const fileTabBtn = document.querySelector('#modal-prac [onclick*="prac-file-tab"]');
  const textTabBtn = document.querySelector('#modal-prac [onclick*="prac-text-tab"]');

  if (p.file_url) {
    switchTab(fileTabBtn, 'prac-file-tab');
    document.getElementById('prac-file-name').innerHTML = `<div style="color:#581c87; font-weight:600; margin-top:10px; display:flex; align-items:center; gap:5px;"><i data-lucide="file-text" style="width:14px"></i> Жүктелген файл бар</div>`;
  } else {
    switchTab(textTabBtn, 'prac-text-tab');
    document.getElementById('prac-file-name').textContent = '';
  }

  document.getElementById('modal-prac').classList.add('show');
  if (window.lucide) lucide.createIcons();
}
window.savePrac = async function () {
  const title = document.getElementById('prac-title').value;
  const content = pracEditor ? pracEditor.root.innerHTML : '';
  const file = document.getElementById('prac-file-input').files[0];
  if (!title) return toast("Тақырыпты енгізіңіз", false);
  showLoader();
  let file_url = file ? await uploadFile(file) : '';
  let res = editingPracId ? await sb.from('practicals').update({ title, content, ...(file_url && { file_url }) }).eq('id', editingPracId) : await sb.from('practicals').insert({ title, content, file_url });
  hideLoader();
  if (res.error) toast(res.error.message, false); else { toast("Сақталды!", true); closeModals(); loadPracticals(); }
}
window.deletePrac = async (id) => { askConfirm("Өшіруді растайсыз ба?", async () => { showLoader(); await sb.from('practicals').delete().eq('id', id); hideLoader(); loadPracticals(); }); }

// === Tests ===
window.loadTests = async () => {
  const { data } = await sb.from('tests').select('*').order('created_at', { ascending: true });
  const tests = (data || []).filter(t => !t.is_final);
  const container = document.getElementById('test-list');
  renderTestList(container, tests);
}

window.loadExams = async () => {
  const { data } = await sb.from('tests').select('*').order('created_at', { ascending: true });
  const exams = (data || []).filter(t => t.is_final === true);
  const container = document.getElementById('exam-list');
  renderTestList(container, exams);
}

window.openTestModal = () => {
  document.getElementById('test-title').value = '';
  document.getElementById('test-builder').innerHTML = '';
  document.getElementById('import-text').value = '';
  document.getElementById('test-is-final').checked = false;
  window._editing_test_id = null;
  window._is_exam_mode = false;
  document.getElementById('modal-test').classList.add('show');
  const manualBtn = document.querySelector('[onclick*="tab-manual"]');
  if (manualBtn) switchTestTab(manualBtn, 'tab-manual');
}
window.openExamModal = () => {
  openTestModal();
  window._is_exam_mode = true;
  document.getElementById('test-is-final').checked = true;
}
window.addQuestion = (data = null) => {
  const qId = Date.now() + Math.random();
  const div = document.createElement('div');
  div.className = 'test-q-card';
  div.innerHTML = `
    <button class="btn-remove" onclick="this.parentElement.remove()" title="Өшіру">
      <i data-lucide="trash-2" style="width:18px;height:18px"></i>
    </button>
    <div class="form-group" style="margin-bottom:15px;">
      <label style="font-size:0.7rem; color:#94a3b8;">Сұрақ мәтіні</label>
      <textarea class="q-text" style="min-height:80px; border-radius:12px; font-size:0.95rem;" placeholder="Сұрақты осы жерге жазыңыз...">${data ? data.text : ''}</textarea>
    </div>
    <div class="opt-grid">
      <div class="opt-item">
        <input type="radio" name="correct-${qId}" value="a" ${data && data.correct === data.a ? 'checked' : ''}>
        <span class="opt-label-letter">A</span>
        <input type="text" class="q-a" placeholder="Нұсқа A" value="${data ? data.a : ''}">
      </div>
      <div class="opt-item">
        <input type="radio" name="correct-${qId}" value="b" ${data && data.correct === data.b ? 'checked' : ''}>
        <span class="opt-label-letter">B</span>
        <input type="text" class="q-b" placeholder="Нұсқа B" value="${data ? data.b : ''}">
      </div>
      <div class="opt-item">
        <input type="radio" name="correct-${qId}" value="c" ${data && data.correct === data.c ? 'checked' : ''}>
        <span class="opt-label-letter">C</span>
        <input type="text" class="q-c" placeholder="Нұсқа C" value="${data ? data.c : ''}">
      </div>
      <div class="opt-item">
        <input type="radio" name="correct-${qId}" value="d" ${data && data.correct === data.d ? 'checked' : ''}>
        <span class="opt-label-letter">D</span>
        <input type="text" class="q-d" placeholder="Нұсқа D" value="${data ? data.d : ''}">
      </div>
    </div>
  `;
  document.getElementById('test-builder').appendChild(div);
  if (window.lucide) lucide.createIcons();
}

window.editTest = async (id) => {
  showLoader();
  const { data, error } = await sb.from('tests').select('*').eq('id', id).single();
  hideLoader();
  if (error || !data) return toast("Мәліметті жүктеу мүмкін болмады", false);

  document.getElementById('test-title').value = data.title;
  const builder = document.getElementById('test-builder');
  builder.innerHTML = '';
  window._editing_test_id = id;

  if (data.questions && data.questions.length > 0) {
    data.questions.forEach(q => addQuestion(q));
  }
  window._is_exam_mode = data.is_final || false;
  document.getElementById('test-is-final').checked = window._is_exam_mode;
  document.getElementById('modal-test').classList.add('show');
}

window.saveTest = async function () {
  const title = document.getElementById('test-title').value.trim();
  if (!title) return toast("Атауды енгізіңіз", false);

  let questionsList = [];
  const importTab = document.getElementById('tab-import');
  const isImportMode = importTab && !importTab.classList.contains('hidden');

  if (isImportMode) {
    const text = document.getElementById('import-text').value;
    questionsList = parseQuestionsFromText(text);
    if (questionsList.length === 0) return toast("Бірде-бір сұрақ танылмады. Форматты тексеріңіз.", false);
  } else {
    const items = document.querySelectorAll('#test-builder .test-q-card');
    for (const it of items) {
      const text = it.querySelector('.q-text').value;
      const a = it.querySelector('.q-a').value;
      const b = it.querySelector('.q-b').value;
      const c = it.querySelector('.q-c').value;
      const d = it.querySelector('.q-d').value;
      const selected = it.querySelector('input[type="radio"]:checked');
      if (!text || !a || !b || !selected) continue;

      const correctVal = it.querySelector('.q-' + selected.value).value;
      questionsList.push({ text, a, b, c, d, correct: correctVal });
    }
  }

  if (questionsList.length === 0) return toast("Тестте сұрақтар болуы керек", false);

  const isFinal = window._is_exam_mode;
  const testData = { title, questions: questionsList, is_final: isFinal };

  showLoader();
  let res = window._editing_test_id ? await sb.from('tests').update(testData).eq('id', window._editing_test_id) : await sb.from('tests').insert(testData);
  hideLoader();
  if (res.error) toast(res.error.message, false); else {
    toast("Сақталды!", true);
    closeModals();
    loadTests();
    loadExams();
  }
}

function parseQuestionsFromText(text) {
  const questions = [];
  const blocks = text.split(/\n\s*\n/);
  blocks.forEach(block => {
    const lines = block.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length < 3) return;
    let qText = lines[0].replace(/^\d+[\.\)]\s*/, '');
    let a = '', b = '', c = '', d = '', correctLetter = '';
    lines.forEach(line => {
      const matchOpt = line.match(/^([A-Da-d])[\)\.]\s*(.*)/);
      if (matchOpt) {
        const letter = matchOpt[1].toLowerCase();
        const content = matchOpt[2];
        if (letter === 'a') a = content;
        if (letter === 'b') b = content;
        if (letter === 'c') c = content;
        if (letter === 'd') d = content;
      }
      const matchAns = line.match(/Жауабы:\s*([A-Da-d])/i);
      if (matchAns) correctLetter = matchAns[1].toLowerCase();
    });
    if (qText && a && b && correctLetter) {
      let correctVal = '';
      if (correctLetter === 'a') correctVal = a;
      else if (correctLetter === 'b') correctVal = b;
      else if (correctLetter === 'c') correctVal = c;
      else if (correctLetter === 'd') correctVal = d;
      questions.push({ text: qText, a, b, c, d, correct: correctVal });
    }
  });
  return questions;
}

function renderTestList(container, data) {
  if (!container) return;
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><i data-lucide="clipboard-list"></i><p>Әзірге жоқ</p></div>';
    if (window.lucide) lucide.createIcons();
    return;
  }
  container.innerHTML = data.map(t => `
    <div class="content-card">
      <div style="display:flex; justify-content:space-between; align-items:start">
        <div class="card-icon"><i data-lucide="${t.is_final ? 'award' : 'clipboard-list'}"></i></div>
        <div style="display:flex; gap:8px">
          <button class="btn-icon" style="color:#581c87; background:#faf5ff;" onclick="viewTestDetails('${t.id}')" title="Көру"><i data-lucide="eye"></i></button>
          <button class="btn-icon btn-edit" onclick="editTest('${t.id}')" title="Өңдеу"><i data-lucide="pencil"></i></button>
          <button class="btn-icon btn-delete" onclick="deleteTest('${t.id}')" title="Өшіру"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
      <div class="card-info">
        <h3>${t.title}</h3>
        <p>${t.questions ? t.questions.length : 0} сұрақ</p>
      </div>
    </div>
  `).join('');
  if (window.lucide) lucide.createIcons();
}

let currentViewingTestId = null;
window.viewTestDetails = async (id) => {
  currentViewingTestId = id;
  showLoader();
  const { data, error } = await sb.from('tests').select('*').eq('id', id).single();
  hideLoader();
  if (error || !data) return toast("Тест мәліметін жүктеу мүмкін болмады", false);

  document.getElementById('view-test-title').textContent = data.title;
  const container = document.getElementById('view-test-questions');

  if (!data.questions || data.questions.length === 0) {
    container.innerHTML = '<p style="text-align:center; color:#64748b; padding:20px;">Сұрақтар жоқ</p>';
  } else {
    container.innerHTML = data.questions.map((q, idx) => `
      <div style="margin-bottom:20px; padding:15px; background:#f8fafc; border-radius:12px; border:1px solid #e2e8f0;">
        <div style="font-weight:700; color:#1e293b; margin-bottom:12px; display:flex; gap:10px;">
          <span style="color:#581c87;">${idx + 1}.</span>
          <span>${q.text}</span>
        </div>
        <div style="display:grid; gap:8px; margin-left:25px;">
          ${['a', 'b', 'c', 'd'].map(opt => `
            <div style="font-size:0.9rem; padding:8px 12px; border-radius:8px; display:flex; align-items:center; gap:10px; ${q.correct === q[opt] ? 'background:#dcfce7; color:#16a34a; font-weight:700; border:1px solid #bbf7d0;' : 'background:white; color:#64748b; border:1px solid #f1f5f9;'}">
              <span style="opacity:0.6; font-size:0.75rem; font-weight:800; text-transform:uppercase;">${opt}</span>
              <span>${q[opt] || '-'}</span>
              ${q.correct === q[opt] ? '<i data-lucide="check" style="width:14px; margin-left:auto;"></i>' : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  openModal('modal-test-view');
  if (window.lucide) lucide.createIcons();
}

window.editCurrentTest = () => {
  if (!currentViewingTestId) return;
  closeModals();
  setTimeout(() => {
    editTest(currentViewingTestId);
  }, 300);
}

window.deleteTest = async (id) => {
  askConfirm("Өшіруді растайсыз ба?", async () => {
    await sb.from('tests').delete().eq('id', id);
    loadTests();
    loadExams();
  });
}

// === Homeworks ===
window.loadHomeworks = async () => {
  showLoader();
  try {
    const [cRes, uRes, pRes] = await Promise.all([
      sb.from('practical_completions').select('*').order('created_at', { ascending: false }),
      sb.from('users').select('id, full_name'),
      sb.from('practicals').select('id, title')
    ]);
    hideLoader();
    const userMap = {}; (uRes.data || []).forEach(u => userMap[u.id] = u.full_name);
    const pracMap = {}; (pRes.data || []).forEach(p => pracMap[p.id] = p.title);
    const tbody = document.getElementById('hw-list');
    if (!tbody) return;
    tbody.innerHTML = (cRes.data || []).map(hw => `
      <tr>
        <td>${userMap[hw.user_id] || 'Unknown'}</td>
        <td>${pracMap[hw.practical_id] || 'Unknown'}</td>
        <td>${hw.file_url ? `<a href="${hw.file_url}" target="_blank" class="badge badge-admin" style="text-decoration:none"><i data-lucide="file"></i> Файлды ашу</a>` : 'Файл жоқ'}</td>
        <td>${new Date(hw.created_at).toLocaleDateString()}</td>
        <td><span class="badge ${hw.status === 'graded' ? 'badge-admin' : 'badge-student'}">${hw.status === 'graded' ? 'Бағаланды' : 'Тексерілуде'}</span></td>
        <td>
          <div style="display:flex; gap:8px">
            <button class="btn-icon" onclick="gradeHWModal('${hw.id}', '${hw.grade || ''}', '${hw.feedback || ''}')" title="Бағалау"><i data-lucide="check-square"></i></button>
          </div>
        </td>
      </tr>
    `).join('');
    if (window.lucide) lucide.createIcons();
  } catch (err) { hideLoader(); }
}

// === Common UI ===
window.toast = (msg, success = true) => {
  const t = document.createElement('div');
  t.className = 'toast';
  t.style.borderLeftColor = success ? '#10b981' : '#ef4444';
  t.innerHTML = `<i data-lucide="${success ? 'check-circle' : 'alert-circle'}"></i> <span>${msg}</span>`;
  document.getElementById('toasts').appendChild(t);
  if (window.lucide) lucide.createIcons();
  setTimeout(() => t.remove(), 3000);
}
window.showLoader = () => document.getElementById('loader').classList.add('show');
window.hideLoader = () => document.getElementById('loader').classList.remove('show');
window.closeModals = () => document.querySelectorAll('.modal-bg').forEach(m => m.classList.remove('show'));
window.askConfirm = (msg, callback, btnText = "Иә, орындау") => {
  const modal = document.getElementById('modal-confirm');
  const msgEl = document.getElementById('confirm-msg');
  const btn = document.getElementById('btn-confirm-action');
  if (modal && msgEl && btn) {
    msgEl.textContent = msg;
    btn.textContent = btnText;
    modal.classList.add('show');
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    newBtn.onclick = () => { closeModals(); callback(); };
  } else if (confirm(msg)) callback();
}

window.openModal = (id) => { const m = document.getElementById(id); if (m) m.classList.add('show'); }
window.switchTab = (btn, targetId) => {
  const modal = btn.closest('.modal');
  if (modal) {
    modal.querySelectorAll('.modal-tabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    modal.querySelectorAll('.tab-content').forEach(c => { c.classList.remove('active'); c.style.display = 'none'; });
    const target = document.getElementById(targetId);
    if (target) { target.classList.add('active'); target.style.display = 'block'; }
  }
}
window.switchTestTab = (btn, targetId) => {
  const modal = btn.closest('.modal');
  if (modal) {
    modal.querySelectorAll('.tabs .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    modal.querySelectorAll('.test-tab-content').forEach(c => c.classList.add('hidden'));
    const t = document.getElementById(targetId);
    if (t) t.classList.remove('hidden');
  }
}

window.updateFileName = function (input, displayId) {
  const display = document.getElementById(displayId);
  const wrapper = input.closest('.file-upload-wrapper') || input.parentElement;
  const label = wrapper.querySelector('.file-upload-label');
  if (!input.files || !input.files[0]) {
    if (display) { display.innerHTML = ''; display.style.display = 'none'; }
    if (label) label.style.display = 'flex';
    return;
  }
  const file = input.files[0];
  if (label) label.style.display = 'none';
  if (display) {
    display.innerHTML = `<div style="display:flex; flex-direction:column; align-items:center; color:#166534; font-weight:700;"><i data-lucide="file-check" style="width:32px; height:32px; margin-bottom:10px;"></i> Файл таңдалды:<br>${file.name}</div>`;
    display.style.display = 'block';
  }
  if (window.lucide) lucide.createIcons();
  const btnId = displayId.startsWith('lec') ? 'btn-convert-lec' : 'btn-convert-prac';
  const btn = document.getElementById(btnId);
  if (btn) btn.style.display = file.name.toLowerCase().endsWith('.docx') ? 'flex' : 'none';
}

window.doLogout = async () => { showLoader(); await sb.auth.signOut(); hideLoader(); location.replace("index.html"); }
window.toggleSidebar = () => {
  const s = document.getElementById('sidebar');
  const o = document.getElementById('sidebar-overlay');
  if (s) s.classList.toggle('open');
  if (o) o.classList.toggle('show');
}

window.convertWordToText = async (type) => {
  const input = document.getElementById(type + '-file-input');
  if (!input || !input.files[0]) return;
  showLoader();
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const result = await mammoth.convertToHtml({ arrayBuffer: e.target.result });
      if (type === 'lec' && lecEditor) {
        lecEditor.root.innerHTML = result.value;
        switchTab(document.querySelector('#modal-lec [onclick*="lec-text-tab"]'), 'lec-text-tab');
      } else if (pracEditor) {
        pracEditor.root.innerHTML = result.value;
        switchTab(document.querySelector('#modal-prac [onclick*="prac-text-tab"]'), 'prac-text-tab');
      }
      toast("Ворд мазмұны редакторға көшірілді!", true);
    } catch (err) { toast("Файлды оқу мүмкін болмады", false); }
    finally { hideLoader(); }
  };
  reader.readAsArrayBuffer(input.files[0]);
}

window.uploadFile = async (file) => {
  const ext = file.name.split('.').pop();
  const path = `${Date.now()}.${ext}`;
  const { data, error } = await sb.storage.from('content').upload(path, file);
  if (error) throw error;
  const { data: { publicUrl } } = sb.storage.from('content').getPublicUrl(path);
  return publicUrl;
}

window.copyPublicLink = (type, id) => {
  const link = `${window.location.origin}${window.location.pathname.replace('admin.html', 'viewer.html')}?type=${type}&id=${id}`;
  navigator.clipboard.writeText(link).then(() => toast("Сілтеме көшірілді!", true));
}

window.loadStudentMonitoring = async () => {
  showLoader();
  try {
    const uRes = await sb.from('users').select('id, full_name, email, role');
    if (uRes.error) {
      toast("Қолданушылар мәліметін алу мүмкін болмады: " + uRes.error.message, false);
      return;
    }

    const [lRes, pRes, tRes, lcRes, pcRes, rRes] = await Promise.all([
      sb.from('lectures').select('id'),
      sb.from('practicals').select('id'),
      sb.from('tests').select('id, is_final'),
      sb.from('lecture_completions').select('user_id, lecture_id'),
      sb.from('practical_completions').select('user_id, practical_id'),
      sb.from('results').select('user_id, test_id, score')
    ]);

    const users = (uRes.data || []).filter(u => (u.role || '').toLowerCase() !== 'admin');
    const lecCount = (lRes.data || []).length;
    const pracCount = (pRes.data || []).length;

    const tbody = document.getElementById('stats-list');
    if (!tbody) return;

    if (users.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:40px; color:#64748b;">Студенттер табылмады (Тізім бос)</td></tr>';
      return;
    }

    tbody.innerHTML = users.map(u => {
      const uLecs = (lcRes.data || []).filter(lc => lc.user_id === u.id).length;
      const uPracs = (pcRes.data || []).filter(pc => pc.user_id === u.id).length;
      const uResults = (rRes.data || []).filter(r => r.user_id === u.id);

      const avgScore = uResults.length > 0 ? Math.round(uResults.reduce((acc, curr) => acc + curr.score, 0) / uResults.length) : 0;

      return `
        <tr class="table-row-hover">
          <td data-label="Студент">
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:36px; height:36px; background:#f1f5f9; border-radius:10px; display:flex; align-items:center; justify-content:center; font-weight:700; color:#581c87; font-size:0.9rem;">
                ${u.full_name?.charAt(0) || 'U'}
              </div>
              <div>
                <div style="font-weight:700; color:#1e293b;">${u.full_name}</div>
                <div style="font-size:0.8rem; color:#64748b;">${u.email}</div>
              </div>
            </div>
          </td>
          <td data-label="Лекциялар">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
              <i data-lucide="book-open" style="width:14px; color:#7E22CE;"></i>
              <div style="font-weight:700; color:#1e293b; font-size:0.95rem;">${uLecs} / ${lecCount}</div>
            </div>
            <div style="width:100%; height:6px; background:#f1f5f9; border-radius:3px; overflow:hidden;">
              <div style="width:${(uLecs / (lecCount || 1)) * 100}%; height:100%; background:linear-gradient(90deg, #7E22CE, #c084fc); border-radius:3px;"></div>
            </div>
          </td>
          <td data-label="Практикалар">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
              <i data-lucide="flask-conical" style="width:14px; color:#8b5cf6;"></i>
              <div style="font-weight:700; color:#1e293b; font-size:0.95rem;">${uPracs} / ${pracCount}</div>
            </div>
            <div style="width:100%; height:6px; background:#f1f5f9; border-radius:3px; overflow:hidden;">
              <div style="width:${(uPracs / (pracCount || 1)) * 100}%; height:100%; background:linear-gradient(90deg, #8b5cf6, #a78bfa); border-radius:3px;"></div>
            </div>
          </td>
          <td data-label="Тест орташа">
            <div style="display:flex; align-items:center; gap:8px;">
              <i data-lucide="bar-chart-2" style="width:14px; color:#d97706;"></i>
              <span style="display:inline-flex; align-items:center; padding:5px 12px; border-radius:20px; font-weight:800; font-size:0.85rem; ${avgScore >= 80 ? 'background:#f0fdf4; color:#16a34a; border:1px solid #dcfce7;' : (avgScore >= 50 ? 'background:#fffbeb; color:#d97706; border:1px solid #fef3c7;' : 'background:#fef2f2; color:#ef4444; border:1px solid #fee2e2;')}">
                ${avgScore}%
              </span>
            </div>
          </td>
          <td data-label="Әрекет">
            <button class="action-btn" style="width:36px; height:36px; border-radius:10px; border:none; background:#faf5ff; color:#581c87; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:all 0.2s;" onclick="viewStudentDossier('${u.id}')" title="Толығырақ">
              <i data-lucide="user-search" style="width:18px"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
    if (window.lucide) lucide.createIcons();
  } catch (err) {
    console.error("Monitoring Error:", err);
    toast("Статистиканы жүктеу кезінде қате шықты", false);
  } finally {
    hideLoader();
  }
}

window.viewStudentDossier = async (userId) => {
  showLoader();
  try {
    const [uRes, lcRes, pcRes, rRes, lAll, pAll, tAll] = await Promise.all([
      sb.from('users').select('*').eq('id', userId).single(),
      sb.from('lecture_completions').select('lecture_id').eq('user_id', userId),
      sb.from('practical_completions').select('practical_id').eq('user_id', userId),
      sb.from('results').select('*, tests(title)').eq('user_id', userId).order('created_at', { ascending: false }),
      sb.from('lectures').select('id, title'),
      sb.from('practicals').select('id, title'),
      sb.from('tests').select('id, title')
    ]);

    const user = uRes.data;
    if (!user) return;

    const doneLecs = lcRes.data.map(lc => lc.lecture_id);
    const donePracs = pcRes.data.map(pc => pc.practical_id);

    document.getElementById('dossier-name').textContent = user.full_name;
    document.getElementById('dossier-email').textContent = user.email;

    // Lectures
    const lecList = document.getElementById('dossier-lectures');
    lecList.innerHTML = lAll.data.map(l => `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 0; border-bottom:1px solid #f1f5f9;">
        <span style="font-size:0.9rem; color:#1e293b;">${l.title}</span>
        <i data-lucide="${doneLecs.includes(l.id) ? 'check-circle' : 'circle'}" style="width:16px; color:${doneLecs.includes(l.id) ? '#10b981' : '#cbd5e1'}"></i>
      </div>
    `).join('');

    // Practicals
    const pracList = document.getElementById('dossier-practicals');
    pracList.innerHTML = pAll.data.map(p => `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 0; border-bottom:1px solid #f1f5f9;">
        <span style="font-size:0.9rem; color:#1e293b;">${p.title}</span>
        <i data-lucide="${donePracs.includes(p.id) ? 'check-circle' : 'circle'}" style="width:16px; color:${donePracs.includes(p.id) ? '#10b981' : '#cbd5e1'}"></i>
      </div>
    `).join('');

    // Results
    const resList = document.getElementById('dossier-results');
    resList.innerHTML = rRes.data.length > 0 ? rRes.data.map(r => `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 0; border-bottom:1px solid #f1f5f9;">
        <span style="font-size:0.9rem; color:#1e293b;">${r.tests?.title || 'Тест'}</span>
        <span style="font-weight:700; color:#581c87;">${r.score}%</span>
      </div>
    `).join('') : '<p style="font-size:0.85rem; color:#64748b; text-align:center;">Тест нәтижелері жоқ</p>';

    openModal('modal-dossier');
    if (window.lucide) lucide.createIcons();
  } catch (err) {
    console.error(err);
    toast("Досьені жүктеу мүмкін болмады", false);
  } finally {
    hideLoader();
  }
}

window.exportToExcel = () => {
  const table = document.querySelector('#sec-stats table');
  if (!table) return;

  let csv = [];
  const rows = table.querySelectorAll('tr');
  for (let i = 0; i < rows.length; i++) {
    const row = [], cols = rows[i].querySelectorAll('td, th');
    for (let j = 0; j < cols.length - 1; j++) {
      let text = cols[j].innerText.replace(/(\r\n|\n|\r)/gm, " ").trim();
      row.push('"' + text + '"');
    }
    csv.push(row.join(';')); // Excel үшін нүктелі үтір жақсырақ
  }
  const csv_string = csv.join('\n');
  const filename = 'student_stats_' + new Date().toLocaleDateString() + '.csv';
  const link = document.createElement('a');
  link.setAttribute('target', '_blank');
  link.setAttribute('href', 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(csv_string));
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
