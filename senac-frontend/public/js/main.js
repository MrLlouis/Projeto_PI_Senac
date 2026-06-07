// ────────────────────────────────────────────────────────────
// Scripts Globais - Sistema de Certificados Senac
// Expõe funções no window para uso nos HTMLs
// ────────────────────────────────────────────────────────────

import APIClient from './api-client.js';

/* ── Autenticação ─────────────────────────────────────────── */
window.checkUserLogin = function checkUserLogin() {
  const currentPage = window.location.pathname;
  if (!APIClient.isAuthenticated() && !currentPage.includes('login')) {
    window.location.href = '/Login/login.html';
  }
};

window.logout = function logout() {
  if (confirm('Tem certeza que deseja sair?')) {
    APIClient.logout();
  }
};

window.forceLogout = function forceLogout() {
  APIClient.logout();
};

/* ── Máscaras ─────────────────────────────────────────────── */
window.maskCPF = function maskCPF(el) {
  let v = el.value.replace(/\D/g, '').substring(0, 11);
  v = v.replace(/(\d{3})(\d)/, '$1.$2');
  v = v.replace(/(\d{3})(\d)/, '$1.$2');
  v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  el.value = v;
};

window.maskPhone = function maskPhone(el) {
  let v = el.value.replace(/\D/g, '').substring(0, 11);
  v = v.replace(/(\d{2})(\d)/, '($1) $2');
  v = v.replace(/(\d{5})(\d)/, '$1-$2');
  el.value = v;
};

window.maskCEP = function maskCEP(el) {
  let v = el.value.replace(/\D/g, '').substring(0, 8);
  v = v.replace(/(\d{5})(\d)/, '$1-$2');
  el.value = v;
};

/* ── Toast ────────────────────────────────────────────────── */
window.showToast = function showToast(message, type = 'success', duration = 3500) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    Object.assign(toast.style, {
      position: 'fixed', bottom: '24px', right: '24px',
      padding: '12px 20px', borderRadius: '8px',
      fontSize: '14px', fontWeight: '500', zIndex: '9999',
      transition: 'opacity .3s', maxWidth: '360px',
      boxShadow: '0 4px 12px rgba(0,0,0,.15)'
    });
    document.body.appendChild(toast);
  }

  const colors = {
    success: { bg: '#2e7d32', text: '#fff' },
    error:   { bg: '#c62828', text: '#fff' },
    warning: { bg: '#e65100', text: '#fff' },
    info:    { bg: '#1565c0', text: '#fff' }
  };
  const c = colors[type] || colors.info;
  toast.textContent   = message;
  toast.style.background = c.bg;
  toast.style.color   = c.text;
  toast.style.opacity = '1';

  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, duration);
};

/* ── Modal genérico ───────────────────────────────────────── */
window.openModal = function openModal(title, content, onConfirm) {
  const modal = document.createElement('div');
  modal.className = 'modal show';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2>${title}</h2>
        <button class="modal-close">&times;</button>
      </div>
      <div class="modal-body">${content}</div>
      <div class="modal-footer">
        <button class="btn btn-outline modal-cancel">Cancelar</button>
        <button class="btn btn-primary modal-confirm">Confirmar</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.querySelector('.modal-close').onclick  = () => modal.remove();
  modal.querySelector('.modal-cancel').onclick  = () => modal.remove();
  modal.querySelector('.modal-confirm').onclick = () => { onConfirm?.(); modal.remove(); };
  return modal;
};

/* ── Utilitários ──────────────────────────────────────────── */
window.updateAvatar = function updateAvatar() {
  const nome = document.getElementById('nome')?.value || '';
  const sob  = document.getElementById('sobrenome')?.value || '';
  const av   = document.getElementById('avatar');
  if (av) av.textContent = ((nome[0] || '') + (sob[0] || '')).toUpperCase() || '?';
};

window.validateForm = function validateForm(selector) {
  const inputs = document.querySelectorAll(`${selector} [required]`);
  let valid = true;
  inputs.forEach(i => {
    if (!i.value.trim()) { i.classList.add('error'); valid = false; }
    else i.classList.remove('error');
  });
  return valid;
};

// Expõe APIClient globalmente para scripts não-módulo
window.APIClient = APIClient;
