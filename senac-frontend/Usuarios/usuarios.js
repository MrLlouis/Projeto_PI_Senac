import '../public/js/main.js';
import APIClient from '../public/js/api-client.js';

const showToast = window.showToast || ((msg) => console.log(msg));
let alunosData = [];

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initUsuarios);
} else {
  initUsuarios();
}

function initUsuarios() {
  APIClient.checkAuthAndRedirect();
  const user = APIClient.getCurrentUser();
  const role = String(user?.role || '').toLowerCase();

  if (role !== 'coordenador') {
    if (['super_admin', 'superadmin', 'admin'].includes(role)) {
      window.location.replace('/perfil_do_super_adm/superADM.html');
    } else {
      APIClient.clearSession();
      window.location.replace('/Login/login.html?mobile=1');
    }
    return;
  }

  updateProfileInfo(user);
  document.querySelector('.btn-logout')?.addEventListener('click', () => APIClient.logout());
  document.getElementById('busca-aluno')?.addEventListener('input', (e) => renderAlunos(e.target.value));
  carregarAlunos();
}

function updateProfileInfo(user) {
  const nameEl = document.querySelector('.sb-profile-info .name');
  const roleEl = document.querySelector('.sb-profile-info .role');
  const avatarEl = document.querySelector('.sb-profile .avatar');

  if (nameEl) nameEl.textContent = user.nome || 'Coordenador';
  if (roleEl) roleEl.textContent = 'Coordenador';
  if (avatarEl) avatarEl.textContent = iniciais(user.nome || 'CO');
}

async function carregarAlunos() {
  const tbody = document.getElementById('alunos-tbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="8" class="empty">Carregando alunos...</td></tr>';

  try {
    const alunos = await APIClient.getUsuarios({ role: 'aluno', limit: 500 });
    if (alunos?.error) throw new Error(alunos.error);
    alunosData = Array.isArray(alunos) ? alunos : [];
    renderAlunos(document.getElementById('busca-aluno')?.value || '');
  } catch (error) {
    console.error('Erro ao carregar alunos:', error);
    if (tbody) tbody.innerHTML = '<tr><td colspan="8" class="empty">Erro ao carregar alunos do banco.</td></tr>';
    showToast('Erro ao carregar alunos', 'error');
  }
}

function renderAlunos(filtro = '') {
  const tbody = document.getElementById('alunos-tbody');
  const total = document.getElementById('total-alunos');
  if (!tbody) return;

  const termo = normalizar(filtro);
  const alunos = alunosData.filter((a) => {
    const texto = normalizar(`${a.matricula || ''} ${a.nome || ''} ${a.email || ''} ${a.telefone || ''} ${a.curso_nome || ''} ${a.matricula_status || ''}`);
    return !termo || texto.includes(termo);
  });

  if (total) total.textContent = `Total: ${alunos.length}`;

  if (!alunos.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty">Nenhum aluno encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = alunos.map((aluno) => `
    <tr>
      <td>${escapeHtml(aluno.matricula || aluno.id || '-')}</td>
      <td>
        <div class="aluno-cell">
          <span class="mini-avatar">${escapeHtml(iniciais(aluno.nome || 'AL'))}</span>
          <strong>${escapeHtml(aluno.nome || 'Aluno sem nome')}</strong>
        </div>
      </td>
      <td>${escapeHtml(aluno.email || '-')}</td>
      <td>${escapeHtml(aluno.telefone || '-')}</td>
      <td>${escapeHtml(aluno.curso_nome || 'Sem turma vinculada')}</td>
      <td><span class="status ${aluno.ativo ? 'ativo' : 'inativo'}">${aluno.ativo ? 'Ativo' : 'Inativo'}</span></td>
      <td>${formatarData(aluno.created_at)}</td>
      <td><a class="btn-edit-aluno" href="../EditarAluno/editar-aluno.html?id=${encodeURIComponent(aluno.id)}">Alterar</a></td>
    </tr>
  `).join('');
}

function iniciais(nome) {
  return String(nome || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase() || 'AL';
}

function normalizar(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function formatarData(data) {
  if (!data) return '-';
  const d = new Date(data);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}
