import type { AgentDepartmentId, KnowledgeChunk, KnowledgeSource } from '../../shared/types/domain';

const STOP_WORDS_PT = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'uns', 'umas', 'para', 'por', 'com', 'sem', 'sob', 'sobre', 'que',
  'como', 'mais', 'menos', 'muito', 'muita', 'entre', 'quando', 'onde', 'qual',
  'quais', 'se', 'ou', 'ao', 'aos', 'às', 'pelo', 'pela', 'pelos', 'pelas', 'ser',
  'são', 'foi', 'está', 'estão', 'este', 'esta', 'isso', 'aquilo', 'sua', 'seu',
]);

export function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ');
}

export function extrairPalavrasChave(texto: string, limite = 12): string[] {
  const tokens = normalizarTexto(texto)
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS_PT.has(t));

  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limite)
    .map(([k]) => k);
}

/**
 * Divide um documento técnico em chunks determinísticos preservando seções.
 */
export function indexarDocumentoEmChunks(
  sourceId: string,
  conteudoIntegral: string,
  tamanhoMaximo = 520
): KnowledgeChunk[] {
  const linhas = conteudoIntegral
    .split(/\r?\n/)
    .map((l) => l.trim());

  const blocos: string[] = [];
  let atual = '';
  const headerRegex = /^(#{1,3}\s|[0-9]+(\.[0-9]+)*\.?\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/;

  for (const linha of linhas) {
    if (!linha) {
      if (atual) {
        blocos.push(atual);
        atual = '';
      }
      continue;
    }
    if (headerRegex.test(linha) && linha.length < 95) {
      if (atual) {
        blocos.push(atual);
        atual = '';
      }
      blocos.push(linha);
    } else {
      atual = atual ? `${atual} ${linha}` : linha;
    }
  }
  if (atual) blocos.push(atual);

  const chunks: KnowledgeChunk[] = [];
  let buffer = '';
  let secaoAtual = 'Seção Geral';
  let idx = 1;

  for (const p of blocos) {
    const isHeader = headerRegex.test(p) && p.length < 95;
    if (isHeader) {
      if (buffer.trim()) {
        chunks.push({
          id: `${sourceId}-chunk-${idx}`,
          source_id: sourceId,
          indice: idx,
          secao: secaoAtual,
          conteudo: buffer.trim(),
          palavras_chave: extrairPalavrasChave(buffer),
        });
        idx += 1;
        buffer = '';
      }
      secaoAtual = p.replace(/^#+\s*/, '').trim();
      continue;
    }

    if (buffer.length + p.length > tamanhoMaximo && buffer.trim()) {
      chunks.push({
        id: `${sourceId}-chunk-${idx}`,
        source_id: sourceId,
        indice: idx,
        secao: secaoAtual,
        conteudo: buffer.trim(),
        palavras_chave: extrairPalavrasChave(buffer),
      });
      idx += 1;
      buffer = p;
    } else {
      buffer = buffer ? `${buffer}\n\n${p}` : p;
    }
  }

  if (buffer.trim()) {
    chunks.push({
      id: `${sourceId}-chunk-${idx}`,
      source_id: sourceId,
      indice: idx,
      secao: secaoAtual,
      conteudo: buffer.trim(),
      palavras_chave: extrairPalavrasChave(buffer),
    });
  }

  return chunks;
}

export interface ResultadoBuscaRAG {
  source_id: string;
  codigo_referencia: string;
  titulo_fonte: string;
  secao: string;
  conteudo: string;
  score: number;
}

/**
 * Busca contextual determinística na base de conhecimento por correspondência lexical ponderada,
 * escopo de departamento e código normativo.
 */
export function buscarContextoRAG(
  fontes: KnowledgeSource[],
  consulta: string,
  opcoes?: {
    departamentoId?: AgentDepartmentId;
    empresaId?: string;
    limite?: number;
  }
): ResultadoBuscaRAG[] {
  const tokensConsulta = Array.from(
    new Set(
      normalizarTexto(consulta)
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !STOP_WORDS_PT.has(t))
    )
  );

  const limite = opcoes?.limite ?? 4;
  const resultados: ResultadoBuscaRAG[] = [];

  for (const fonte of fontes) {
    if (opcoes?.empresaId && fonte.empresa_id && fonte.empresa_id !== opcoes.empresaId) {
      continue;
    }
    const bonusDepartamento =
      opcoes?.departamentoId && fonte.departamentos_vinculados.includes(opcoes.departamentoId)
        ? 1.5
        : 0;
    const textoFonteNorm = normalizarTexto(`${fonte.titulo} ${fonte.codigo_referencia}`);

    for (const chunk of fonte.chunks) {
      const textoChunkNorm = normalizarTexto(`${chunk.secao} ${chunk.conteudo}`);
      let score = bonusDepartamento;

      if (tokensConsulta.length === 0) {
        score += 1;
      } else {
        for (const token of tokensConsulta) {
          if (textoChunkNorm.includes(token)) score += 2.5;
          if (chunk.palavras_chave.some((k) => normalizarTexto(k).includes(token))) score += 1.5;
          if (textoFonteNorm.includes(token)) score += 2.0;
        }
      }

      if (score > bonusDepartamento) {
        resultados.push({
          source_id: fonte.id,
          codigo_referencia: fonte.codigo_referencia,
          titulo_fonte: fonte.titulo,
          secao: chunk.secao,
          conteudo: chunk.conteudo,
          score: Number(score.toFixed(2)),
        });
      }
    }
  }

  return resultados.sort((a, b) => b.score - a.score).slice(0, limite);
}
