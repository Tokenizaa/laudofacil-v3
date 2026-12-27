import JSZip from 'jszip';
import type {
  Cliente,
  DocumentoProjeto,
  ElementoComparativo,
  Empresa,
  Imovel,
  Projeto,
  TrabalhoTecnico,
  Usuario,
} from '../../shared/types/domain';
import type { ResultadoAvaliacaoNBR, ResultadoRossHeidecke } from './nbr14653';

export interface DossiePayload {
  empresa: Empresa;
  cliente: Cliente;
  projeto: Projeto;
  imovel: Imovel;
  responsavel?: Usuario;
  trabalhos: TrabalhoTecnico[];
  comparativos: ElementoComparativo[];
  documentos: DocumentoProjeto[];
  resultadoNBR: ResultadoAvaliacaoNBR;
  rossHeidecke?: ResultadoRossHeidecke;
}

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function sha256Hex(content: string): Promise<string> {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function gerarCSVComparativos(payload: DossiePayload): string {
  const header = [
    'ID',
    'Fonte',
    'Tipo',
    'Bairro',
    'Area_m2',
    'Valor_Total_BRL',
    'VU_Original_BRL_m2',
    'Fator_Oferta',
    'Fator_Area',
    'Fator_Localizacao',
    'Fator_Padrao',
    'Fator_Conservacao',
    'Fator_Composto',
    'VU_Homogeneizado_BRL_m2',
    'Z_Score',
    'Saneado_Excluido',
    'Motivo_Exclusao',
  ];

  const rows = payload.resultadoNBR.elementos_processados.map((ep) => [
    ep.elemento.identificador,
    `"${ep.elemento.fonte.replaceAll('"', '""')}"`,
    ep.elemento.tipo_dado,
    `"${ep.elemento.endereco_bairro.replaceAll('"', '""')}"`,
    ep.elemento.area_m2.toFixed(2),
    ep.elemento.valor_total.toFixed(2),
    ep.valor_unitario_original.toFixed(2),
    ep.elemento.fator_oferta.toFixed(3),
    ep.elemento.fator_area.toFixed(3),
    ep.elemento.fator_localizacao.toFixed(3),
    ep.elemento.fator_padrao.toFixed(3),
    ep.elemento.fator_conservacao.toFixed(3),
    ep.fator_composto.toFixed(4),
    ep.valor_unitario_homogeneizado.toFixed(2),
    ep.z_score.toFixed(3),
    ep.excluido_saneamento ? 'SIM' : 'NAO',
    `"${(ep.motivo_exclusao ?? '').replaceAll('"', '""')}"`,
  ]);

  return [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
}

function gerarHTMLPrintable(payload: DossiePayload): string {
  const { empresa, cliente, projeto, imovel, responsavel, resultadoNBR, rossHeidecke } = payload;
  const rowsHtml = resultadoNBR.elementos_processados
    .map(
      (ep) => `
      <tr style="${ep.excluido_saneamento ? 'color:#94a3b8;text-decoration:line-through;' : ''}">
        <td>${escapeHtml(ep.elemento.identificador)}</td>
        <td>${escapeHtml(ep.elemento.endereco_bairro)}</td>
        <td style="text-align:right">${ep.elemento.area_m2.toFixed(2)}</td>
        <td style="text-align:right">${formatBRL(ep.elemento.valor_total)}</td>
        <td style="text-align:right">${ep.fator_composto.toFixed(4)}</td>
        <td style="text-align:right">${formatBRL(ep.valor_unitario_homogeneizado)}/m²</td>
        <td>${ep.excluido_saneamento ? 'Excluído' : 'Válido'}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Laudo Técnico — ${escapeHtml(projeto.codigo)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 900px; margin: 40px auto; line-height: 1.5; padding: 0 24px; }
    h1 { font-size: 24px; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 24px; }
    h2 { font-size: 16px; margin-top: 28px; color: #1e293b; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 24px; font-size: 13px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 6px; }
    .kpi strong { display: block; font-size: 18px; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
    th { background: #f1f5f9; }
    .footer { margin-top: 40px; font-size: 11px; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 12px; }
  </style>
</head>
<body>
  <h1>LAUDO TÉCNICO DE AVALIAÇÃO IMOBILIÁRIA — ${escapeHtml(projeto.codigo)}</h1>
  <p><strong>Norma Aplicável:</strong> ${escapeHtml(projeto.norma_principal)} | <strong>Data de emissão:</strong> ${new Date().toLocaleDateString('pt-BR')}</p>
  ${projeto.origem === 'demo_ficticio' ? '<p style="padding:10px;background:#fef3c7;border:1px solid #f59e0b;font-size:12px;"><strong>AVISO:</strong> Este dossiê contém registros fictícios de demonstração.</p>' : ''}

  <h2>1. Identificação da Operação</h2>
  <div class="meta-grid">
    <div><strong>Empresa Avaliadora:</strong> ${escapeHtml(empresa.nome)} (${escapeHtml(empresa.cnpj)})</div>
    <div><strong>Cliente Contratante:</strong> ${escapeHtml(cliente.nome_razao_social)} (${escapeHtml(cliente.documento)})</div>
    <div><strong>Projeto:</strong> ${escapeHtml(projeto.titulo)}</div>
    <div><strong>Responsável Técnico:</strong> ${escapeHtml(responsavel?.nome ?? 'Não atribuído')} ${responsavel?.registro_profissional ? `— ${escapeHtml(responsavel.registro_profissional)}` : ''}</div>
    <div><strong>Imóvel Avaliando:</strong> ${escapeHtml(imovel.titulo)}</div>
    <div><strong>Endereço:</strong> ${escapeHtml(`${imovel.endereco}, ${imovel.bairro} — ${imovel.cidade}/${imovel.uf}`)}</div>
    <div><strong>Área Privativa:</strong> ${imovel.area_privativa_m2.toFixed(2)} m²</div>
    <div><strong>Matrícula / Cartório:</strong> ${escapeHtml(imovel.matricula ?? 'N/I')} — ${escapeHtml(imovel.cartorio ?? 'N/I')}</div>
  </div>

  <h2>2. Síntese Determinística dos Resultados</h2>
  <div class="meta-grid">
    <div class="kpi">Valor de Mercado Estimado <strong>${formatBRL(resultadoNBR.valor_total_estimado)}</strong></div>
    <div class="kpi">Valor Unitário Homogeneizado <strong>${formatBRL(resultadoNBR.media_homogeneizada)}/m²</strong></div>
    <div class="kpi">Intervalo de Confiança (80%) <strong>${formatBRL(resultadoNBR.valor_total_min_ic)} a ${formatBRL(resultadoNBR.valor_total_max_ic)}</strong></div>
    <div class="kpi">Campo de Arbítrio (±15%) <strong>${formatBRL(resultadoNBR.campo_arbitrio_inferior)} a ${formatBRL(resultadoNBR.campo_arbitrio_superior)}</strong></div>
  </div>
  <p style="font-size:13px;margin-top:12px;">
    <strong>Grau de Fundamentação:</strong> ${resultadoNBR.grau_fundamentacao.replace('_', ' ')} — ${escapeHtml(resultadoNBR.justificativa_fundamentacao)}<br />
    <strong>Grau de Precisão:</strong> ${resultadoNBR.grau_precisao.replace('_', ' ')} — ${escapeHtml(resultadoNBR.justificativa_precisao)}<br />
    <strong>Coeficiente de Variação (CV):</strong> ${resultadoNBR.coeficiente_variacao_pct.toFixed(2)}% | <strong>t-Student (80%, gl=${resultadoNBR.graus_liberdade}):</strong> ${resultadoNBR.t_student_80}
  </p>

  <h2>3. Amostra de Pesquisa e Homogeneização</h2>
  <table>
    <thead>
      <tr>
        <th>ID</th><th>Bairro</th><th style="text-align:right">Área (m²)</th>
        <th style="text-align:right">Valor Total</th><th style="text-align:right">Fator Comp.</th>
        <th style="text-align:right">VU Homog.</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  ${rossHeidecke ? `
  <h2>4. Custo de Reprodução (Ross-Heidecke)</h2>
  <p style="font-size:13px;">
    Valor de Novo: <strong>${formatBRL(rossHeidecke.valor_novo_reproducao)}</strong> |
    Idade/Vida Útil: <strong>${rossHeidecke.idade_aparente_anos}/${rossHeidecke.vida_util_anos} anos</strong> |
    Conservação: <strong>Classe ${rossHeidecke.estado_conservacao}</strong> |
    Fator k: <strong>${rossHeidecke.fator_k_depreciacao.toFixed(4)}</strong> |
    Valor Depreciado: <strong>${formatBRL(rossHeidecke.valor_depreciado)}</strong>
  </p>` : ''}

  <div class="footer">
    Documento gerado deterministicamente pelo LaudoImob — Motor ABNT NBR 14653-2. Os cálculos apresentados são auditáveis e reproduzíveis a partir da memória de cálculo CSV/JSON inclusa neste dossiê ZIP.
  </div>
</body>
</html>`;
}

export async function gerarDossieZIP(payload: DossiePayload): Promise<{
  blob: Blob;
  filename: string;
  hashManifesto: string;
}> {
  const zip = new JSZip();
  const pastaBase = `dossie_${payload.projeto.codigo.replaceAll(/[^a-zA-Z0-9_-]/g, '_')}`;
  const htmlContent = gerarHTMLPrintable(payload);
  const csvComparativos = gerarCSVComparativos(payload);
  const jsonMemoria = JSON.stringify(
    {
      versao_schema: '1.0.0',
      gerado_em: new Date().toISOString(),
      origem_dados: payload.projeto.origem,
      empresa: { id: payload.empresa.id, nome: payload.empresa.nome, cnpj: payload.empresa.cnpj },
      cliente: { id: payload.cliente.id, nome: payload.cliente.nome_razao_social, documento: payload.cliente.documento },
      projeto: payload.projeto,
      imovel: payload.imovel,
      trabalhos_tecnicos: payload.trabalhos,
      calculo_nbr14653: payload.resultadoNBR,
      ross_heidecke: payload.rossHeidecke ?? null,
    },
    null,
    2
  );

  const inventarioDocs = JSON.stringify(
    payload.documentos.map((d) => ({
      id: d.id,
      nome: d.nome,
      categoria: d.categoria,
      versao: d.versao,
      tamanho_kb: d.tamanho_kb,
      hash_sha256: d.hash_sha256,
      autor: d.autor,
      criado_em: d.criado_em,
    })),
    null,
    2
  );

  const manifestEntries = [
    { arquivo: '01_laudo_tecnico.html', sha256: await sha256Hex(htmlContent) },
    { arquivo: '02_memoria_calculo/pesquisa_comparativos.csv', sha256: await sha256Hex(csvComparativos) },
    { arquivo: '02_memoria_calculo/memoria_calculo_nbr14653.json', sha256: await sha256Hex(jsonMemoria) },
    { arquivo: '03_evidencias/inventario_documentos.json', sha256: await sha256Hex(inventarioDocs) },
  ];

  const manifestoJson = JSON.stringify(
    {
      projeto: payload.projeto.codigo,
      norma: payload.projeto.norma_principal,
      gerado_em: new Date().toISOString(),
      arquivos: manifestEntries,
    },
    null,
    2
  );

  const root = zip.folder(pastaBase)!;
  root.file('01_laudo_tecnico.html', htmlContent);
  root.folder('02_memoria_calculo')!.file('pesquisa_comparativos.csv', csvComparativos);
  root.folder('02_memoria_calculo')!.file('memoria_calculo_nbr14653.json', jsonMemoria);
  root.folder('03_evidencias')!.file('inventario_documentos.json', inventarioDocs);
  root.file('manifesto_sha256.json', manifestoJson);

  const hashManifesto = await sha256Hex(manifestoJson);
  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${pastaBase}.zip`;

  return { blob, filename, hashManifesto };
}
