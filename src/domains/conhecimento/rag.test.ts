import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarContextoRAG, indexarDocumentoEmChunks } from './rag';
import type { KnowledgeSource } from '../../shared/types/domain';

test('indexarDocumentoEmChunks segmenta por seções e extrai palavras-chave', () => {
  const texto = `
1. Grau de Fundamentação
A ABNT NBR 14653-2 estabelece critérios para enquadramento de fundamentação em Graus I, II e III.

2. Grau de Precisão
O grau de precisão depende da amplitude do intervalo de confiança de 80% em torno do valor central estimado.
`;
  const chunks = indexarDocumentoEmChunks('src-1', texto);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].secao, '1. Grau de Fundamentação');
  assert.equal(chunks[1].secao, '2. Grau de Precisão');
  assert.ok(chunks[1].palavras_chave.length > 0);
});

test('buscarContextoRAG prioriza fonte pertinente e respeita isolamento de empresa', () => {
  const fontes: KnowledgeSource[] = [
    {
      id: 'f1',
      empresa_id: null,
      titulo: 'ABNT NBR 14653-2 Imóveis Urbanos',
      categoria: 'norma_abnt',
      codigo_referencia: 'NBR 14653-2',
      versao: '2011',
      data_publicacao: '2011-02-01',
      departamentos_vinculados: ['engenharia_avaliacoes'],
      resumo: 'Norma urbana',
      conteudo_integral: 'Amplitude máxima de 30% no intervalo de confiança de 80% define Grau III de precisão.',
      chunks: indexarDocumentoEmChunks(
        'f1',
        '1. Precisão\n\nAmplitude máxima de 30% no intervalo de confiança de 80% define Grau III de precisão.'
      ),
      atualizado_em: '2026-12-01',
    },
    {
      id: 'f2',
      empresa_id: 'empresa-b',
      titulo: 'Política Confidencial Empresa B',
      categoria: 'manual_agente',
      codigo_referencia: 'POL-B',
      versao: '1.0',
      data_publicacao: '2026-01-01',
      departamentos_vinculados: ['engenharia_avaliacoes'],
      resumo: 'Interno',
      conteudo_integral: 'Intervalo de confiança interno da empresa B.',
      chunks: indexarDocumentoEmChunks('f2', 'Intervalo de confiança interno da empresa B.'),
      atualizado_em: '2026-12-01',
    },
  ];

  const achados = buscarContextoRAG(fontes, 'intervalo de confiança precisão', {
    empresaId: 'empresa-a',
    departamentoId: 'engenharia_avaliacoes',
  });

  assert.equal(achados.length, 1);
  assert.equal(achados[0].source_id, 'f1');
  assert.equal(achados[0].codigo_referencia, 'NBR 14653-2');
});
