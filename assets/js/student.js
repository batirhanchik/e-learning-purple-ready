// === Supabase Init ===
// sb is initialized globally in js/supabase-config.js

let currentUser = null;

// === Init ===
(async () => {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    location.href = `index.html?next=${next}`;
    return;
  }

  // Retry profile fetch a few times if not found immediately (for triggers)
  let profile = null;
  for (let i = 0; i < 3; i++) {
    const { data } = await sb.from('users').select('*').eq('id', user.id).single();
    if (data) { profile = data; break; }
    await new Promise(r => setTimeout(r, 500));
  }

  if (!profile) {
    console.error("Profile not found after retries");
    await sb.auth.signOut();
    location.href = 'index.html?error=no_profile';
    return;
  }
  if (profile.role === 'admin') { location.href = 'admin.html'; return; }

  currentUser = { ...user, ...profile };
  const fullName = profile.full_name || 'Студент';
  document.getElementById('tb-user-name').textContent = fullName;
  document.getElementById('avatar-letter').textContent = fullName[0].toUpperCase();

  // Fill Profile Section
  if (document.getElementById('prof-name')) {
    document.getElementById('prof-name').textContent = fullName;
    document.getElementById('prof-email').textContent = user.email;
    document.getElementById('prof-phone').textContent = profile.phone || 'Көрсетілмеген';
    document.getElementById('prof-avatar').textContent = fullName[0].toUpperCase();
  }

  document.getElementById('page-title').textContent = `Қош келдіңіз, ${fullName}!`;

  if (window.lucide) lucide.createIcons();
  loadStats();

  // === Deep Linking Support ===
  const urlParams = new URLSearchParams(window.location.search);
  const page = urlParams.get('page');
  if (page) {
    const navBtn = document.querySelector(`.nav-btn[onclick*="'${page}'"]`);
    if (navBtn) {
      window.go(page, navBtn);
    } else {
      window.go(page);
    }
  }
})();

// === Navigation ===
window.go = function (id, btn) {
  document.querySelectorAll('section').forEach(s => s.classList.add('hidden'));
  const section = document.getElementById('sec-' + id);
  if (!section) return; // Guard against invalid IDs

  section.classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  if (btn) {
    btn.classList.add('active');
  } else {
    // If no btn provided (e.g. from URL), find it
    const foundBtn = document.querySelector(`.nav-btn[onclick*="'${id}'"]`);
    if (foundBtn) foundBtn.classList.add('active');
  }

  let title = btn ? btn.textContent.trim() : (id.charAt(0).toUpperCase() + id.slice(1));
  if (id === 'home') title = `Қош келдіңіз, ${currentUser.full_name || 'Студент'}!`;
  if (id === 'lectures') title = 'Лекциялар';
  if (id === 'practicals') title = 'Практика';
  if (id === 'tests') title = 'Тесттер';
  if (id === 'exams') title = 'Қорытынды емтихан';

  document.getElementById('page-title').textContent = title;
  if (window.innerWidth < 1024) { document.getElementById('sidebar').classList.remove('open'); const ov = document.getElementById('sidebar-overlay'); if (ov) ov.classList.remove('show'); }

  // Update URL without reloading
  const newUrl = new URL(window.location);
  newUrl.searchParams.set('page', id);
  window.history.pushState({}, '', newUrl);

  if (id === 'lectures') loadLectures();
  if (id === 'practicals') loadPracticals();
  if (id === 'tests') loadTests();
  if (id === 'exams') loadExams();
  if (id === 'results') loadResults();
  if (id === 'certificates') loadCertificates();
}

window.copySectionLink = function (pageId) {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('page', pageId);

  navigator.clipboard.writeText(url.toString()).then(() => {
    toast("Сілтеме көшірілді!", true);
  }).catch(() => {
    toast("Сілтемені көшіру мүмкін болмады", false);
  });
}

// === Stats ===
async function loadStats() {
  // 1. Load basic counts for the top cards
  const [lec, prac, test, res] = await Promise.all([
    sb.from('lectures').select('id', { count: 'exact', head: true }),
    sb.from('practicals').select('id', { count: 'exact', head: true }),
    sb.from('tests').select('id', { count: 'exact', head: true }),
    sb.from('results').select('score').eq('user_id', currentUser?.id)
  ]);
  document.getElementById('st-lec').textContent = lec.count || 0;
  document.getElementById('st-prac').textContent = prac.count || 0;
  document.getElementById('st-test').textContent = test.count || 0;
  if (res.data && res.data.length > 0) {
    const avg = Math.round(res.data.reduce((a, r) => a + r.score, 0) / res.data.length);
    document.getElementById('st-avg').textContent = avg + '%';
  }

  // 2. Load Leaderboard & Calculate XP
  const [usersRes, lCompRes, pCompRes, allRes] = await Promise.all([
    sb.from('users').select('id, full_name').eq('role', 'student'),
    sb.from('lecture_completions').select('*'),
    sb.from('practical_completions').select('*'),
    sb.from('results').select('*')
  ]);

  const students = usersRes.data || [];
  const lComps = lCompRes.data || [];
  const pComps = pCompRes.data || [];
  const results = allRes.data || [];

  // Calculate XP for all students
  let leaderboard = students.map(s => {
    let xp = 0;
    // +10 per lecture
    xp += lComps.filter(c => c.user_id === s.id).length * 10;
    // +20 per practical
    xp += pComps.filter(c => c.user_id === s.id).length * 20;
    // +Score per test
    const sTests = results.filter(r => r.user_id === s.id);
    sTests.forEach(t => { xp += t.score; });

    return { ...s, xp };
  });

  // Sort by XP descending
  leaderboard.sort((a, b) => b.xp - a.xp);

  // Update my own XP on UI
  const myData = leaderboard.find(s => s.id === currentUser?.id);
  document.getElementById('my-xp').textContent = myData ? myData.xp : 0;
  loadNotifications();

  // Render Top 3
  const lbContainer = document.getElementById('leaderboard-list');
  if (leaderboard.length === 0) {
    lbContainer.innerHTML = '<div style="text-align:center; padding:20px; color:#64748b;">Студенттер жоқ</div>';
    return;
  }

  lbContainer.innerHTML = leaderboard.slice(0, 3).map((s, idx) => {
    let rankColor = '#64748b';
    let rankBg = '#f1f5f9';
    if (idx === 0) { rankColor = '#eab308'; rankBg = '#fef08a'; } // Gold
    else if (idx === 1) { rankColor = '#94a3b8'; rankBg = '#e2e8f0'; } // Silver
    else if (idx === 2) { rankColor = '#d97706'; rankBg = '#fef3c7'; } // Bronze

    const isMe = s.id === currentUser?.id;

    return `
      <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 15px; border-bottom:1px solid #f1f5f9; ${isMe ? 'background:#f8fafc; border-radius:8px;' : ''}">
        <div style="display:flex; align-items:center; gap:12px">
          <div style="width:30px; height:30px; border-radius:50%; background:${rankBg}; color:${rankColor}; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:0.9rem;">
            ${idx + 1}
          </div>
          <div>
            <div style="font-weight:700; color:#1e293b; font-size:0.95rem">${s.full_name} ${isMe ? '<span style="font-size:0.7rem; color:#7E22CE; background:#f3e8ff; padding:2px 6px; border-radius:10px; margin-left:5px;">СІЗ</span>' : ''}</div>
          </div>
        </div>
        <div style="font-weight:800; color:#581c87; font-size:0.95rem">${s.xp} <span style="font-size:0.7rem; color:#94a3b8">XP</span></div>
      </div>
    `;
  }).join('');
}

// === Lectures ===
let completions = [];

async function loadLectures() {
  const status = await getLearningStatus();
  const { data } = await sb.from('lectures').select('*').order('created_at', { ascending: true });
  const container = document.getElementById('lec-list');
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><i data-lucide="book-open"></i><p>Лекциялар әлі қосылмаған</p></div>';
    lucide.createIcons();
    return;
  }

  container.classList.add('content-grid');
  container.innerHTML = data.map((item, idx) => {
    const isDone = status.lecComps.includes(item.id);
    const unlock = isItemUnlocked('lecture', item.id, status);
    
    return `
        <div class="content-card ${isDone ? 'done' : ''} ${!unlock.unlocked ? 'locked' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:start">
            <div class="card-icon" style="${isDone ? 'background:linear-gradient(135deg, #10b981 0%, #059669 100%)' : (!unlock.unlocked ? 'background:#f1f5f9; color:#cbd5e1;' : '')}">
              <i data-lucide="${isDone ? 'check-circle' : (!unlock.unlocked ? 'lock' : 'book')}"></i>
            </div>
            ${isDone ? '<span class="badge-done">Оқылды</span>' : (!unlock.unlocked ? '<span class="badge-locked" style="background:#f1f5f9; color:#94a3b8; font-size:0.7rem; padding:4px 8px; border-radius:10px; font-weight:700;">Жабық</span>' : '')}
          </div>
          <div class="card-info">
            <h3>${item.title}</h3>
            <p>${!unlock.unlocked ? unlock.reason : (item.content ? item.content.substring(0, 80) + '...' : 'Мазмұны жоқ')}</p>
          </div>
          <div class="card-actions" style="display:flex; gap:8px;">
            <button class="btn-read" style="flex:1; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none; filter:grayscale(1);' : ''}" onclick="viewLec(${JSON.stringify(item).replace(/"/g, '&quot;')})">
              <i data-lucide="${!unlock.unlocked ? 'lock' : 'eye'}"></i> ${isDone ? 'Қайта оқу' : 'Оқу'}
            </button>
            <button class="btn-icon" style="background:#f1f5f9; color:#64748b; border:1px solid #e2e8f0; border-radius:10px; width:44px; height:44px; display:flex; align-items:center; justify-content:center; transition:0.2s; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none;' : ''}" onclick="copyPublicLink('lecture', '${item.id}')" title="Сілтемені бөлісу">
              <i data-lucide="share-2" style="width:18px"></i>
            </button>
          </div>
        </div>
      `;
  }).join('');
  lucide.createIcons();
}

async function viewLec(l) {
  const status = await getLearningStatus();
  const unlock = isItemUnlocked('lecture', l.id, status);
  if (!unlock.unlocked) {
    toast("Бұл лекция әлі жабық!", false);
    return;
  }

  document.getElementById('lec-list').classList.add('hidden');
  document.getElementById('lec-view').classList.remove('hidden');
  document.getElementById('view-lec-title').textContent = l.title;
  document.getElementById('view-lec-content').innerHTML = (l.content || "").replace(/\n/g, '<br>');

  const isDone = completions.includes(l.id);
  const actionDiv = document.getElementById('view-lec-link');

  const topActions = document.getElementById('lec-top-actions');
  topActions.innerHTML = isDone
    ? '<span class="badge-done" style="padding: 8px 16px;"><i data-lucide="check-circle"></i> Оқылды</span>'
    : '';

  actionDiv.innerHTML = isDone
    ? '<div class="done-msg"><i data-lucide="check-circle"></i> Сіз бұл лекцияны оқып бітірдіңіз</div>'
    : `<button class="btn-primary" onclick="markLecDone('${l.id}')"><i data-lucide="check"></i> Оқып бітірдім</button>`;

  if (l.file_url) {
    actionDiv.innerHTML += `
      ${window.getEmbedHtml ? window.getEmbedHtml(l.file_url) : ''}
      <a href="javascript:void(0)" onclick="downloadWithTitle('${l.file_url}', '${l.title.replace(/'/g, "\\'")}')" class="btn-secondary" style="margin-top:20px; display:flex; text-decoration:none; align-items:center; justify-content:center; gap:8px">
      <i data-lucide="download"></i> Файлды жүктеу
    </a>`;
  }
  lucide.createIcons();
}

window.markLecDone = async function (id) {
  showLoader();
  const { error } = await sb.from('lecture_completions').insert({ user_id: currentUser.id, lecture_id: id });
  hideLoader();
  if (error) toast("Қате: " + error.message, false);
  else {
    toast("Керемет! Лекция аяқталды", true);
    loadLectures();
    showLecList();
  }
}
window.showLecList = () => { document.getElementById('lec-view').classList.add('hidden'); document.getElementById('lec-list').classList.remove('hidden'); }

// === Practicals ===

async function loadPracticals() {
  const status = await getLearningStatus();
  const { data } = await sb.from('practicals').select('*').order('created_at', { ascending: true });
  const container = document.getElementById('prac-list');
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><i data-lucide="flask-conical"></i><p>Практикалық жұмыстар жоқ</p></div>';
    lucide.createIcons();
    return;
  }

  container.classList.add('content-grid');
  container.innerHTML = data.map((item, idx) => {
    const isDone = status.pracComps.includes(item.id);
    const unlock = isItemUnlocked('practical', item.id, status);

    return `
      <div class="content-card ${isDone ? 'done' : ''} ${!unlock.unlocked ? 'locked' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:start">
          <div class="card-icon" style="${isDone ? 'background:linear-gradient(135deg, #10b981 0%, #059669 100%)' : (!unlock.unlocked ? 'background:#f1f5f9; color:#cbd5e1;' : '')}">
            <i data-lucide="${isDone ? 'check-circle' : (!unlock.unlocked ? 'lock' : 'flask-conical')}"></i>
          </div>
          ${isDone ? `<span class="badge-done">${status.pracResults[item.id]?.grade ? status.pracResults[item.id].grade + ' балл' : 'Жүктелді'}</span>` : (!unlock.unlocked ? '<span class="badge-locked" style="background:#f1f5f9; color:#94a3b8; font-size:0.7rem; padding:4px 8px; border-radius:10px; font-weight:700;">Жабық</span>' : '')}
        </div>
        <div class="card-info">
          <h3>${item.title}</h3>
          <p>${!unlock.unlocked ? unlock.reason : (isDone ? '<span style="color:#059669; font-weight:700;">Тапсырма сәтті орындалды!</span>' : (item.content ? item.content.substring(0, 80) + '...' : 'Мазмұны жоқ'))}</p>
        </div>
        <div class="card-actions" style="display:flex; gap:8px;">
          <button class="btn-read" style="flex:1; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none; filter:grayscale(1);' : ''}" onclick="viewPrac(${JSON.stringify(item).replace(/"/g, '&quot;')})">
            <i data-lucide="${!unlock.unlocked ? 'lock' : 'eye'}"></i> ${isDone ? 'Нәтижені көру' : 'Тапсырманы орындау'}
          </button>
          <button class="btn-icon" style="background:#f1f5f9; color:#64748b; border:1px solid #e2e8f0; border-radius:10px; width:44px; height:44px; display:flex; align-items:center; justify-content:center; transition:0.2s; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none;' : ''}" onclick="copyPublicLink('practical', '${item.id}')" title="Сілтемені бөлісу">
            <i data-lucide="share-2" style="width:18px"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
  lucide.createIcons();
}

async function viewPrac(p) {
  const status = await getLearningStatus();
  const unlock = isItemUnlocked('practical', p.id, status);
  if (!unlock.unlocked) {
    toast("Бұл тапсырма әлі жабық!", false);
    return;
  }

  document.getElementById('prac-list').classList.add('hidden');
  document.getElementById('prac-view').classList.remove('hidden');
  document.getElementById('view-prac-title').textContent = p.title;
  document.getElementById('view-prac-content').innerHTML = (p.content || "").replace(/\n/g, '<br>');

  const comp = status.pracResults[p.id];
  const actionDiv = document.getElementById('view-prac-link');

  if (comp) {
    let html = `<div class="done-msg" style="background:#dcfce7; color:#166534; padding:15px; border-radius:12px; margin-bottom:20px; display:flex; align-items:center; gap:10px; font-weight:700;"><i data-lucide="check-circle"></i> Сіз бұл тапсырмаға жауап жібердіңіз.</div>`;

    if (comp.grade) {
      html += `
        <div style="margin-top:15px; padding:20px; background:#ecfdf5; border:1px solid #10b981; border-radius:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h4 style="color:#059669; margin:0; display:flex; align-items:center; gap:8px;"><i data-lucide="award"></i> Мұғалім бағасы</h4>
            <span style="background:#059669; color:white; padding:4px 12px; border-radius:20px; font-weight:800;">${comp.grade} / 100</span>
          </div>
          ${comp.feedback ? `<div style="background:white; padding:10px; border-radius:8px; font-size:0.9rem; color:#064e3b; margin-top:10px;">${comp.feedback}</div>` : ''}
        </div>
      `;
    } else {
      html += `<div style="margin-top:15px; font-size:0.9rem; color:#64748b; display:flex; align-items:center; gap:8px;"><i data-lucide="clock"></i> Мұғалімнің тексеруін күтуде...</div>`;
    }

    if (p.file_url) {
      html += `<div style="margin-top:20px;"><a href="javascript:void(0)" onclick="downloadWithTitle('${p.file_url}', '${p.title.replace(/'/g, "\\'")}')" class="btn-secondary" style="display:inline-block;text-decoration:none;"><i data-lucide="download"></i> Сабақ материалын жүктеу</a></div>`;
    }

    actionDiv.innerHTML = html;
  } else {
    let html = '';
    if (p.file_url) {
      html += `
        ${window.getEmbedHtml ? window.getEmbedHtml(p.file_url) : ''}
        <div style="margin-top:20px; margin-bottom:30px;"><a href="javascript:void(0)" onclick="downloadWithTitle('${p.file_url}', '${p.title.replace(/'/g, "\\'")}')" class="btn-secondary" style="display:inline-flex; align-items:center; gap:8px; text-decoration:none;"><i data-lucide="download"></i> Сабақ материалын жүктеу</a></div>`;
    }

    html += `
      <div id="hw-upload-box" style="margin-top:20px; padding:30px; background:#f8fafc; border:2px dashed #cbd5e1; border-radius:16px; text-align:center; transition:all 0.3s ease;">
        <input type="file" id="hw-file" style="display:none;" onchange="
          const file = this.files[0];
          const box = document.getElementById('hw-upload-box');
          const nameSpan = document.getElementById('hw-file-name');
          if(file) {
            nameSpan.innerHTML = '<i data-lucide=&quot;file-check&quot; style=&quot;width:14px; margin-right:5px;&quot;></i>' + file.name;
            nameSpan.style.background = '#dcfce7';
            nameSpan.style.color = '#166534';
            box.style.borderColor = '#22c55e';
            box.style.background = '#f0fdf4';
            if(window.lucide) lucide.createIcons();
          } else {
            nameSpan.textContent = 'Файл таңдалмаған';
            nameSpan.style.background = '#f1f5f9';
            nameSpan.style.color = '#64748b';
            box.style.borderColor = '#cbd5e1';
            box.style.background = '#f8fafc';
          }
        ">
        <label for="hw-file" style="cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:10px;">
          <div style="width:64px; height:64px; background:white; border-radius:50%; box-shadow:0 4px 6px -1px rgba(0,0,0,0.1); display:flex; align-items:center; justify-content:center; color:#7E22CE; margin-bottom:5px;">
            <i data-lucide="cloud-upload" style="width:32px; height:32px;"></i>
          </div>
          <div style="font-size:1.1rem; font-weight:800; color:#1e293b;">Жауапты жүктеу</div>
          <div style="font-size:0.85rem; color:#64748b; max-width:250px;">Осы жерді басып файлын таңдаңыз (PDF, DOCX, JPG т.б.)</div>
          <div id="hw-file-name" style="margin-top:10px; font-weight:700; color:#64748b; background:#e2e8f0; padding:6px 16px; border-radius:20px; font-size:0.8rem; display:flex; align-items:center; justify-content:center;">Файл таңдалмаған</div>
        </label>
        <button class="btn-primary" style="margin-top:25px; width:100%; padding:14px; font-size:1rem; border-radius:12px; box-shadow:0 4px 12px rgba(88,28,135,0.25);" onclick="submitHomework('${p.id}')">
          <i data-lucide="send"></i> Тапсырманы жіберу
        </button>
      </div>
    `;

    actionDiv.innerHTML = html;
  }

  lucide.createIcons();
}

window.submitHomework = async function (pracId) {
  const fileInput = document.getElementById('hw-file');
  if (!fileInput.files || fileInput.files.length === 0) {
    return toast("Өтінеміз, жіберетін файлды таңдаңыз!", false);
  }

  showLoader();
  try {
    const file = fileInput.files[0];
    const fileExt = file.name.split('.').pop();
    const fileName = `hw_${currentUser.id}_${pracId}_${Date.now()}.${fileExt}`;

    // Upload to 'files' bucket
    const { data: uploadData, error: uploadErr } = await sb.storage.from('files').upload(fileName, file);

    if (uploadErr) {
      if (uploadErr.message.includes('Bucket not found')) {
        throw new Error("Админ 'files' деген Storage Bucket құруы керек.");
      }
      throw uploadErr;
    }

    const fileUrl = sb.storage.from('files').getPublicUrl(fileName).data.publicUrl;

    const { error } = await sb.from('practical_completions').insert({
      user_id: currentUser.id,
      practical_id: pracId,
      file_url: fileUrl,
      status: 'pending'
    });

    if (error) throw error;

    toast("Жауап сәтті жіберілді!", true);
    loadPracticals();
    showPracList();
    loadStats(); // Update XP
  } catch (err) {
    toast("Қате: " + err.message, false);
  } finally {
    hideLoader();
  }
}

window.showPracList = () => { document.getElementById('prac-view').classList.add('hidden'); document.getElementById('prac-list').classList.remove('hidden'); }

// === Tests ===
let currentTest = null;
async function loadTests() {
  document.getElementById('test-run').classList.add('hidden');
  document.getElementById('test-result').classList.add('hidden');
  document.getElementById('test-list').classList.remove('hidden');

  const status = await getLearningStatus();
  const { data } = await sb.from('tests').select('*').order('created_at', { ascending: true });
  const tests = (data || []).filter(t => !t.is_final);
  const container = document.getElementById('test-list');
  
  if (!tests || tests.length === 0) {
    container.classList.remove('content-grid');
    container.innerHTML = '<div class="empty-state"><i data-lucide="clipboard-list"></i><p>Тесттер әлі қосылмаған</p></div>';
    if (window.lucide) lucide.createIcons();
    return;
  }

  container.classList.add('content-grid');
  container.innerHTML = tests.map((item, idx) => {
    const isDone = status.testComps.includes(item.id);
    const unlock = isItemUnlocked('test', item.id, status);

    return `
      <div class="content-card ${isDone ? 'done' : ''} ${!unlock.unlocked ? 'locked' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:start">
          <div class="card-icon" style="${isDone ? 'background:linear-gradient(135deg, #10b981 0%, #059669 100%)' : (!unlock.unlocked ? 'background:#f1f5f9; color:#cbd5e1;' : '')}">
            <i data-lucide="${isDone ? 'check-circle' : (!unlock.unlocked ? 'lock' : 'clipboard-list')}"></i>
          </div>
          ${isDone ? `<span class="badge-done" style="background:#dcfce7; color:#059669; border:1px solid #10b981;">${status.testResults[item.id]?.score}% нәтиже</span>` : (!unlock.unlocked ? '<span class="badge-locked" style="background:#f1f5f9; color:#94a3b8; font-size:0.7rem; padding:4px 8px; border-radius:10px; font-weight:700;">Жабық</span>' : '')}
        </div>
        <div class="card-info">
          <h3>${item.title}</h3>
          <p>${!unlock.unlocked ? unlock.reason : (isDone ? '<span style="color:#059669; font-weight:700;">Тест сәтті тапсырылды!</span>' : (item.questions ? item.questions.length + ' сұрақ' : 'Сұрақтар жоқ'))}</p>
        </div>
        <div class="card-actions" style="display:flex; gap:8px;">
          <button class="btn-read" style="flex:1; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none; filter:grayscale(1);' : ''}" onclick="startTest(${JSON.stringify(item).replace(/"/g, '&quot;')})">
            <i data-lucide="${!unlock.unlocked ? 'lock' : 'play-circle'}"></i> ${isDone ? 'Қайта тапсыру' : 'Тестті бастау'}
          </button>
          <button class="btn-icon" style="background:#f1f5f9; color:#64748b; border:1px solid #e2e8f0; border-radius:10px; width:44px; height:44px; display:flex; align-items:center; justify-content:center; transition:0.2s; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none;' : ''}" onclick="copyPublicLink('test', '${item.id}')" title="Сілтемені бөлісу">
            <i data-lucide="share-2" style="width:18px"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
  if (window.lucide) lucide.createIcons();
}
async function startTest(t) {
  const status = await getLearningStatus();
  const unlock = isItemUnlocked('test', t.id, status);
  if (!unlock.unlocked) {
    toast("Бұл тест әлі жабық!", false);
    return;
  }

  currentTest = t;
  document.getElementById('test-list').classList.add('hidden');
  document.getElementById('test-run').classList.remove('hidden');
  const cont = document.getElementById('test-content');
  cont.innerHTML = '';

  t.questions.forEach((q, i) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.style.cssText = 'margin-bottom:24px; padding:24px; background:white; border:1px solid #e2e8f0; border-radius:16px; cursor:default';

    const options = [
      { key: 'A', val: q.a },
      { key: 'B', val: q.b },
      { key: 'C', val: q.c },
      { key: 'D', val: q.d }
    ];

    div.innerHTML = `
      <p style="font-weight:700; margin-bottom:20px; font-size:1.15rem; color:#1e293b; line-height:1.5">${i + 1}. ${q.text}</p>
      <div style="display:flex; flex-direction:column; gap:12px">
        ${options.map(opt => `
          <label class="test-option" style="display:flex; align-items:center; gap:12px; padding:16px; border:2px solid #f1f5f9; border-radius:12px; cursor:pointer; transition:all 0.2s">
            <input type="radio" name="q${i}" value="${opt.val.replace(/"/g, '&quot;')}" style="width:20px; height:20px; accent-color:#581c87"> 
            <span style="font-weight:800; color:#94a3b8; font-size:0.9rem">${opt.key}</span>
            <span style="font-weight:600; color:#334155">${opt.val}</span>
          </label>
        `).join('')}
      </div>
    `;
    cont.appendChild(div);
  });

  // Add CSS for hover effect if not exists
  if (!document.getElementById('test-style')) {
    const s = document.createElement('style');
    s.id = 'test-style';
    s.innerHTML = `
      .test-option:hover { border-color: #cbd5e1; background: #f8fafc; }
      .test-option:has(input:checked) { border-color: #581c87; background: #faf5ff; }
    `;
    document.head.appendChild(s);
  }
}
window.submitTest = async function () {
  const items = document.querySelectorAll('#test-content .item-card');
  let answered = 0;
  items.forEach((it, i) => { if (it.querySelector(`input[name="q${i}"]:checked`)) answered++; });

  if (answered < currentTest.questions.length) {
    return toast("Барлық сұраққа жауап беріңіз!", false);
  }

  let correct = 0;
  currentTest.questions.forEach((q, i) => {
    const sel = document.querySelector(`input[name="q${i}"]:checked`)?.value;
    if (sel === q.correct) correct++;
  });
  const score = Math.round((correct / currentTest.questions.length) * 100);

  showLoader();
  const { error } = await sb.from('results').insert({
    user_id: currentUser.id,
    test_id: currentTest.id,
    score
  });
  hideLoader();

  if (error) {
    console.error("Save Error:", error);
    return toast("Нәтижені сақтау мүмкін болмады: " + error.message, false);
  }

  document.getElementById('test-run').classList.add('hidden');
  document.getElementById('test-result').classList.remove('hidden');
  document.getElementById('res-score').textContent = score + '%';
  document.getElementById('res-msg').textContent = `${currentTest.questions.length} сұрақтың ${correct}-іне дұрыс жауап бердіңіз.`;

  // Refresh results tab
  loadResults();
}

// === Final Exams ===
async function loadExams() {
  document.getElementById('exam-run').classList.add('hidden');
  document.getElementById('exam-result').classList.add('hidden');
  document.getElementById('exam-list').classList.remove('hidden');

  const status = await getLearningStatus();
  const { data } = await sb.from('tests').select('*').order('created_at', { ascending: true });
  const exams = (data || []).filter(t => t.is_final === true);
  const container = document.getElementById('exam-list');
  
  if (!exams || exams.length === 0) {
    container.innerHTML = '<div class="empty-state"><i data-lucide="award"></i><p>Қорытынды емтихан әлі қосылмаған</p></div>';
    if (window.lucide) lucide.createIcons();
    return;
  }

  // Check if we should show a centered "Locked" dashboard (if there's one exam and it's locked)
  const item = exams[0];
  const unlock = isItemUnlocked('exam', item.id, status);
  const isDone = status.testComps.includes(item.id);

  if (!unlock.unlocked && !isDone) {
    const lecCount = status.lectures.length;
    const lecDone = status.lecComps.length;
    const pracCount = status.practicals.length;
    const pracDone = status.pracComps.length;
    const testCount = status.tests.length;
    const testDone = status.testComps.length;

    const totalReq = lecCount + pracCount + testCount;
    const totalDone = lecDone + pracDone + testDone;
    const progress = totalReq > 0 ? Math.round((totalDone / totalReq) * 100) : 0;

    container.classList.remove('content-grid');
    container.innerHTML = `
      <div class="content-card" style="background:white; border:1px solid #e2e8f0; border-radius:24px; padding:35px 45px; max-width:750px; margin:0 auto; box-shadow:0 10px 25px -5px rgba(0,0,0,0.05); text-align:center;">
        <div style="width:50px; height:50px; background:#f1f5f9; border-radius:50%; display:flex; align-items:center; justify-content:center; margin:0 auto 15px;">
          <i data-lucide="lock" style="width:24px; color:#94a3b8"></i>
        </div>
        <h3 style="color:#1e293b; font-size:1.5rem; font-weight:800; margin-bottom:10px;">Емтихан әзірге жабық</h3>
        <p style="color:#64748b; font-size:1rem; margin-bottom:25px;">Қорытынды емтиханды бастау үшін алдымен оқу бағдарламасын толық аяқтауыңыз қажет.</p>

        <div style="margin-bottom:30px; background:#f8fafc; padding:20px; border-radius:16px; border:1px solid #f1f5f9; text-align:left;">
          <div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:1rem;">
            <span style="font-weight:700; color:#1e293b;">Дайындық деңгейі</span>
            <span style="font-weight:800; color:#581c87; font-size:1.2rem;">${progress}%</span>
          </div>
          <div style="width:100%; height:12px; background:white; border-radius:6px; overflow:hidden; box-shadow:inset 0 1px 2px rgba(0,0,0,0.05);">
            <div style="width:${progress}%; height:100%; background:linear-gradient(90deg, #7E22CE, #581c87); transition:width 1s ease;"></div>
          </div>
        </div>

        <div class="status-cards-grid exam-grid" style="margin-top:20px !important;">
          <div class="status-card" style="padding:15px 12px !important; background:white !important; border-radius:16px !important; border:1px solid #e2e8f0 !important; flex-direction:column !important; text-align:center !important; gap:10px !important; height:100% !important;">
            <div style="width:36px; height:36px; background:#faf5ff; color:#581c87; border-radius:10px; display:flex; align-items:center; justify-content:center; margin:0 auto;">
              <i data-lucide="book-open" style="width:18px"></i>
            </div>
            <span style="font-weight:700; color:#1e293b; font-size:0.85rem; display:block;">Лекциялар</span>
            <span style="font-weight:800; color:#581c87; font-size:1rem;">${lecDone} / ${lecCount}</span>
          </div>
          <div class="status-card" style="padding:15px 12px !important; background:white !important; border-radius:16px !important; border:1px solid #e2e8f0 !important; flex-direction:column !important; text-align:center !important; gap:10px !important; height:100% !important;">
            <div style="width:36px; height:36px; background:#f5f3ff; color:#7c3aed; border-radius:10px; display:flex; align-items:center; justify-content:center; margin:0 auto;">
              <i data-lucide="flask-conical" style="width:18px"></i>
            </div>
            <span style="font-weight:700; color:#1e293b; font-size:0.85rem; display:block;">Практикалар</span>
            <span style="font-weight:800; color:#7c3aed; font-size:1rem;">${pracDone} / ${pracCount}</span>
          </div>
          <div class="status-card" style="padding:15px 12px !important; background:white !important; border-radius:16px !important; border:1px solid #e2e8f0 !important; flex-direction:column !important; text-align:center !important; gap:10px !important; height:100% !important;">
            <div style="width:36px; height:36px; background:#f0fdf4; color:#16a34a; border-radius:10px; display:flex; align-items:center; justify-content:center; margin:0 auto;">
              <i data-lucide="clipboard-list" style="width:18px"></i>
            </div>
            <span style="font-weight:700; color:#1e293b; font-size:0.85rem; display:block;">Тесттер</span>
            <span style="font-weight:800; color:#16a34a; font-size:1rem;">${testDone} / ${testCount}</span>
          </div>
          <div class="status-card" style="padding:15px 12px !important; background:${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? '#ecfdf5' : '#fff7ed'} !important; border-radius:16px !important; border:1px solid ${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? '#10b981' : '#fdba74'} !important; flex-direction:column !important; text-align:center !important; gap:10px !important; height:100% !important;">
            <div style="width:36px; height:36px; background:${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? '#10b981' : '#f97316'}; color:white; border-radius:10px; display:flex; align-items:center; justify-content:center; margin:0 auto;">
              <i data-lucide="${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? 'award' : 'lock'}" style="width:18px"></i>
            </div>
            <span style="font-weight:700; color:${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? '#065f46' : '#9a3412'}; font-size:0.85rem; display:block;">Статус</span>
            <span style="font-weight:900; color:${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? '#059669' : '#ea580c'}; font-size:0.9rem;">${lecDone >= lecCount && pracDone >= pracCount && testDone >= testCount ? 'АШЫҚ' : 'ЖАБЫҚ'}</span>
          </div>
        </div>

        <button class="btn-primary" style="opacity:0.6; cursor:not-allowed; background:#94a3b8; border:none; padding:15px 40px; font-size:1.1rem; border-radius:12px; display:inline-flex; align-items:center; gap:12px;">
          <i data-lucide="lock"></i> Емтиханды бастау
        </button>
      </div>
    `;
  } else {
    container.classList.add('content-grid');
    container.innerHTML = exams.map((item, idx) => {
      const isDone = status.testComps.includes(item.id);
      const unlock = isItemUnlocked('exam', item.id, status);

      return `
        <div class="content-card ${isDone ? 'done' : ''} ${!unlock.unlocked ? 'locked' : ''}" style="${isDone ? 'border-color:#7E22CE;' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:start">
            <div class="card-icon" style="${isDone ? 'background:linear-gradient(135deg, #7E22CE 0%, #581c87 100%)' : (!unlock.unlocked ? 'background:#f1f5f9; color:#cbd5e1;' : 'background:linear-gradient(135deg, #4f46e5 0%, #4338ca 100%); color:white;')}">
              <i data-lucide="${isDone ? 'check-circle' : (!unlock.unlocked ? 'lock' : 'award')}"></i>
            </div>
            ${isDone ? `<span class="badge-done" style="background:#f3e8ff; color:#3b0764; border:1px solid #7E22CE;">${status.testResults[item.id]?.score}% нәтиже</span>` : (!unlock.unlocked ? '<span class="badge-locked" style="background:#f1f5f9; color:#94a3b8; font-size:0.7rem; padding:4px 8px; border-radius:10px; font-weight:700;">Жабық</span>' : '<span class="badge-new" style="background:#fef3c7; color:#92400e; font-size:0.7rem; padding:4px 8px; border-radius:10px; font-weight:700;">Қолжетімді</span>')}
          </div>
          <div class="card-info">
            <h3 style="color:#1e293b; font-family:'Outfit';">${item.title}</h3>
            <p>${!unlock.unlocked ? unlock.reason : (isDone ? '<span style="color:#581c87; font-weight:700;">Емтихан сәтті тапсырылды!</span>' : 'Сертификат алу үшін осы емтиханды тапсыруыңыз қажет.')}</p>
          </div>
          <div class="card-actions">
            <button class="btn-read" style="width:100%; ${!unlock.unlocked ? 'opacity:0.5; pointer-events:none; filter:grayscale(1);' : 'background:linear-gradient(135deg, #4f46e5, #7E22CE); border:none;'}" onclick="startExam(${JSON.stringify(item).replace(/"/g, '&quot;')})">
              <i data-lucide="${!unlock.unlocked ? 'lock' : 'play-circle'}"></i> ${isDone ? 'Қайта тапсыру' : 'Емтиханды бастау'}
            </button>
          </div>
        </div>
      `;
    }).join('');
  }
  if (window.lucide) lucide.createIcons();
}

async function startExam(t) {
  const status = await getLearningStatus();
  const unlock = isItemUnlocked('exam', t.id, status);
  if (!unlock.unlocked) {
    toast(unlock.reason, false);
    return;
  }
  currentTest = t;
  document.getElementById('exam-list').classList.add('hidden');
  document.getElementById('exam-run').classList.remove('hidden');
  
  const cont = document.getElementById('exam-content');
  cont.innerHTML = '';
  t.questions.forEach((q, i) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.style.cssText = 'margin-bottom:24px; padding:24px; background:white; border:1px solid #e2e8f0; border-radius:16px; cursor:default';
    div.innerHTML = `
      <div style="font-weight:700; color:#1e293b; margin-bottom:15px; font-size:1.1rem">
        <span style="color:#7E22CE; margin-right:8px">${i + 1}.</span> ${q.text}
      </div>
      <div style="display:flex; flex-direction:column; gap:12px">
        ${['a', 'b', 'c', 'd'].map(opt => q[opt] ? `
          <label style="display:flex; align-items:center; gap:12px; padding:12px 16px; border:1px solid #e2e8f0; border-radius:12px; cursor:pointer; transition:all 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
            <input type="radio" name="eq${i}" value="${q[opt]}" style="width:18px; height:18px; cursor:pointer">
            <span style="font-size:0.95rem; color:#475569"><b style="margin-right:5px">${opt.toUpperCase()})</b> ${q[opt]}</span>
          </label>
        ` : '').join('')}
      </div>
    `;
    cont.appendChild(div);
  });
}

window.submitExam = async function () {
  const items = document.querySelectorAll('#exam-content .item-card');
  let answered = 0;
  items.forEach((it, i) => { if (it.querySelector(`input[name="eq${i}"]:checked`)) answered++; });

  if (answered < currentTest.questions.length) {
    return toast("Барлық сұраққа жауап беріңіз!", false);
  }

  let correct = 0;
  currentTest.questions.forEach((q, i) => {
    const sel = document.querySelector(`input[name="eq${i}"]:checked`)?.value;
    if (sel === q.correct) correct++;
  });
  const score = Math.round((correct / currentTest.questions.length) * 100);

  showLoader();
  const { error } = await sb.from('results').insert({
    user_id: currentUser.id,
    test_id: currentTest.id,
    score
  });
  hideLoader();

  if (error) return toast("Қате: " + error.message, false);

  document.getElementById('exam-run').classList.add('hidden');
  document.getElementById('exam-result').classList.remove('hidden');
  document.getElementById('exam-res-score').textContent = score + '%';
  document.getElementById('exam-res-msg').textContent = score >= 50 ? 'Құттықтаймыз! Сіз емтиханды сәтті тапсырдыңыз.' : 'Өкінішке орай, шекті балл жиналмады. Қайта көріңіз.';
  
  loadStats();
}

window.showExamList = () => {
  document.getElementById('exam-run').classList.add('hidden');
  document.getElementById('exam-result').classList.add('hidden');
  document.getElementById('exam-list').classList.remove('hidden');
  loadExams();
}
window.showTestList = () => { document.getElementById('test-result').classList.add('hidden'); document.getElementById('test-run').classList.add('hidden'); document.getElementById('test-list').classList.remove('hidden'); }

// === Results ===
async function loadResults() {
  const { data } = await sb.from('results').select('*, tests(title)').eq('user_id', currentUser.id).order('created_at', { ascending: false });
  const body = document.getElementById('results-table-body');
  if (!data || data.length === 0) {
    body.innerHTML = '<tr><td colspan="4"><div class="empty-state"><i data-lucide="bar-chart-3"></i><p>Нәтижелер жоқ</p></div></td></tr>';
    if (window.lucide) lucide.createIcons();
    return;
  }
  body.innerHTML = data.map(r => {
    const score = r.score || 0;
    let badgeStyle = 'background:#fef2f2; color:#ef4444; border:1px solid #fee2e2;';
    if (score >= 80) badgeStyle = 'background:#f0fdf4; color:#16a34a; border:1px solid #dcfce7;';
    else if (score >= 50) badgeStyle = 'background:#fffbeb; color:#d97706; border:1px solid #fef3c7;';

    return `
      <tr class="table-row-hover">
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:36px; height:36px; background:#f1f5f9; border-radius:10px; display:flex; align-items:center; justify-content:center; color:#64748b;">
              <i data-lucide="file-text" style="width:18px"></i>
            </div>
            <div style="font-weight:700; color:#1e293b; font-size:1rem;">${r.tests?.title || 'Өшірілген тест'}</div>
          </div>
        </td>
        <td>
          <span style="display:inline-flex; align-items:center; gap:6px; padding:6px 14px; border-radius:20px; font-weight:800; font-size:0.85rem; ${badgeStyle}">
            ${score} ұпай
          </span>
        </td>
        <td style="color:#64748b; font-size:0.9rem; font-weight:500;">
          <div style="display:flex; align-items:center; gap:8px;">
            <i data-lucide="calendar" style="width:14px; opacity:0.6"></i>
            ${new Date(r.created_at).toLocaleDateString('kk-KZ')}
          </div>
        </td>
      </tr>
    `;
  }).join('');
  if (window.lucide) lucide.createIcons();
}

// === Settings ===
window.changePass = async function () {
  const p1 = document.getElementById('new-pass').value;
  const p2 = document.getElementById('confirm-pass').value;
  if (!p1 || p1.length < 6) { toast("Пароль кемінде 6 символ", false); return; }
  if (p1 !== p2) { toast("Сәйкес емес", false); return; }
  showLoader();
  const { error } = await sb.auth.updateUser({ password: p1 });
  hideLoader();
  if (error) toast(error.message, false); else { toast("Өзгертілді!", true); document.getElementById('new-pass').value = ''; document.getElementById('confirm-pass').value = ''; }
}

// === Learning Path Logic ===
async function getLearningStatus() {
  const [lecs, pracs, allTestsRaw, lComp, pComp, tRes] = await Promise.all([
    sb.from('lectures').select('id, title').order('created_at', { ascending: true }),
    sb.from('practicals').select('id, title').order('created_at', { ascending: true }),
    sb.from('tests').select('id, title, is_final').order('created_at', { ascending: true }),
    sb.from('lecture_completions').select('lecture_id').eq('user_id', currentUser.id),
    sb.from('practical_completions').select('practical_id, grade, status').eq('user_id', currentUser.id),
    sb.from('results').select('test_id, score').eq('user_id', currentUser.id)
  ]);

  const allTests = allTestsRaw.data || [];
  const tests = allTests.filter(t => !t.is_final);
  const exams = allTests.filter(t => t.is_final === true);

  const testResults = {};
  (tRes.data || []).forEach(r => testResults[r.test_id] = r);

  const pracResults = {};
  (pComp.data || []).forEach(p => pracResults[p.practical_id] = p);

  return {
    lectures: lecs.data || [],
    practicals: pracs.data || [],
    tests: tests,
    exams: exams,
    lecComps: (lComp.data || []).map(c => c.lecture_id),
    pracComps: (pComp.data || []).map(c => c.practical_id),
    testComps: (tRes.data || []).map(c => c.test_id),
    testResults,
    pracResults
  };
}

function isItemUnlocked(type, id, status) {
  // Find index in its own list
  const lIdx = status.lectures.findIndex(l => l.id === id);
  const pIdx = status.practicals.findIndex(p => p.id === id);
  const tIdx = status.tests.findIndex(t => t.id === id);

  if (type === 'lecture') {
    if (lIdx === 0) return { unlocked: true }; // First lecture is always unlocked
    // Lecture i is unlocked if Test i-1 is completed
    const prevTest = status.tests[lIdx - 1];
    if (prevTest) {
      if (!status.testComps.includes(prevTest.id)) {
        return { unlocked: false, reason: `Бұл лекцияны ашу үшін алдымен "${prevTest.title}" тестін тапсырыңыз` };
      }
    } else {
      const prevPrac = status.practicals[lIdx - 1];
      if (prevPrac && !status.pracComps.includes(prevPrac.id)) {
        return { unlocked: false, reason: `Бұл лекцияны ашу үшін алдымен "${prevPrac.title}" тапсырмасын орындаңыз` };
      }
      const prevLec = status.lectures[lIdx - 1];
      if (prevLec && !status.lecComps.includes(prevLec.id)) {
        return { unlocked: false, reason: `Бұл лекцияны ашу үшін алдымен "${prevLec.title}" лекциясын оқыңыз` };
      }
    }
  }

  if (type === 'practical') {
    // Practical i is unlocked if Lecture i is completed
    const currentLec = status.lectures[pIdx];
    if (currentLec && !status.lecComps.includes(currentLec.id)) {
      return { unlocked: false, reason: `Бұл тапсырманы ашу үшін алдымен "${currentLec.title}" лекциясын оқыңыз` };
    }
  }

  if (type === 'test') {
    // Test i is unlocked if Practical i is completed
    const currentPrac = status.practicals[tIdx];
    if (currentPrac && !status.pracComps.includes(currentPrac.id)) {
      return { unlocked: false, reason: `Бұл тестті ашу үшін алдымен "${currentPrac.title}" тапсырмасын орындаңыз` };
    } else {
      // Fallback to lecture
      const currentLec = status.lectures[tIdx];
      if (currentLec && !status.lecComps.includes(currentLec.id)) {
        return { unlocked: false, reason: `Бұл тестті ашу үшін алдымен "${currentLec.title}" лекциясын оқыңыз` };
      }
    }
  }

  if (type === 'exam') {
    // Check if ALL lectures are done
    const allLecsDone = status.lectures.every(l => status.lecComps.includes(l.id));
    if (!allLecsDone) return { unlocked: false, reason: "Емтиханды бастау үшін алдымен барлық лекцияларды оқып шығу керек" };
    if (!allPracsDone) return { unlocked: false, reason: "Емтиханды бастау үшін барлық практикалық жұмыстарды орындау керек" };
    if (!allTestsDone) return { unlocked: false, reason: "Емтиханды бастау үшін барлық аралық тесттерді тапсыру керек" };
  }

  if (type === 'certificate') {
    // Check if any Final Exam was passed (score >= 50)
    const passedExam = status.exams.some(ex => {
      const res = status.testResults[ex.id];
      return res && res.score >= 50;
    });
    if (!passedExam) return { unlocked: false, reason: "Сертификат алу үшін алдымен Қорытынды емтиханды сәтті тапсыруыңыз қажет" };
  }

  return { unlocked: true };
}

// === General ===
function showLoader() { document.getElementById('loader').classList.add('show'); }
function hideLoader() { document.getElementById('loader').classList.remove('show'); }

window.toggleSidebar = function () {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebar-overlay').classList.toggle('show');
}

window.doLogout = async function () { await sb.auth.signOut(); location.replace('index.html'); }
function toast(msg, ok) {
  const container = document.getElementById('toasts');
  container.innerHTML = '';
  const t = document.createElement('div');
  t.className = 'toast';
  t.style.borderLeftColor = ok ? '#10B981' : '#EF4444';
  t.innerHTML = `<i data-lucide="${ok ? 'check-circle' : 'alert-circle'}"></i><span>${msg}</span>`;
  container.appendChild(t);
  if (window.lucide) lucide.createIcons();
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(40px)'; t.style.transition = '.3s'; setTimeout(() => t.remove(), 300); }, 3500);
}


// === Certificates ===
window.loadCertificates = async function () {
  showLoader();
  try {
    const status = await getLearningStatus();
    const unlock = isItemUnlocked('certificate', null, status);
    const statusDiv = document.getElementById('cert-status');
    if (!statusDiv) return;

    const lecCount = status.lectures.length;
    const lecDone = status.lecComps.length;
    const pracCount = status.practicals.length;
    const pracDone = status.pracComps.length;
    const testCount = status.tests.length;
    const testDone = status.testComps.length;

    const totalReq = lecCount + pracCount + testCount;
    const totalDone = lecDone + pracDone + testDone;
    const progress = totalReq > 0 ? Math.round((totalDone / totalReq) * 100) : 0;

    if (unlock.unlocked) {
      statusDiv.innerHTML = `
        <div style="background:#ecfdf5; border:2px solid #10b981; border-radius:12px; padding:20px; max-width:400px; margin:0 auto; box-shadow:0 4px 6px -1px rgba(16,185,129,0.1); text-align:center;">
          <i data-lucide="award" style="width:40px; height:40px; color:#10b981; margin-bottom:10px;"></i>
          <h4 style="color:#059669; font-size:1.25rem; font-weight:800; margin-bottom:8px;">Құттықтаймыз!</h4>
          <p style="color:#166534; font-size:0.9rem; margin-bottom:15px; line-height:1.4;">Сіз курсты толық аяқтап, Қорытынды емтиханнан сәтті өттіңіз. Сертификатыңыз жүктеуге дайын!</p>
          <button class="btn-primary" style="width:100%; font-size:1rem; padding:12px; border-radius:10px; background:linear-gradient(135deg, #10b981 0%, #059669 100%); border:none; display:flex; align-items:center; justify-content:center; gap:8px; cursor:pointer;" onclick="generatePDF()">
            <i data-lucide="download" style="width:18px;"></i> Сертификатты жүктеу
          </button>
        </div>
      `;
    } else {
      const passedExam = status.exams.some(ex => (status.testResults[ex.id]?.score || 0) >= 50);
      statusDiv.innerHTML = `
        <div class="content-card" style="background:white; border:1px solid #e2e8f0; border-radius:24px; padding:35px 45px; max-width:750px; margin:0 auto; box-shadow:0 10px 25px -5px rgba(0,0,0,0.05);">
          <div style="text-align:center; margin-bottom:25px;">
            <div style="width:60px; height:60px; background:#f8fafc; border-radius:50%; display:flex; align-items:center; justify-content:center; margin:0 auto 15px;">
              <i data-lucide="lock" style="width:28px; color:#94a3b8"></i>
            </div>
            <h4 style="color:#1e293b; font-size:1.5rem; font-weight:800; margin-bottom:8px;">Сертификат әзірге жабық</h4>
            <p style="color:#64748b; font-size:1rem; margin-bottom:0;">Оны алу үшін барлық кезеңдерді аяқтап, емтихан тапсыру керек.</p>
          </div>

          <div style="margin-bottom:10px; background:#f8fafc; padding:20px; border-radius:16px; border:1px solid #f1f5f9;">
            <div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:1rem;">
              <span style="font-weight:700; color:#1e293b;">Жалпы курс прогресі</span>
              <span style="font-weight:800; color:#581c87; font-size:1.2rem;">${progress}%</span>
            </div>
            <div style="width:100%; height:12px; background:white; border-radius:6px; overflow:hidden; box-shadow:inset 0 1px 2px rgba(0,0,0,0.05);">
              <div style="width:${progress}%; height:100%; background:linear-gradient(90deg, #7E22CE, #581c87); transition:width 1s cubic-bezier(0.4, 0, 0.2, 1);"></div>
            </div>
          </div>
        </div>
      `;
    }
    if (window.lucide) lucide.createIcons();
  } catch (err) {
    console.error(err);
    toast("Мәліметтерді жүктеу қатесі", false);
  } finally {
    hideLoader();
  }
}

window.generatePDF = () => {
  const dateStr = new Date().toLocaleDateString('kk-KZ');
  const certHtml = `
    <div style="width:800px; height:560px; padding:15px; background:white; position:relative; font-family:'Rubik', sans-serif; box-sizing:border-box; margin:0; top:0; left:0;">
      <div style="border: 8px solid #1e3a8a; outline: 3px solid #1e3a8a; outline-offset: -14px; background: #fffcf8; height: 100%; box-sizing: border-box; text-align: center; position: relative; padding: 40px 30px; margin:0;">
        
        <h1 style="color: #b91c1c; font-family: Georgia, serif; font-size: 3.5rem; letter-spacing: 4px; margin-top: 15px; margin-bottom: 35px; font-weight:900;">СЕРТИФИКАТ</h1>
        
        <p style="font-size: 1.1rem; color: #334155; margin-bottom: 15px;">Осы сертификат</p>
        
        <div style="font-family: Georgia, serif; font-size: 2.2rem; font-style: italic; font-weight: bold; color: #0f172a; border-bottom: 2px solid #64748b; display: inline-block; padding-bottom: 5px; min-width: 450px; margin-bottom: 30px;">
          ${currentUser.full_name}
        </div>
        
        <p style="font-size: 1.1rem; color: #334155; margin-bottom: 15px;">«Web платформада электронды оқыту» базалық курсын</p>
        
        <div style="font-size: 1.2rem; font-weight: 500; color: #1e293b; border-bottom: 2px solid #64748b; display: inline-block; padding-bottom: 5px; min-width: 550px; margin-bottom: 40px;">
          толық көлемде және сәтті аяқтағанын растайды
        </div>
        
        <div style="display: flex; justify-content: space-between; padding: 0 50px; position: absolute; bottom: 50px; width: 100%; box-sizing: border-box; left: 0;">
          <div style="text-align: center;">
            <div style="border-bottom: 2px solid #1e293b; width: 200px; height: 25px; display:flex; align-items:flex-end; justify-content:center; font-family:cursive; font-size:1.2rem; color:#581c87;">E-Learning</div>
            <p style="font-size: 0.85rem; color: #64748b; margin-top: 5px;">(Жоба Авторы)</p>
          </div>
          <div style="text-align: center;">
            <div style="border-bottom: 2px solid #1e293b; width: 200px; height: 25px; display:flex; align-items:flex-end; justify-content:center; font-size: 1.1rem; font-weight: 600;">${dateStr}</div>
            <p style="font-size: 0.85rem; color: #64748b; margin-top: 5px;">(Берілген күні)</p>
          </div>
        </div>

      </div>
    </div>
  `;

  const opt = {
    margin: 0,
    filename: `Сертификат_${currentUser.full_name.replace(/\s+/g, '_')}.pdf`,
    image: { type: 'jpeg', quality: 1 },
    html2canvas: { scale: 2, useCORS: true },
    jsPDF: { unit: 'px', format: [800, 560], orientation: 'landscape' }
  };

  showLoader();
  html2pdf().set(opt).from(certHtml).save().then(() => {
    hideLoader();
    toast("Сертификат сәтті жүктелді!", true);
  }).catch(err => {
    console.error(err);
    hideLoader();
    toast("Сертификат құру кезінде қате шықты", false);
  });
}


// === Notifications ===
async function loadNotifications() {
  const { data, error } = await sb.from('global_notifications').select('*').order('created_at', { ascending: false }).limit(3);
  const container = document.getElementById('notifications-container');
  if (!container) return;
  if (error || !data || data.length === 0) {
    container.innerHTML = '<div style="text-align:center; padding:15px; color:#64748b; font-size:0.9rem">Жаңа хабарлама жоқ</div>';
    return;
  }
  container.innerHTML = data.map(n => `
    <div style="background:#faf5ff; border:1px solid #e9d5ff; padding:15px; border-radius:12px; margin-bottom:15px; display:flex; gap:12px; align-items:start">
      <div style="background:#7E22CE; color:white; padding:8px; border-radius:8px; display:flex; align-items:center; justify-content:center;">
        <i data-lucide="bell" style="width:16px; height:16px"></i>
      </div>
      <div>
        <h4 style="margin:0 0 5px; color:#1e3a8a; font-size:1rem;">Админ хабарламасы</h4>
        <p style="margin:0; color:#3b0764; font-size:0.9rem; line-height:1.4">${n.message}</p>
        <span style="font-size:0.75rem; color:#c084fc; display:block; margin-top:5px;">${new Date(n.created_at).toLocaleString('kk-KZ')}</span>
      </div>
    </div>
  `).join('');
  if (window.lucide) lucide.createIcons();
}

window.copyPublicLink = function (type, id) {
  const path = window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/'));
  const url = new URL(window.location.origin + path + '/viewer.html');
  url.searchParams.set('type', type);
  url.searchParams.set('id', id);

  navigator.clipboard.writeText(url.toString()).then(() => {
    toast("Көпшілікке арналған сілтеме көшірілді!", true);
  }).catch(() => {
    toast("Сілтемені көшіру мүмкін болмады", false);
  });
}

window.getEmbedHtml = function (url) {
  if (!url) return '';
  const ext = url.split('.').pop().split('?')[0].toLowerCase();
  if (ext === 'pdf') {
    return `<iframe src="${url}" loading="lazy" style="width:100%; height:700px; border:1px solid #e2e8f0; border-radius:12px; margin-top:20px;"></iframe>`;
  } else if (['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext)) {
    return `<iframe src="https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}" loading="lazy" style="width:100%; height:600px; border:1px solid #e2e8f0; border-radius:12px; margin-top:20px;"></iframe>`;
  } else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
    return `<img src="${url}" loading="lazy" style="max-width:100%; border-radius:12px; margin-top:20px; border:1px solid #e2e8f0;">`;
  } else if (['mp4', 'webm', 'ogg'].includes(ext)) {
    return `<video controls src="${url}" style="width:100%; border-radius:12px; margin-top:20px; border:1px solid #e2e8f0;"></video>`;
  }
  return '';
};

window.downloadWithTitle = async function (url, title) {
  const ext = url.split('.').pop().split('?')[0];
  const filename = `${title.replace(/[^a-zA-Z0-9А-Яа-яҚқӨөҮүҰұІіҢңҒғ]/g, '_')}.${ext}`;
  try {
    toast("Файл жүктелуде...", true);
    const res = await fetch(url);
    if (!res.ok) throw new Error("Network response was not ok");
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(blobUrl);
    a.remove();
  } catch (err) {
    console.error(err);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
};

