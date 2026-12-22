import type { Obra } from '@server/api/api-tipos'

/** Término que aparece: o definido pela equipe ou, sem ele, o dia em que o saldo zerou. */
export const terminoDe = (o: Obra) => o.previsao ?? o.termino
