// ────────────────────────────────────────────────────────────
// Histórico Script - Sistema de Certificados Senac (CORRIGIDO)
// ────────────────────────────────────────────────────────────

import APIClient from '../public/js/api-client.js';
import CONFIG from '../public/js/config.js';

const showToast = window.showToast || ((msg) => console.log(msg));
let historicoData = [];

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHistorico);
} else {
  initHistorico();
}

function initHistorico() {
  APIClient.checkAuthAndRedirect();
  const role = String(APIClient.getCurrentUser()?.role || '').toLowerCase();
  if (role !== 'coordenador') {
    if (['super_admin', 'superadmin', 'admin'].includes(role)) {
      window.location.replace('/perfil_do_super_adm/superADM.html');
    } else {
      APIClient.clearSession();
      window.location.replace('/Login/login.html?mobile=1');
    }
    return;
  }
  setupEventListeners();
  carregarHistorico();
  
  // *** ESCUTA EVENTOS DO CERTIFICADO ***
  window.addEventListener('historico:reload', carregarHistorico);
}

function setupEventListeners() {
  const marcarTodosCheckbox = document.getElementById('marcar-todos');
  const btnExcluir = document.querySelector('.btn-excluir');
  const inputBusca = document.getElementById('busca');

  // ✅ MARCA/DESMARCA TODOS - CORRIGIDO
  if (marcarTodosCheckbox) {
    marcarTodosCheckbox.addEventListener('change', (e) => {
      marcarTodos(e.target.checked);
    });
  }

  // ✅ BUSCA EM TEMPO REAL
  if (inputBusca) {
    inputBusca.addEventListener('input', debounce((e) => {
      filtrarTabela(e.target.value);
    }, 300));
  }

  // ✅ EXCLUIR SELECIONADOS - CHAMA API
  if (btnExcluir) {
    btnExcluir.addEventListener('click', excluirSelecionados);
  }

  // ✅ DELEGATE EVENTOS PARA CHECKBOXES (funciona com linhas dinâmicas)
  document.getElementById('tabela-historico').addEventListener('change', (e) => {
    if (e.target.classList.contains('linha-check')) {
      atualizarMarcarTodos();
      atualizarEstadoBotaoExcluir();
    }
  });
}

function marcarTodos(marcar) {
  const checkboxes = document.querySelectorAll('.linha-check');
  checkboxes.forEach(cb => cb.checked = marcar);
  atualizarEstadoBotaoExcluir();
}

function atualizarMarcarTodos() {
  const checkboxes = document.querySelectorAll('.linha-check');
  const marcarTodos = document.getElementById('marcar-todos');
  const todosMarcados = Array.from(checkboxes).every(cb => cb.checked);
  const nenhumMarcado = Array.from(checkboxes).every(cb => !cb.checked);
  
  if (marcarTodos) {
    marcarTodos.checked = todosMarcados;
    marcarTodos.indeterminate = !todosMarcados && !nenhumMarcado;
  }
}

async function carregarHistorico() {
  try {
    showToast('Carregando histórico...', 'info');
    historicoData = await APIClient.getHistorico();

    if (historicoData?.error) {
      showToast('Erro ao carregar histórico', 'error');
      return;
    }

    renderizarHistorico(Array.isArray(historicoData) ? historicoData : []);
    atualizarTotal();
  } catch (error) {
    console.error('Erro ao carregar histórico:', error);
    showToast('Erro de conexão', 'error');
  }
}

function renderizarHistorico(dados) {
  const tbody = document.querySelector('#tabela-historico tbody');
  if (!tbody) return;

  // Limpa tudo
  tbody.innerHTML = '';

  if (dados.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 40px; color: var(--gray-400);">
          Nenhum registro encontrado
        </td>
      </tr>
    `;
    return;
  }

  // Renderiza cada item
  dados.forEach(item => {
    const row = tbody.insertRow();
    const dataFormatada = formatarData(item.data_criacao || item.created_at || item.criado_em);
    
    const status = normalizarStatus(item.status || item.certificado_status || item.tipo);
    const statusClass = obterClasseStatus(status);
    const statusTexto = obterTextoStatus(status);
    const curso = item.curso_nome || item.nome_curso || item.curso || '-';
    const matricula = item.matricula || item.matricula_id || item.usuario_id || item.certificado_id || item.id;
    const certId = item.certificado_id || item.referencia_id || item.id;
    const certUrl = absoluteFileUrl(item.certificado_url || item.arquivo_url || '');

    row.innerHTML = `
      <td><input type="checkbox" class="linha-check" data-id="${item.id}" aria-label="Selecionar linha"></td>
      <td class="td-id">#${escapeHtml(matricula || 'N/A')}</td>
      <td class="td-nome">${escapeHtml(item.usuario_nome || item.nome_usuario || item.nome || 'N/A')}</td>
      <td class="td-curso">${escapeHtml(curso)}</td>
      <td>
        <a href="${certUrl || '#'}" class="cert-link" data-id="${certId}" ${certUrl ? 'target="_blank" rel="noopener"' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
          </svg>
          ${escapeHtml(item.certificado_titulo || item.arquivo_nome || 'Ver certificado')}
        </a>
      </td>
      <td><span class="badge ${statusClass}">${statusTexto}</span></td>
      <td>${dataFormatada}</td>
    `;
  });
}


function absoluteFileUrl(path = '') {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return CONFIG.API_BASE_URL.replace('/api', '') + path;
}

function formatarData(data) {
  if (!data) return '-';
  const d = new Date(data);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR');
}

function normalizarStatus(valor = '') {
  const status = String(valor).toLowerCase().trim();
  if (['aceito', 'aprovado', 'cert_aceito'].includes(status)) return 'aceito';
  if (['rejeitado', 'recusado', 'cert_rejeitado'].includes(status)) return 'rejeitado';
  if (['pendente', 'avaliacao', 'em_avaliacao', 'upload_cert'].includes(status)) return 'pendente';
  return status || 'pendente';
}

function obterClasseStatus(status) {
  if (status === 'aceito') return 'badge-aprovado';
  if (status === 'pendente') return 'badge-avaliacao';
  return 'badge-rejeitado';
}

function obterTextoStatus(status) {
  if (status === 'aceito') return 'Aprovado';
  if (status === 'pendente') return 'Pendente';
  return 'Negado';
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function excluirSelecionados() {
  const selecionados = document.querySelectorAll('.linha-check:checked');
  
  if (selecionados.length === 0) {
    showToast('Selecione pelo menos um registro', 'warning');
    return;
  }

  if (!confirm(`❌ Excluir ${selecionados.length} registro(s) do histórico?`)) return;

  const ids = Array.from(selecionados).map(cb => cb.dataset.id).filter(Boolean);

  try {
    const response = await APIClient.excluirHistorico(ids);

    if (response.error) {
      showToast(`Erro: ${response.error}`, 'error');
    } else {
      showToast(`${selecionados.length} registro(s) excluído(s)!`, 'success');
      
      // Remove visualmente
      selecionados.forEach(cb => {
        const row = cb.closest('tr');
        if (row) row.remove();
      });
      
      atualizarTotal();
      atualizarMarcarTodos();
    }
  } catch (error) {
    showToast('Erro ao excluir registros', 'error');
    console.error(error);
  }
}

function atualizarTotal() {
  const totalBar = document.querySelector('.total-bar');
  const total = document.querySelectorAll('#tabela-historico tbody tr').length;
  if (totalBar) {
    totalBar.innerHTML = `Total: <strong>${total} registro${total !== 1 ? 's' : ''}</strong>`;
  }
}

function atualizarEstadoBotaoExcluir() {
  const btnExcluir = document.querySelector('.btn-excluir');
  const selecionados = document.querySelectorAll('.linha-check:checked').length;
  
  if (btnExcluir) {
    btnExcluir.disabled = selecionados === 0;
    btnExcluir.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6l-1 14H6L5 6"/>
        <path d="M10 11v6M14 11v6"/>
        <path d="M9 6V4h6v2"/>
      </svg>
      Excluir selecionados (${selecionados})
    `;
  }
}

function filtrarTabela(termo) {
  const linhas = document.querySelectorAll('#tabela-historico tbody tr');
  let visiveis = 0;

  linhas.forEach(linha => {
    const nome = linha.querySelector('.td-nome')?.textContent || '';
    const matricula = linha.querySelector('.td-id')?.textContent || '';
    const curso = linha.querySelector('.td-curso')?.textContent || '';
    
    const match = nome.toLowerCase().includes(termo.toLowerCase()) ||
                  matricula.toLowerCase().includes(termo.toLowerCase()) ||
                  curso.toLowerCase().includes(termo.toLowerCase());
    
    linha.style.display = match ? '' : 'none';
    if (match) visiveis++;
  });

  atualizarTotalVisiveis(visiveis);
}

function atualizarTotalVisiveis(visiveis) {
  const tfoot = document.querySelector('#tabela-historico tfoot td');
  if (tfoot && historicoData.length > 0) {
    tfoot.textContent = `Exibindo ${visiveis} de ${historicoData.length} registros`;
  }
}

// ✅ UTILITÁRIOS
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}