// js/auth.js

// Init icons
document.addEventListener("DOMContentLoaded", function() {
  if (window.lucide) lucide.createIcons();
});

// Check session
(async function() {
  try {
    const { data: { user } } = await sb.auth.getUser();
    if (user) {
      const { data: profile } = await sb.from('users').select('*').eq('id', user.id).single();
      if (profile) {
        const urlParams = new URLSearchParams(window.location.search);
        const next = urlParams.get('next');
        if (next) {
          location.replace(next);
        } else {
          location.replace(profile.role === 'admin' ? 'admin.html' : 'student.html');
        }
      } else {
        await sb.auth.signOut();
        showErr("Бұл аккаунт үшін профиль табылмады. Қайта тіркеліңіз.");
      }
    }
  } catch(e) { console.error(e); }
})();

// Helpers
window.showErr = function(msg) {
  var b = document.getElementById('msg-err');
  document.getElementById('err-text').textContent = msg;
  b.classList.add('show');
  document.getElementById('msg-ok').classList.remove('show');
  b.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.showOk = function(msg) {
  var b = document.getElementById('msg-ok');
  document.getElementById('ok-text').textContent = msg;
  b.classList.add('show');
  document.getElementById('msg-err').classList.remove('show');
  b.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.toast = function(msg, ok) {
  var container = document.getElementById('toasts');
  container.innerHTML = '';
  var t = document.createElement('div');
  t.className = 'toast ' + (ok ? 'toast-ok' : 'toast-err');
  var icon = ok ? 'check-circle' : 'x-circle';
  t.innerHTML = '<i data-lucide="' + icon + '"></i><span>' + msg + '</span>';
  container.appendChild(t);
  if (window.lucide) lucide.createIcons();
  setTimeout(function() {
    t.style.opacity = '0';
    t.style.transform = 'translateX(40px)';
    t.style.transition = '.3s';
    setTimeout(function() { t.remove(); }, 300);
  }, 3000);
};

window.showLoader = function() { document.getElementById('loader').classList.add('show'); };
window.hideLoader = function() { document.getElementById('loader').classList.remove('show'); };

// Tabs
window.switchTab = function(t) {
  document.getElementById('msg-err').classList.remove('show');
  document.getElementById('msg-ok').classList.remove('show');
  document.getElementById('tab-login').classList.toggle('active', t === 'login');
  document.getElementById('tab-register').classList.toggle('active', t === 'register');
  document.getElementById('login-form').style.display = t === 'login' ? 'block' : 'none';
  document.getElementById('register-form').style.display = t === 'register' ? 'block' : 'none';
};

// Password toggle
window.togglePw = function(id, btn) {
  var inp = document.getElementById(id);
  var isHidden = inp.type === 'password';
  inp.type = isHidden ? 'text' : 'password';
  var iconName = isHidden ? 'eye-off' : 'eye';
  btn.innerHTML = '<i data-lucide="' + iconName + '" style="width:18px;height:18px"></i>';
  if (window.lucide) lucide.createIcons();
};

// Phone mask
window.maskPhone = function(el) {
  var v = el.value.replace(/\D/g, '');
  if (!v.startsWith('7')) v = '7' + v;
  var f = '+7';
  if (v.length > 1) f += ' (' + v.substring(1, 4);
  if (v.length > 4) f += ') ' + v.substring(4, 7);
  if (v.length > 7) f += '-' + v.substring(7, 9);
  if (v.length > 9) f += '-' + v.substring(9, 11);
  el.value = f;
};

// Login
window.handleLogin = async function(e) {
  e.preventDefault();
  var email = document.getElementById('l-email').value.trim();
  var pass = document.getElementById('l-pass').value;
  if (!email || !pass) { showErr('Барлық өрістерді толтырыңыз'); return; }
  showLoader();
  try {
    var result = await sb.auth.signInWithPassword({ email: email, password: pass });
    if (result.error) throw result.error;
    var profileResult = await sb.from('users').select('role').eq('id', result.data.user.id).single();
    toast('Сәтті кірдіңіз!', true);
    const urlParams = new URLSearchParams(window.location.search);
    const next = urlParams.get('next');
    const role = profileResult.data && profileResult.data.role === 'admin' ? 'admin.html' : 'student.html';
    setTimeout(function() { location.href = next || role; }, 600);
  } catch (err) {
    showErr(err.message === 'Invalid login credentials' ? 'Email немесе құпиясөз қате' : err.message);
  } finally {
    hideLoader();
  }
};

// Register
window.handleRegister = async function(e) {
  e.preventDefault();
  var name = document.getElementById('r-name').value.trim();
  var email = document.getElementById('r-email').value.trim();
  var phone = document.getElementById('r-phone').value.trim();
  var pass = document.getElementById('r-pass').value;
  if (!name || !email || !phone || !pass) { showErr('Барлық өрістерді толтырыңыз'); return; }
  if (pass.length < 6) { showErr('Құпиясөз кемінде 6 символ болуы керек'); return; }
  showLoader();
  try {
    var result = await sb.auth.signUp({
      email: email,
      password: pass,
      options: {
        data: {
          full_name: name,
          phone: phone,
          role: 'student'
        }
      }
    });
    if (result.error) throw result.error;
    toast('Тіркелу сәтті аяқталды!', true);
    showOk('Тіркелу сәтті! Енді кіріңіз.');
    switchTab('login');
  } catch (err) {
    showErr(err.message || 'Тіркелу кезінде қате болды');
  } finally {
    hideLoader();
  }
};
