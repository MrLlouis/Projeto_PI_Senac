import APIClient from '../public/js/api-client.js';

function showToast(msg, type = 'info') {
  if (window.showToast) return window.showToast(msg, type);
  let el = document.getElementById('toast-global');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast-global';
    el.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:9999;padding:12px 16px;border-radius:10px;color:#fff;font:500 14px Poppins,Arial;box-shadow:0 10px 25px rgba(0,0,0,.2);max-width:360px;';
    document.body.appendChild(el);
  }
  const colors = { success:'#2e7d32', error:'#c62828', warning:'#ef6c00', info:'#0b2b4c' };
  el.style.background = colors[type] || colors.info;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.display = 'none'; }, 4500);
}

function esc(v = '') {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}
function dataBR(v) { return v ? new Date(v).toLocaleDateString('pt-BR') : '-'; }
function statusInfo(status = '') {
  const s = String(status).toLowerCase();
  if (['aceito','aprovado','cert_aceito'].includes(s)) return ['badge-ativo', 'Aceito'];
  if (['pendente','upload_cert'].includes(s)) return ['badge-coord', 'Pendente'];
  if (['ativo','active'].includes(s)) return ['badge-ativo', 'Ativo'];
  return ['badge-inativo', 'Recusado'];
}
function fileUrl(path = '') {
  if (!path) return '#';
  if (/^https?:\/\//i.test(path)) return path;
  return 'http://localhost:3000' + path;
}
function byId(id) { return document.getElementById(id); }
function value(id) { return byId(id)?.value?.trim() || ''; }

function abrirAba(tab) {
  const btn = document.querySelector(`.sb-item[data-tab="${tab}"]`);
  const panel = byId('tab-' + tab);
  if (!panel) return;
  document.querySelectorAll('.sb-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  panel.classList.add('active');
}

function limparCoordenadorForm() {
  ['coord-nome','coord-email','coord-senha','coord-nivel','coord-curso'].forEach(id => { const el = byId(id); if (el) el.value = ''; });
}
function limparTurmaForm() {
  ['nome-turma','carga','modalidade','area','desc-turma'].forEach(id => { const el = byId(id); if (el) el.value = ''; });
}

async function carregarDashboard() {
  const data = await APIClient.getDashboard();
  if (data?.error) return showToast('Erro ao carregar dashboard: ' + data.error, 'error');
  const m = data.metricas || {};
  const valores = document.querySelectorAll('#tab-dashboard .stat-value');
  if (valores[0]) valores[0].textContent = m.total_alunos || 0;
  if (valores[1]) valores[1].textContent = m.total_coordenadores || m.coordenadores_ativos || 0;
  if (valores[2]) valores[2].textContent = m.total_cursos || 0;

  const tbody = byId('dashboard-certificados-body');
  const certs = data.ultimosCertificados || [];
  if (!tbody) return;
  if (!certs.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="td-muted">Nenhum certificado encontrado no banco.</td></tr>';
    return;
  }
  tbody.innerHTML = certs.map(c => {
    const [cls, txt] = statusInfo(c.status);
    return `<tr>
      <td class="td-id">#${c.id}</td>
      <td class="td-name">${esc(c.usuario_nome)}</td>
      <td class="td-muted">${esc(c.curso_nome || '-')}</td>
      <td><span class="badge ${cls}">${txt}</span></td>
      <td class="td-muted">${dataBR(c.created_at)}</td>
    </tr>`;
  }).join('');
}

async function carregarHistorico() {
  const hist = await APIClient.getHistorico({ limit: 50 });
  const tbody = byId('historico-body');
  if (!tbody) return;
  if (hist?.error) {
    tbody.innerHTML = `<tr><td colspan="6" class="td-muted">Erro: ${esc(hist.error)}</td></tr>`;
    return;
  }
  const rows = Array.isArray(hist) ? hist : [];
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="td-muted">Nenhum histórico encontrado no banco.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map(h => {
    const [cls, txt] = statusInfo(h.status || h.certificado_status || h.tipo);
    const url = fileUrl(h.certificado_url);
    return `<tr>
      <td class="td-id">#${h.certificado_id || h.referencia_id || h.id}</td>
      <td class="td-name">${esc(h.usuario_nome || '-')}</td>
      <td class="td-muted">${esc(h.curso_nome || '-')}</td>
      <td>${url === '#' ? '-' : `<a href="${url}" target="_blank" rel="noopener" style="color:var(--navy);font-weight:600;font-size:11.5px;">Ver</a>`}</td>
      <td><span class="badge ${cls}">${txt}</span></td>
      <td class="td-muted">${dataBR(h.created_at)}</td>
    </tr>`;
  }).join('');
}

async function carregarUsuarios() {
  const users = await APIClient.getUsuarios();
  const tbody = byId('usuarios-body');
  if (!tbody) return;
  if (users?.error) {
    tbody.innerHTML = `<tr><td colspan="6" class="td-muted">Erro: ${esc(users.error)}</td></tr>`;
    return;
  }
  const currentUser = APIClient.getCurrentUser();
  const rows = (Array.isArray(users) ? users : []).filter(u => u.ativo !== false);
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="td-muted">Nenhum usuário ativo encontrado no banco.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map(u => {
    const role = String(u.role || '').toLowerCase();
    const podeApagar = String(u.id) !== String(currentUser.id) && !['super_admin','superadmin','admin'].includes(role);
    return `<tr>
      <td class="td-name">${esc(u.nome)}</td>
      <td class="td-muted">${esc(u.email)}</td>
      <td><span class="badge ${role === 'coordenador' ? 'badge-coord' : 'badge-admin'}">${esc(u.role)}</span></td>
      <td class="td-muted">${esc(u.coordenador_curso_nome || '-')}</td>
      <td><span class="badge ${u.ativo ? 'badge-ativo' : 'badge-inativo'}">${u.ativo ? 'Ativo' : 'Inativo'}</span></td>
      <td>${podeApagar
        ? `<button class="btn btn-ghost btn-apagar-usuario" data-user-id="${u.id}" data-user-name="${esc(u.nome)}" style="padding:4px 10px;font-size:11px;color:#c62828;border-color:#ffcdd2;">Apagar</button>`
        : '<span class="td-muted">Protegido</span>'}</td>
    </tr>`;
  }).join('');
}

async function carregarTurmas() {
  const cursos = await APIClient.getCursos({ limit: 100 });
  const select = byId('coord-curso');
  if (!select) return;
  if (cursos?.error) {
    select.innerHTML = '<option value="">Erro ao carregar turmas</option>';
    return showToast('Erro ao carregar turmas: ' + cursos.error, 'error');
  }
  const rows = Array.isArray(cursos) ? cursos : [];
  select.innerHTML = '<option value="">Selecione a turma...</option>' + rows.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('');
}


async function carregarHistoricoTurmas() {
  const cursos = await APIClient.getCursos({ limit: 200, include_inativos: true });
  const tbody = byId('turmas-body');
  if (!tbody) return;
  if (cursos?.error) {
    tbody.innerHTML = `<tr><td colspan="7" class="td-muted">Erro: ${esc(cursos.error)}</td></tr>`;
    return;
  }
  const rows = (Array.isArray(cursos) ? cursos : [])
    .slice()
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="td-muted">Nenhuma turma criada no banco.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map(c => `<tr>
    <td class="td-id">${esc(c.codigo || ('#' + c.id))}</td>
    <td class="td-name">${esc(c.nome)}</td>
    <td class="td-muted">${c.carga_horaria ? esc(c.carga_horaria + 'h') : '-'}</td>
    <td class="td-muted">${esc(c.categoria || '-')}</td>
    <td><span class="badge ${c.ativo === false ? 'badge-inativo' : 'badge-ativo'}">${c.ativo === false ? 'Inativa' : 'Ativa'}</span></td>
    <td class="td-muted">${dataBR(c.created_at)}</td>
    <td>
      <button class="btn btn-ghost btn-editar-turma" data-turma-id="${c.id}" data-turma-nome="${esc(c.nome)}" data-turma-codigo="${esc(c.codigo || '')}" data-turma-carga="${esc(c.carga_horaria || '')}" data-turma-categoria="${esc(c.categoria || '')}" data-turma-descricao="${esc(c.descricao || '')}" data-turma-ativo="${c.ativo === false ? 'false' : 'true'}" style="padding:4px 10px;font-size:11px;">Alterar</button>
      <button class="btn btn-ghost btn-apagar-turma" data-turma-id="${c.id}" data-turma-nome="${esc(c.nome)}" style="padding:4px 10px;font-size:11px;color:#c62828;border-color:#ffcdd2;margin-left:6px;">Apagar</button>
    </td>
  </tr>`).join('');
}

function abrirTelaEditarTurma(dados) {
  byId('edit-turma-id').value = dados.id || '';
  byId('edit-turma-nome').value = dados.nome || '';
  byId('edit-turma-carga').value = dados.carga || '';
  byId('edit-turma-area').value = dados.categoria || '';
  byId('edit-turma-status').value = String(dados.ativo === 'false' ? false : true);
  abrirAba('editar-turma');
}

async function salvarEdicaoTurma() {
  const id = value('edit-turma-id');
  const nome = value('edit-turma-nome');
  if (!id) return showToast('Turma inválida para alteração', 'error');
  if (!nome) return showToast('Informe o nome da turma', 'warning');

  const botao = byId('btn-salvar-edicao-turma');
  botao && (botao.disabled = true);

  const resp = await APIClient.updateCurso(id, {
    nome,
    carga_horaria: value('edit-turma-carga'),
    categoria: value('edit-turma-area'),
    ativo: byId('edit-turma-status')?.value === 'true'
  });

  botao && (botao.disabled = false);

  if (resp?.error) return showToast('Erro ao alterar turma: ' + resp.error, 'error');
  showToast('Turma alterada com sucesso', 'success');
  abrirAba('historico-turmas');
  await Promise.all([carregarTurmas(), carregarHistoricoTurmas(), carregarDashboard()]);
}

async function apagarTurma(id, nome) {
  if (!id) return;
  const ok = confirm(`Apagar a turma "${nome || id}"? Ela será removida da listagem, sem quebrar certificados/matrículas já existentes.`);
  if (!ok) return;
  const resp = await APIClient.deleteCurso(id);
  if (resp?.error) return showToast('Erro ao apagar turma: ' + resp.error, 'error');
  showToast('Turma apagada/removida da listagem com sucesso', 'success');
  await Promise.all([carregarTurmas(), carregarHistoricoTurmas(), carregarDashboard(), carregarUsuarios()]);
}

function setupAcoesTurmas() {
  const tbody = byId('turmas-body');
  if (!tbody) return;
  tbody.addEventListener('click', (e) => {
    const btnEditar = e.target.closest('.btn-editar-turma');
    if (btnEditar) {
      return abrirTelaEditarTurma({
        id: btnEditar.dataset.turmaId,
        nome: btnEditar.dataset.turmaNome,
        codigo: btnEditar.dataset.turmaCodigo,
        carga: btnEditar.dataset.turmaCarga,
        categoria: btnEditar.dataset.turmaCategoria,
        descricao: btnEditar.dataset.turmaDescricao,
        ativo: btnEditar.dataset.turmaAtivo
      });
    }
    const btnApagar = e.target.closest('.btn-apagar-turma');
    if (btnApagar) return apagarTurma(btnApagar.dataset.turmaId, btnApagar.dataset.turmaNome);
  });
}

async function criarTurma() {
  const nome = value('nome-turma');
  if (!nome) return showToast('Informe o nome da turma', 'warning');

  const botao = byId('btn-criar-turma');
  botao && (botao.disabled = true);
  const resp = await APIClient.createCurso({
    nome,
    carga_horaria: value('carga'),
    modalidade: value('modalidade'),
    categoria: value('area'),
    descricao: value('desc-turma')
  });
  botao && (botao.disabled = false);

  if (resp?.error) return showToast('Erro ao criar turma: ' + resp.error, 'error');
  showToast('Turma salva no banco com sucesso', 'success');
  limparTurmaForm();
  await Promise.all([carregarTurmas(), carregarHistoricoTurmas(), carregarDashboard()]);
}

async function criarCoordenador() {
  const nome = value('coord-nome');
  const email = value('coord-email');
  const senha = byId('coord-senha')?.value || '';
  const cursoId = value('coord-curso') || null;
  if (!nome || !email || !senha) return showToast('Preencha nome, e-mail e senha do coordenador', 'warning');
  if (senha.length < 6) return showToast('A senha precisa ter pelo menos 6 caracteres', 'warning');

  const botao = byId('btn-criar-coord');
  botao && (botao.disabled = true);
  const resp = await APIClient.createUsuario({ nome, email, senha, role: 'coordenador', ativo: true, coordenador_curso_id: cursoId });
  botao && (botao.disabled = false);

  if (resp?.error) return showToast('Erro ao cadastrar coordenador: ' + resp.error, 'error');
  showToast('Coordenador salvo no banco com sucesso', 'success');
  limparCoordenadorForm();
  await Promise.all([carregarUsuarios(), carregarDashboard(), carregarTurmas()]);
  abrirAba('gerenciar');
}

async function apagarUsuario(id, nome) {
  if (!id) return;
  const ok = confirm(`Apagar o usuário/coordenador "${nome || id}"? Essa ação remove da listagem e desativa o acesso.`);
  if (!ok) return;
  const resp = await APIClient.deleteUsuario(id, true);
  if (resp?.error) return showToast('Erro ao apagar usuário: ' + resp.error, 'error');
  showToast('Usuário apagado/removido da listagem com sucesso', 'success');
  await Promise.all([carregarUsuarios(), carregarDashboard()]);
}

function setupAcoesUsuarios() {
  const tbody = byId('usuarios-body');
  if (!tbody) return;
  tbody.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-apagar-usuario');
    if (!btn) return;
    apagarUsuario(btn.dataset.userId, btn.dataset.userName);
  });
}

function setupForms() {
  byId('btn-limpar-turma')?.addEventListener('click', limparTurmaForm);
  byId('btn-criar-turma')?.addEventListener('click', criarTurma);
  byId('btn-salvar-edicao-turma')?.addEventListener('click', salvarEdicaoTurma);
  byId('btn-cancelar-edicao-turma')?.addEventListener('click', () => abrirAba('historico-turmas'));
  byId('btn-limpar-coord')?.addEventListener('click', limparCoordenadorForm);
  byId('btn-criar-coord')?.addEventListener('click', criarCoordenador);
}


function setupLogout() {
  const btn = document.getElementById('btn-logout-super');
  if (!btn) return;
  const sair = () => {
    if (confirm('Tem certeza que deseja sair?')) {
      APIClient.logout();
    }
  };
  btn.addEventListener('click', sair);
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      sair();
    }
  });
}

function setupMenu() {
  document.querySelectorAll('.sb-item[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => abrirAba(btn.dataset.tab));
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  APIClient.checkAuthAndRedirect();
  if (!APIClient.isAuthenticated()) return;
  setupMenu();
  setupForms();
  setupLogout();
  setupAcoesUsuarios();
  setupAcoesTurmas();
  await Promise.all([carregarDashboard(), carregarHistorico(), carregarUsuarios(), carregarTurmas(), carregarHistoricoTurmas()]);
});
