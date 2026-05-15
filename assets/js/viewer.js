// assets/js/viewer.js

(async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const type = urlParams.get('type'); // 'lecture', 'practical', 'test'
  const id = urlParams.get('id');

  if (!type || !id) {
    showError("Қате сілтеме. Түрі немесе ID көрсетілмеген.");
    return;
  }

  try {
    // Check if admin is viewing
    const { data: { user } } = await sb.auth.getUser();
    if (user) {
      const { data: profile } = await sb.from('users').select('role').eq('id', user.id).single();
      if (profile && profile.role === 'admin') {
        const backBtn = document.querySelector('.back-btn');
        if (backBtn) {
          backBtn.href = 'admin.html';
          backBtn.innerHTML = '<i data-lucide="arrow-left" style="width: 18px; height: 18px;"></i> Админ панеліне қайту';
        }
        
        const adminActions = document.getElementById('admin-actions');
        if (adminActions) {
          adminActions.innerHTML = `
            <a href="admin.html?page=${type === 'test' ? 'tests' : type + 's'}&edit=${id}" class="back-btn" style="background: linear-gradient(135deg, #581c87 0%, #4c1d95 100%);">
              <i data-lucide="pencil" style="width: 18px; height: 18px;"></i>
              Өңдеу
            </a>
          `;
        }
        if (window.lucide) lucide.createIcons();
      }
    }

    let table = '';
    if (type === 'lecture') table = 'lectures';
    else if (type === 'practical') table = 'practicals';
    else if (type === 'test') table = 'tests';
    else { showError("Белгісіз тип: " + type); return; }

    const { data, error } = await sb.from(table).select('*').eq('id', id).single();

    if (error || !data) {
      console.error(error);
      showError("Мәлімет табылмады немесе қолжетімді емес.");
      return;
    }

    renderContent(type, data);
  } catch (err) {
    console.error(err);
    showError("Жүйелік қате орын алды.");
  } finally {
    document.getElementById('loader-full').style.opacity = '0';
    setTimeout(() => document.getElementById('loader-full').classList.add('hidden'), 300);
  }
})();

function renderContent(type, data) {
  const titleEl = document.getElementById('v-title');
  const contentEl = document.getElementById('v-content');
  const typeEl = document.getElementById('v-type');
  const fileArea = document.getElementById('v-file-area');

  document.getElementById('content-area').classList.remove('hidden');

  titleEl.textContent = data.title;

  if (type === 'lecture') {
    typeEl.textContent = "Лекция";
    typeEl.style.background = "#faf5ff";
    typeEl.style.color = "#581c87";
    if (data.content && data.content.trim() !== "") {
      contentEl.innerHTML = data.content.replace(/\n/g, '<br>');
      contentEl.style.display = "block";
    } else {
      contentEl.style.display = "none";
    }
    if (data.file_url) {
      const embedHtml = window.getEmbedHtml ? window.getEmbedHtml(data.file_url) : '';
      fileArea.innerHTML = `
        ${embedHtml}
        <a href="javascript:void(0)" onclick="downloadWithTitle('${data.file_url}', '${data.title.replace(/'/g, "\\'")}')" class="btn-primary" style="display:flex; justify-content:center; gap:8px; text-decoration:none; width:100%; margin-top:20px;">
          <i data-lucide="download"></i> Лекция материалын жүктеу
        </a>`;
    }
  }
  else if (type === 'practical') {
    typeEl.textContent = "Практикалық жұмыс";
    typeEl.style.background = "#ecfdf5";
    typeEl.style.color = "#059669";
    const contentText = data.content || data.description || "";
    if (contentText.trim() !== "") {
      contentEl.innerHTML = contentText.replace(/\n/g, '<br>');
      contentEl.style.display = "block";
    } else {
      contentEl.style.display = "none";
    }
    if (data.file_url) {
      const embedHtml = window.getEmbedHtml ? window.getEmbedHtml(data.file_url) : '';
      fileArea.innerHTML = `
        ${embedHtml}
        <a href="javascript:void(0)" onclick="downloadWithTitle('${data.file_url}', '${data.title.replace(/'/g, "\\'")}')" class="btn-primary" style="display:flex; justify-content:center; gap:8px; text-decoration:none; width:100%; margin-top:20px;">
          <i data-lucide="download"></i> Тапсырма файлын жүктеу
        </a>`;
    }
  }
  else if (type === 'test') {
    typeEl.textContent = "Тест (Сынақ режимі)";
    typeEl.style.background = "#fffbeb";
    typeEl.style.color = "#d97706";

    if (!data.questions || data.questions.length === 0) {
      contentEl.innerHTML = "<p>Бұл тестте сұрақтар жоқ.</p>";
    } else {
      window.currentTestQuestions = data.questions;
      let html = data.questions.map((q, i) => `
        <div class="q-card" id="q-card-${i}" style="margin-bottom:20px; padding:15px; border:1px solid #e2e8f0; border-radius:8px;">
          <div class="q-text" style="font-weight:600; margin-bottom:15px;">${i + 1}. ${q.text}</div>
          <div class="q-options" style="display:flex; flex-direction:column; gap:8px;">
            <label class="opt-label" style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:10px; border-radius:6px; border:1px solid #e2e8f0; transition:all 0.2s;">
              <input type="radio" name="q-${i}" value="a"> <span>A) ${q.a}</span>
            </label>
            <label class="opt-label" style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:10px; border-radius:6px; border:1px solid #e2e8f0; transition:all 0.2s;">
              <input type="radio" name="q-${i}" value="b"> <span>B) ${q.b}</span>
            </label>
            <label class="opt-label" style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:10px; border-radius:6px; border:1px solid #e2e8f0; transition:all 0.2s;">
              <input type="radio" name="q-${i}" value="c"> <span>C) ${q.c}</span>
            </label>
            <label class="opt-label" style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:10px; border-radius:6px; border:1px solid #e2e8f0; transition:all 0.2s;">
              <input type="radio" name="q-${i}" value="d"> <span>D) ${q.d}</span>
            </label>
          </div>
          <div id="q-feedback-${i}" style="margin-top:10px; font-weight:700; font-size:0.9rem;"></div>
        </div>
      `).join('');

      html += `
        <div style="margin-top:20px; text-align:center;">
          <button onclick="checkPublicTest()" class="btn-primary" style="padding:12px 30px; font-size:1.1rem; border:none; border-radius:8px; background:#581c87; color:white; cursor:pointer; font-weight:600;">Тексеру</button>
          <div id="test-result-area" style="margin-top:20px; font-size:1.2rem; font-weight:800;"></div>
        </div>
      `;
      contentEl.innerHTML = html;
    }
  }

  if (window.lucide) lucide.createIcons();
}

window.checkPublicTest = function () {
  const questions = window.currentTestQuestions;
  if (!questions) return;

  let score = 0;
  let allAnswered = true;

  questions.forEach((q, i) => {
    const selected = document.querySelector(`input[name="q-${i}"]:checked`);
    const feedback = document.getElementById(`q-feedback-${i}`);
    const card = document.getElementById(`q-card-${i}`);

    // Reset previous styles
    card.querySelectorAll('.opt-label').forEach(lbl => {
      lbl.style.borderColor = '#e2e8f0';
      lbl.style.background = 'transparent';
      lbl.style.borderWidth = '1px';
    });

    if (!selected) {
      allAnswered = false;
      feedback.textContent = "Жауап таңдалмаған!";
      feedback.style.color = "#f59e0b";
      return;
    }

    const valLetter = selected.value; // 'a', 'b', 'c', 'd'
    const selectedText = (q[valLetter] || '').trim().toLowerCase();
    const correctText = (q.correct || '').trim().toLowerCase();

    const selectedLabel = selected.closest('.opt-label');

    // Find the correct radio input
    let correctLetter = '';
    ['a', 'b', 'c', 'd'].forEach(letter => {
      if ((q[letter] || '').trim().toLowerCase() === correctText) {
        correctLetter = letter;
      }
    });

    const correctInput = document.querySelector(`input[name="q-${i}"][value="${correctLetter}"]`);
    const correctLabel = correctInput ? correctInput.closest('.opt-label') : null;

    if (selectedText === correctText) {
      score++;
      feedback.textContent = "Дұрыс!";
      feedback.style.color = "#10b981";
      selectedLabel.style.borderColor = "#10b981";
      selectedLabel.style.background = "#ecfdf5";
      selectedLabel.style.borderWidth = "2px";
    } else {
      feedback.textContent = `Қате! Дұрыс жауабы: ${q.correct}`;
      feedback.style.color = "#ef4444";
      selectedLabel.style.borderColor = "#ef4444";
      selectedLabel.style.background = "#fef2f2";
      selectedLabel.style.borderWidth = "2px";

      if (correctLabel) {
        correctLabel.style.borderColor = "#10b981";
        correctLabel.style.borderWidth = "2px";
      }
    }
  });

  if (!allAnswered) {
    const resArea = document.getElementById('test-result-area');
    resArea.innerHTML = 'Барлық сұрақтарға жауап беріңіз!';
    resArea.style.color = '#f59e0b';
    return;
  }

  const percentage = Math.round((score / questions.length) * 100);
  const resArea = document.getElementById('test-result-area');
  resArea.innerHTML = `Нәтиже: ${score} / ${questions.length} (${percentage}%)`;
  resArea.style.color = percentage >= 70 ? "#10b981" : (percentage >= 50 ? "#f59e0b" : "#ef4444");

  // Disable inputs after successful check
  document.querySelectorAll('input[type="radio"]').forEach(inp => inp.disabled = true);
};

function showError(msg) {
  document.getElementById('error-area').classList.remove('hidden');
  document.getElementById('err-msg').textContent = msg;
}

window.getEmbedHtml = function (url) {
  if (!url) return '';
  const ext = url.split('.').pop().split('?')[0].toLowerCase();
  if (ext === 'pdf') {
    return `<iframe src="${url}" loading="lazy" style="width:100%; height:600px; border:1px solid #e2e8f0; border-radius:12px; margin-top:15px;"></iframe>`;
  } else if (['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext)) {
    return `<iframe src="https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}" loading="lazy" style="width:100%; height:600px; border:1px solid #e2e8f0; border-radius:12px; margin-top:15px; background: #fff;"></iframe>`;
  } else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
    return `<img src="${url}" loading="lazy" style="max-width:100%; border-radius:12px; margin-top:15px; border:1px solid #e2e8f0;">`;
  } else if (['mp4', 'webm', 'ogg'].includes(ext)) {
    return `<video controls src="${url}" style="width:100%; border-radius:12px; margin-top:15px; border:1px solid #e2e8f0;"></video>`;
  }
  return '';
};

window.downloadWithTitle = async function (url, title) {
  const ext = url.split('.').pop().split('?')[0];
  const filename = `${title}.${ext}`;
  try {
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
