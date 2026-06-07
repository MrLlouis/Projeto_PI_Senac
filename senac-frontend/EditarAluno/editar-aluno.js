import '../public/js/main.js';
import APIClient from '../public/js/api-client.js';

const showToast = window.showToast || ((msg) => console.log(msg));
let alunoId = null;
let alunoAtual = null;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initEditarAluno);
} else {
  initEditarAluno();
}

async function initEditarAluno() {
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

  alunoId = new URLSearchParams(window.location.search).get('id');
  if (!alunoId) {
    setMsg('Aluno não informado.', 'error');
    return;
  }

  updateProfileInfo(user);
  document.querySelector('.btn-logout')?.addEventListener('click', () => APIClient.logout());
  document.getElementById('form-editar-aluno')?.addEventListener('submit', salvarAluno);

  await carregarCursos();
  await carregarAluno();
}

function updateProfileInfo(user) {
  const nameEl = document.querySelector('.sb-profile-info .name');
  const roleEl = document.querySelector('.sb-profile-info .role');
  const avatarEl = document.querySelector('.sb-profile .avatar');
  if (nameEl) nameEl.textContent = user.nome || 'Coordenador';
  if (roleEl) roleEl.textContent = 'Coordenador';
  if (avatarEl) avatarEl.textContent = iniciais(user.nome || 'CO');
}

async function carregarCursos() {
  const select = document.getElementById('curso_id');
  if (!select) return;

  try {
    const cursos = await APIClient.getCursos({ limit: 500, include_inativos: true });
    if (cursos?.error) throw new Error(cursos.error);

    const options = ['<option value="">Sem turma vinculada</option>'];
    (Array.isArray(cursos) ? cursos : []).forEach((curso) => {
      const status = curso.ativo ? 'Ativa' : 'Inativa';
      options.push(`<option value="${escapeHtml(curso.id)}">${escapeHtml(curso.nome || curso.codigo || 'Turma')} - ${status}</option>`);
    });
    select.innerHTML = options.join('');
  } catch (error) {
    console.error('Erro ao carregar cursos:', error);
    select.innerHTML = '<option value="">Erro ao carregar turmas</option>';
    showToast('Erro ao carregar turmas', 'error');
  }
}

async function carregarAluno() {
  try {
    const aluno = await APIClient.getUsuario(alunoId);
    if (aluno?.error) throw new Error(aluno.error);
    alunoAtual = aluno;

    if (String(aluno.role || '').toLowerCase() !== 'aluno') {
      setMsg('O usuário selecionado não é aluno.', 'error');
      return;
    }

    document.getElementById('nome').value = aluno.nome || '';
    document.getElementById('email').value = aluno.email || '';
    document.getElementById('telefone').value = aluno.telefone || '';
    document.getElementById('cpf').value = aluno.cpf || '';
    document.getElementById('ativo').value = aluno.ativo ? 'true' : 'false';
    document.getElementById('curso_id').value = aluno.matricula_curso_id || '';
  } catch (error) {
    console.error('Erro ao carregar aluno:', error);
    setMsg('Erro ao carregar aluno do banco.', 'error');
    showToast('Erro ao carregar aluno', 'error');
  }
}

async function salvarAluno(event) {
  event.preventDefault();
  const btn = document.getElementById('btn-salvar');
  btn.disabled = true;
  btn.textContent = 'Salvando...';
  setMsg('', '');

  const dados = {
    nome: document.getElementById('nome').value.trim(),
    email: document.getElementById('email').value.trim(),
    telefone: document.getElementById('telefone').value.trim() || null,
    cpf: document.getElementById('cpf').value.trim() || null,
    ativo: document.getElementById('ativo').value === 'true',
    role: 'aluno',
    curso_id: document.getElementById('curso_id').value || null
  };

  try {
    const resp = await APIClient.updateUsuario(alunoId, dados);
    if (resp?.error) throw new Error(resp.error);
    showToast('Aluno atualizado com sucesso', 'success');
    setMsg('Aluno atualizado com sucesso. Voltando para Info do Aluno...', 'success');
    setTimeout(() => window.location.replace('../Usuarios/usuarios.html'), 600);
  } catch (error) {
    console.error('Erro ao salvar aluno:', error);
    setMsg(error.message || 'Erro ao salvar alterações.', 'error');
    showToast('Erro ao salvar aluno', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar alterações';
  }
}

function setMsg(msg, tipo) {
  const el = document.getElementById('form-msg');
  if (!el) return;
  el.textContent = msg || '';
  el.className = `form-msg ${tipo || ''}`;
}

function iniciais(nome) {
  return String(nome || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((n) => n[0]).join('').toUpperCase() || 'AL';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}
