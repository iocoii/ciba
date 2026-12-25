// Il punto di partenza: quanto mangiare, ricavato da chi sei e da che cosa vuoi. Sono formule note, scritte qui, e sono consigli:
// chi usa l'app li cambia come vuole, e dopo un paio di settimane contano i suoi dati.
import {
  bmi,
  comeRiposo,
  consumoFormula,
  etaDi,
  grassoBuono,
  palDi,
  rifAcqua,
  riposoFormula,
  SCARTO,
  senzaPiano,
} from './persona.ts';
import type { Profilo } from './tipi.ts';

export type Meta = 'giu' | 'fermo' | 'su';
/** I passi sono in percentuale del proprio peso: mezzo chilo a settimana è poco per chi ne pesa cento e tanto per chi ne pesa cinquanta. */
export const RITMI: Record<Meta, { k: number; nome: string }[]> = {
  giu: [
    { k: -0.003, nome: 'Con calma' },
    { k: -0.005, nome: 'Normale' },
    { k: -0.0075, nome: 'Deciso' },
  ],
  fermo: [{ k: 0, nome: 'Fermo' }],
  su: [
    { k: 0.002, nome: 'Con calma' },
    { k: 0.0035, nome: 'Deciso' },
  ],
};
export const ritmoDa = (kg: number, k: number) => Math.round(kg * k * 20) / 20;
const KCAL_KG = 7700;
const a50 = (x: number) => Math.round(x / 50) * 50,
  a5 = (x: number) => Math.round(x / 5) * 5;

export type Freno = 'minore' | 'gravidanza' | 'sottopeso' | 'riposo' | 'quarto' | 'sopra' | 'meta-bassa';
export interface Piano {
  riposo: number;
  /** da dove viene il riposo */ da: ReturnType<typeof comeRiposo>;
  /** quante volte il riposo */ pal: number;
  consumo: number;
  energia: number;
  /** più o meno lo scarto pubblicato delle equazioni: ci sta circa due volte su tre */ fra: [number, number];
  /** kg a settimana, dopo gli eventuali freni */ ritmo: number;
  proteine: number;
  grassi: number;
  carboidrati: number;
  fibra: number;
  saturi: number;
  acqua_ml: number;
  /** quanto pesa ciascun motivo, da far leggere */ bmi: number;
  pesoSano: [number, number];
  freni: Freno[];
  settimane?: number;
}
/** Fra i pesi che a questa altezza vanno di solito bene. Dopo i 65 anni un po' di peso in più protegge. */
export function pesoSano(cm: number, eta = 30): [number, number] {
  const m2 = (cm / 100) ** 2;
  const [a, b] = eta >= 65 ? [22, 27] : [18.5, 25];
  return [Math.ceil(a * m2), Math.floor(b * m2)];
}
/** Il grasso a occhio da peso, altezza, età e sesso (Deurenberg 1991). Sbaglia di 4 o 5 punti, e di più in chi è molto muscoloso: serve solo a dare un'idea. */
export function grassoAOcchio(p: Profilo, kg?: number, oggi = new Date()): [number, number] | null {
  const eta = etaDi(p, oggi);
  if (!kg || !p.altezza_cm || !eta || eta < 18 || !p.sesso || p.gravidanza) return null;
  const x = 1.2 * bmi(kg, p.altezza_cm) + 0.23 * eta - (p.sesso === 'm' ? 10.8 : 0) - 5.4;
  const minimo = p.sesso === 'm' ? 4 : 11;
  return [Math.max(minimo, Math.round(x - 4)), Math.max(minimo + 4, Math.round(x + 4))];
}
/**
 * Il resto dell'energia, tolte proteine e fibra (2 kcal al grammo). I grassi partono da tre decimi e scendono fino a due se i carboidrati
 * restano sotto il 45%: sono gli intervalli di LARN ed EFSA. Un numero scelto a mano resta, e l'altro si adatta.
 */
export function macro(
  energia: number,
  proteine: number,
  mio: { grassi?: number; carboidrati?: number } = {},
  resistenza = false,
) {
  const fibra = Math.max(25, Math.round((energia * 14) / 1000));
  const resta = energia - proteine * 4 - fibra * 2;
  // Chi fa resistenza usa soprattutto carboidrati: i grassi partono da un quarto.
  const quota = Math.max(0.2, Math.min(resistenza ? 0.25 : 0.3, resta / energia - 0.45));
  const grassi =
    mio.grassi ??
    (mio.carboidrati != null ? Math.max(0, a5((resta - mio.carboidrati * 4) / 9)) : a5((energia * quota) / 9));
  return {
    grassi,
    carboidrati: mio.carboidrati ?? Math.max(0, a5((resta - grassi * 9) / 4)),
    fibra,
    /** OMS: non più di un decimo dell'energia */ saturi: Math.floor((energia * 0.1) / 9),
  };
}
const lungo = (p: Profilo) => p.livello === 'preciso' && p.sport === 'resistenza' && (p.sport_ore ?? 0) >= 4;
/** Gli obiettivi di carboidrati, grassi e fibra per l'energia di un giorno. Senza energia o proteine restano solo quelli scritti a mano. */
export function macroDi(p: Profilo, energia: number | null | undefined) {
  const mio = { grassi: p.grassi_g, carboidrati: p.carboidrati_g };
  return energia && p.proteine_g
    ? macro(energia, p.proteine_g, mio, lungo(p))
    : { ...mio, fibra: 25, saturi: undefined };
}
export function piano(p: Profilo, kg?: number, oggi = new Date()): Piano | null {
  const eta = etaDi(p, oggi);
  const riposo = riposoFormula(p, kg, oggi);
  const consumo = consumoFormula(p, kg, oggi);
  if (!riposo || !consumo || !kg || !p.altezza_cm || !eta || senzaPiano(p, oggi, kg)) return null;
  const freni: Freno[] = [];
  const g = p.grasso_misurato ? grassoBuono(p, kg) : undefined;
  const b = bmi(kg, p.altezza_cm);
  const sano = pesoSano(p.altezza_cm, eta);
  let ritmo = p.ritmo_kg ?? 0;
  // Chi è già sotto il peso sano non riceve un piano per dimagrire. Se si conosce il grasso, è quello a dirlo e non il peso.
  if (ritmo < 0 && b < 18.5) {
    ritmo = 0;
    freni.push('sottopeso');
  }
  let energia = consumo + (ritmo * KCAL_KG) / 7;
  // Mai sotto quello che il corpo spende da fermo, e mai più di un quarto in meno: oltre si perde muscolo e non si regge.
  if (ritmo < 0) {
    const quarto = consumo * 0.75;
    if (energia < Math.max(riposo, quarto)) {
      freni.push(riposo >= quarto ? 'riposo' : 'quarto');
      energia = Math.max(riposo, quarto);
      ritmo = Math.round((((energia - consumo) * 7) / KCAL_KG) * 20) / 20;
    }
  }
  // Chi sale troppo in fretta mette soprattutto grasso.
  const tetto = consumo * 1.15;
  if (ritmo > 0 && energia > tetto) {
    freni.push('sopra');
    energia = tetto;
    ritmo = Math.round((((energia - consumo) * 7) / KCAL_KG) * 20) / 20;
  }
  // Chi scende arrotonda in su: nel dubbio si mangia un po' di più.
  energia = ritmo < 0 ? Math.ceil(energia / 50) * 50 : a50(energia);
  // Le proteine servono ai muscoli, non al grasso: con un peso alto si conta un peso intermedio.
  const alto = 25 * (p.altezza_cm / 100) ** 2;
  const conta = g != null ? undefined : kg > alto * 1.08 ? alto + (kg - alto) * 0.25 : kg;
  const proteine = a5(
    g != null
      ? kg * (1 - g / 100) * (ritmo < 0 ? 2.1 : ritmo > 0 ? 2 : 1.4)
      : conta! *
          (ritmo || p.sport === 'forza' || p.sport === 'misto'
            ? 1.6
            : p.sport === 'resistenza'
              ? 1.4
              : eta >= 65
                ? 1.2
                : 1.1),
  );
  const r: Piano = {
    riposo: Math.round(riposo),
    da: comeRiposo(p, kg, oggi),
    pal: palDi(p),
    consumo: a50(consumo),
    energia,
    fra: [a50(energia - SCARTO[p.sesso!]), a50(energia + SCARTO[p.sesso!])],
    ritmo,
    proteine,
    ...macro(energia, proteine, {}, lungo(p)),
    acqua_ml: rifAcqua(p),
    bmi: Math.round(b * 10) / 10,
    pesoSano: sano,
    freni,
  };
  if (p.peso_meta && ritmo) {
    if (ritmo < 0 && p.peso_meta < Math.floor(18.5 * (p.altezza_cm / 100) ** 2)) freni.push('meta-bassa');
    else if (Math.sign(p.peso_meta - kg) === Math.sign(ritmo)) r.settimane = Math.ceil((p.peso_meta - kg) / ritmo);
  }
  return r;
}
