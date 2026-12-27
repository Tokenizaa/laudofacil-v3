import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularAvaliacaoNBR14653,
  calcularRossHeidecke,
  obterTStudent80,
} from './nbr14653';
import type { ElementoComparativo } from '../../shared/types/domain';

function makeComp(
  id: string,
  area: number,
  valorTotal: number,
  overrides: Partial<ElementoComparativo> = {}
): ElementoComparativo {
  return {
    id,
    projeto_id: 'proj-1',
    imovel_id: 'imov-1',
    identificador: id,
    fonte: 'Portal Imobiliário',
    tipo_dado: 'oferta',
    endereco_bairro: 'Jardim Paulista',
    area_m2: area,
    valor_total: valorTotal,
    fator_oferta: 0.9,
    fator_area: 1,
    fator_localizacao: 1,
    fator_padrao: 1,
    fator_conservacao: 1,
    data_coleta: '2026-12-01',
    ativo: true,
    ...overrides,
  };
}

test('obterTStudent80 retorna valores exatos e interpolados da tabela ABNT', () => {
  assert.equal(obterTStudent80(4), 1.533);
  assert.equal(obterTStudent80(10), 1.372);
  assert.equal(obterTStudent80(30), 1.310);
  const interp = obterTStudent80(22);
  assert.ok(interp > 1.316 && interp < 1.325);
});

test('calcularAvaliacaoNBR14653 calcula média, CV, IC 80% e Grau III corretamente', () => {
  const comparativos = [
    makeComp('C1', 100, 1_100_000),
    makeComp('C2', 100, 1_120_000),
    makeComp('C3', 100, 1_080_000),
    makeComp('C4', 100, 1_150_000),
    makeComp('C5', 100, 1_090_000),
    makeComp('C6', 100, 1_110_000),
  ];

  const resultado = calcularAvaliacaoNBR14653(comparativos, 120, 'chauvenet');

  // Valores homogeneizados: 9900, 10080, 9720, 10350, 9810, 9990 -> média = 9975
  assert.equal(resultado.total_elementos_saneados, 6);
  assert.equal(resultado.media_homogeneizada, 9975);
  assert.equal(resultado.valor_total_estimado, 9975 * 120);
  assert.equal(resultado.grau_precisao, 'III');
  assert.equal(resultado.grau_fundamentacao, 'II');
  assert.ok(resultado.campo_arbitrio_inferior < resultado.valor_total_estimado);
  assert.ok(resultado.campo_arbitrio_superior > resultado.valor_total_estimado);
});

test('calcularAvaliacaoNBR14653 exclui outlier extremo pelo critério de Chauvenet', () => {
  const comparativos = [
    makeComp('C1', 100, 1_000_000),
    makeComp('C2', 100, 1_020_000),
    makeComp('C3', 100, 990_000),
    makeComp('C4', 100, 1_010_000),
    makeComp('C5', 100, 980_000),
    makeComp('OUTLIER', 100, 2_800_000),
  ];

  const res = calcularAvaliacaoNBR14653(comparativos, 100, 'chauvenet');
  const outlier = res.elementos_processados.find((e) => e.elemento.id === 'OUTLIER');
  assert.ok(outlier?.excluido_saneamento, 'Outlier extremo deveria ter sido saneado');
  assert.equal(res.total_elementos_saneados, 5);
  assert.equal(res.media_homogeneizada, 9000);
});

test('calcularAvaliacaoNBR14653 trata lista vazia sem NaN ou exceção', () => {
  const res = calcularAvaliacaoNBR14653([], 100);
  assert.equal(res.total_elementos_saneados, 0);
  assert.equal(res.media_homogeneizada, 0);
  assert.equal(res.grau_precisao, 'Nao_Enquadrado');
});

test('calcularRossHeidecke deprecia corretamente imóvel novo e regular', () => {
  const novo = calcularRossHeidecke(1_000_000, 0, 60, 'A', 0.2);
  assert.equal(novo.valor_depreciado, 1_000_000);
  assert.equal(novo.depreciacao_percentual, 0);

  const regular = calcularRossHeidecke(1_000_000, 30, 60, 'C', 0.2);
  assert.ok(regular.valor_depreciado > 600_000 && regular.valor_depreciado < 800_000);
  assert.equal(regular.razao_idade_pct, 50);
});
