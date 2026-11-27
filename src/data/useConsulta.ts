import { useEffect, useRef, useState } from 'react';

import { useEscola, type ResultadoCom } from '@/data/EscolaContext';

type Estado<T> = { chave: string; dado: T | null; erro: string | null };

/**
 * Busca no servidor (balanço, presença, lista de gastos) e refaz a busca quando a `chave`
 * (os filtros) muda ou quando alguma gravação mexe em ofertas/gastos (`versaoFinanceira`).
 * Enquanto busca de novo, continua mostrando o último resultado (a tela não "pisca").
 */
export function useConsulta<T>(chave: string, buscar: () => Promise<ResultadoCom<T>>) {
  const { versaoFinanceira } = useEscola();
  const buscarAtual = useRef(buscar);
  // Roda antes do efeito da busca (efeitos seguem a ordem de declaração).
  useEffect(() => {
    buscarAtual.current = buscar;
  });
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState<Estado<T> | null>(null);
  const chaveCompleta = `${chave}#${versaoFinanceira}#${tentativa}`;

  useEffect(() => {
    let ativo = true;
    buscarAtual.current().then((r) => {
      if (!ativo) return;
      setEstado((anterior) =>
        r.ok
          ? { chave: chaveCompleta, dado: r.dado, erro: null }
          : { chave: chaveCompleta, dado: anterior?.dado ?? null, erro: r.erro },
      );
    });
    return () => {
      ativo = false;
    };
  }, [chaveCompleta]);

  // Resultado de outro filtro não vale para o filtro atual (só a versão/tentativa pode diferir).
  const mesmoFiltro = estado?.chave.startsWith(`${chave}#`) ?? false;
  return {
    dado: mesmoFiltro ? (estado?.dado ?? null) : null,
    erro: estado?.chave === chaveCompleta ? estado.erro : null,
    carregando: estado?.chave !== chaveCompleta,
    tentarDeNovo: () => setTentativa((t) => t + 1),
  };
}
