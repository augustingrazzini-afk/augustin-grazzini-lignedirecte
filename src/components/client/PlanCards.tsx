"use client";
import { useState } from "react";
import { PERIODS, PERIOD_IDS, PLAN_PRICES, perMonth, euros, type Period } from "@/lib/billing";

type Card = { id: "starter" | "agency" | "premium"; name: string; tag: string; yes: string[]; no: string[]; links: Record<Period, string | null> };

/** Choix du rythme de paiement : mensuel, trimestriel ou annuel. */
export function PeriodToggle({ value, onChange, className = "seg" }: { value: Period; onChange: (p: Period) => void; className?: string }) {
  return (
    <div className={`${className} period-toggle`} role="group" aria-label="Rythme de paiement">
      {PERIOD_IDS.map((p) => (
        <button key={p} type="button" aria-pressed={p === value} aria-current={p === value ? "true" : undefined} onClick={() => onChange(p)}>
          <span>{PERIODS[p].label}</span>{PERIODS[p].note && <small>{PERIODS[p].note}</small>}
        </button>
      ))}
    </div>
  );
}

/** Choix du nombre d'utilisateurs (commerciaux suivis), avec + et −. */
export function SeatPicker({ value, onChange, className = "" }: { value: number; onChange: (n: number) => void; className?: string }) {
  const set = (n: number) => onChange(Math.min(500, Math.max(1, Math.round(n) || 1)));
  return (
    <div className={`seat-pick ${className}`}>
      <span>Nombre d&apos;utilisateurs</span>
      <button type="button" aria-label="Un utilisateur de moins" onClick={() => set(value - 1)}>−</button>
      <input type="number" min={1} max={500} value={value} onChange={(e) => set(Number(e.target.value))} aria-label="Nombre d'utilisateurs" />
      <button type="button" aria-label="Un utilisateur de plus" onClick={() => set(value + 1)}>+</button>
    </div>
  );
}
const total = (id: "starter" | "agency" | "premium", period: Period, seats: number) => euros(Math.round(PLAN_PRICES[id][period] * seats * 100) / 100);

/** Ce qui est prélevé à chaque échéance, en clair. */
export const billedLine = (id: Card["id"], period: Period) =>
  period === "month" ? "HT par utilisateur et par mois" : `HT par utilisateur et ${PERIODS[period].each}, soit ${euros(perMonth(id, period))} € par mois`;

/** Les 3 formules à la souscription, avec le choix du rythme de paiement. Essentiel est mise en avant. */
export function PlanCards({ cards, canBuy, checkout, seats: initial = 1 }: { cards: Card[]; canBuy: boolean; checkout: boolean; seats?: number }) {
  const [period, setPeriod] = useState<Period>("month");
  const [seats, setSeats] = useState(Math.max(1, initial));
  return (
    <>
      <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap", margin: "0 0 16px" }}><PeriodToggle value={period} onChange={setPeriod} /><SeatPicker value={seats} onChange={setSeats} /></div>
      <div className="grid g-3e plans">
        {cards.map((c) => {
          const best = c.id === "agency", link = c.links[period];
          return (
            <form key={c.id} action={link || "/api/billing"} method={link ? "get" : "post"} className={`card price${best ? " lp-best" : ""}${c.id === "starter" ? " plan-low" : ""}`}>
              {link ? Array.from(new URL(link).searchParams).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)
                : <><input type="hidden" name="action" value="checkout" /><input type="hidden" name="plan" value={c.id} /></>}
              <div className="plan-top"><h2>{c.name}</h2><span className={`pill${best ? " win" : " mute"}`}>{c.tag}</span></div>
              <div className="amt" style={{ whiteSpace: "nowrap" }}>{euros(PLAN_PRICES[c.id][period])} €</div>
              <div className="muted small" style={{ margin: "-4px 0 4px" }}>{billedLine(c.id, period)}</div>
              <div className="seat-total">{seats} {seats > 1 ? "utilisateurs" : "utilisateur"} : <b>{total(c.id, period, seats)} € HT</b> {PERIODS[period].each}</div>
              <ul>
                {c.yes.map((t) => <li key={t}>{t}</li>)}
                {c.no.map((t) => <li key={t} className="plan-no">{t}</li>)}
              </ul>
              {canBuy && <button className={`btn${best ? " primary" : ""}`} disabled={!link && !checkout}>Essayer {c.name} 7 jours</button>}
              {canBuy && link && <p className="muted small" style={{ margin: "8px 0 0" }}>Indiquez {seats} {seats > 1 ? "utilisateurs" : "utilisateur"} sur la page de paiement (modifiable ensuite).</p>}
            </form>
          );
        })}
      </div>
    </>
  );
}

/** Grille des tarifs du site public, avec le même choix de rythme. */
export function SitePrices({ cards, start }: { cards: Omit<Card, "links">[]; start: string }) {
  const [period, setPeriod] = useState<Period>("month");
  const [seats, setSeats] = useState(3);
  return (
    <>
      <PeriodToggle value={period} onChange={setPeriod} className="st-period" />
      <SeatPicker value={seats} onChange={setSeats} className="st-seats" />
      <div className="st-pr">
        {cards.map((c) => (
          <div key={c.id} className={c.id === "agency" ? "best" : c.id === "starter" ? "low" : ""}>
            <h3>{c.name}<small>{c.tag.toUpperCase()}</small></h3>
            <div className="st-amt">{euros(PLAN_PRICES[c.id][period])}€</div>
            <div className="st-unit">HT par utilisateur et {PERIODS[period].each}{period !== "month" && <em>soit {euros(perMonth(c.id, period))} € par mois</em>}</div>
            <div className="st-seat-total">{seats} {seats > 1 ? "utilisateurs" : "utilisateur"} : <b>{total(c.id, period, seats)} € HT</b> {PERIODS[period].each}</div>
            <ul>
              {c.yes.map((t) => <li key={t}>{t}</li>)}
              {c.no.map((t) => <li key={t} className="no">{t}</li>)}
            </ul>
            <a className="b" href={start}>ESSAYER 7 JOURS →</a>
          </div>
        ))}
      </div>
    </>
  );
}
