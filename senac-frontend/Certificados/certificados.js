import '../public/js/main.js';
import APIClient from '../public/js/api-client.js';
import CONFIG from '../public/js/config.js';

const showToast = window.showToast || ((msg) => alert(msg));
let certificadoAtual = null;
let certificadosPendentes = [];

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCertificados);
} else {
  initCertificados();
}

function initCertificados() {
  APIClient.checkAuthAndRedirect();
  const role = APIClient.getCurrentUser()?.role;
  if (role !== 'coordenador') {
    showToast('Apenas coordenadores podem validar certificados.', 'warning');
    if (['super_admin', 'admin', 'superadmin'].includes(String(role).toLowerCase())) {
      window.location.replace('/perfil_do_super_adm/superADM.html');
    } else {
      APIClient.clearSession();
      window.location.replace('/Login/login.html?mobile=1');
    }
    return;
  }
  setupButtons();
  carregarCertificados();
}

function setupButtons() {
  document.getElementById('btn-aprovar')?.addEventListener('click', aprovarCertificado);
  document.getElementById('btn-recusar')?.addEventListener('click', recusarCertificado);
}

async function carregarCertificados() {
  const lista = document.getElementById('lista-certificados');
  if (lista) lista.innerHTML = '<p class="empty-state">Carregando certificados...</p>';

  try {
    const certificados = await APIClient.getCertificados({ status: 'pendente', limit: 100 });
    certificadosPendentes = Array.isArray(certificados) ? certificados : [];
    renderLista();
    if (certificadosPendentes.length) selecionarCertificado(certificadosPendentes[0].id);
    else renderDetalhes(null);
  } catch (error) {
    console.error('Erro ao carregar certificados:', error);
    if (lista) lista.innerHTML = '<p class="empty-state">Erro ao carregar certificados pendentes.</p>';
  }
}

function renderLista() {
  const lista = document.getElementById('lista-certificados');
  if (!lista) return;

  if (!certificadosPendentes.length) {
    lista.innerHTML = '<p class="empty-state">Nenhum certificado pendente.</p>';
    return;
  }

  lista.innerHTML = certificadosPendentes.map(cert => `
    <button class="cert-item" data-id="${cert.id}">
      <strong>${escapeHtml(cert.titulo || 'Certificado sem título')}</strong>
      <span>${escapeHtml(cert.usuario_nome || 'Aluno não informado')}</span>
      <small>${escapeHtml(cert.curso_nome || 'Curso não informado')} • ${formatarData(cert.created_at)}</small>
    </button>
  `).join('');

  lista.querySelectorAll('.cert-item').forEach(btn => {
    btn.addEventListener('click', () => selecionarCertificado(Number(btn.dataset.id)));
  });
}

function selecionarCertificado(id) {
  certificadoAtual = certificadosPendentes.find(cert => Number(cert.id) === Number(id)) || null;
  document.querySelectorAll('.cert-item').forEach(btn => {
    btn.classList.toggle('selected', Number(btn.dataset.id) === Number(id));
  });
  renderDetalhes(certificadoAtual);
}

function renderDetalhes(cert) {
  const detalhes = document.getElementById('cert-detalhes');
  if (!detalhes) return;

  if (!cert) {
    detalhes.innerHTML = '<p class="empty-state">Escolha um certificado pendente na lista.</p>';
    return;
  }

  const url = absoluteFileUrl(cert.arquivo_url);
  const isImage = (cert.arquivo_mimetype || '').startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(cert.arquivo_url || '');
  const isPdf = (cert.arquivo_mimetype || '').includes('pdf') || /\.pdf$/i.test(cert.arquivo_url || '');

  let preview = '<p class="empty-state">Este certificado não possui arquivo anexado.</p>';
  if (url && isImage) {
    preview = `<img class="cert-preview-img" src="${url}" alt="Certificado enviado pelo aluno">`;
  } else if (url && isPdf) {
    preview = `<iframe class="cert-preview-pdf" src="${url}" title="Certificado PDF"></iframe>`;
  } else if (url) {
    preview = `<a class="btn btn-primary" href="${url}" target="_blank" rel="noopener">Abrir arquivo</a>`;
  }

  detalhes.innerHTML = `
    <div class="cert-meta">
      <h3>${escapeHtml(cert.titulo || 'Certificado')}</h3>
      <p><strong>Matrícula:</strong> #${escapeHtml(cert.matricula || cert.matricula_id || cert.usuario_id || '-')}</p>
      <p><strong>Aluno:</strong> ${escapeHtml(cert.usuario_nome || '-')}</p>
      <p><strong>Curso:</strong> ${escapeHtml(cert.curso_nome || '-')}</p>
      <p><strong>Status:</strong> Pendente</p>
      <p><strong>Arquivo:</strong> ${escapeHtml(cert.arquivo_nome || '-')}</p>
    </div>
    ${preview}
    ${url ? `<a class="open-file" href="${url}" target="_blank" rel="noopener">Abrir em nova aba</a>` : ''}
  `;
}

async function aprovarCertificado() {
  if (!certificadoAtual?.id) return showToast('Selecione um certificado para aprovar', 'warning');
  if (!confirm('✅ Aprovar este certificado? Ele aparecerá no histórico.')) return;

  try {
    const response = await APIClient.aceitarCertificado(certificadoAtual.id);
    if (response.error) showToast(`Erro: ${response.error}`, 'error');
    else {
      showToast('✅ Certificado aprovado!', 'success');
      limparFormulario();
      await carregarCertificados();
    }
  } catch (error) {
    showToast('Erro ao aprovar certificado', 'error');
  }
}

async function recusarCertificado() {
  if (!certificadoAtual?.id) return showToast('Selecione um certificado para recusar', 'warning');
  const motivo = document.getElementById('motivo-recusa').value;
  const observacao = document.getElementById('obs-recusa').value;
  if (!motivo) return showToast('Selecione um motivo para recusar', 'warning');
  if (!confirm('❌ Recusar este certificado? Ele aparecerá no histórico.')) return;

  try {
    const response = await APIClient.rejeitarCertificado(certificadoAtual.id, `${motivo}${observacao ? ': ' + observacao : ''}`);
    if (response.error) showToast(`Erro: ${response.error}`, 'error');
    else {
      showToast('❌ Certificado recusado!', 'success');
      limparFormulario();
      await carregarCertificados();
    }
  } catch (error) {
    showToast('Erro ao recusar certificado', 'error');
  }
}

function limparFormulario() {
  document.getElementById('motivo-recusa').value = '';
  document.getElementById('obs-recusa').value = '';
  certificadoAtual = null;
}

function absoluteFileUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return CONFIG.API_BASE_URL.replace('/api', '') + path;
}

function formatarData(data) {
  if (!data) return '';
  return new Date(data).toLocaleDateString('pt-BR');
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}
