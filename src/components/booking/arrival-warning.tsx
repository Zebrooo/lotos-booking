// Блок «Приходите за 10 минут» — пожелание владельца клиники, в дизайне v2 он
// на экране «Готово». На десктопе — крупный красный, на телефоне — оранжевая
// плашка по макету M-Done; текст одинаковый.
const WARN_BG = "#fff4e5";
const WARN_FG = "#7a4a00";

export function ArrivalWarning({ minutes, restLabel, address }: { minutes: number; restLabel: string; address?: string }) {
  return (
    <>
      <div className="only-desktop" style={{ background: "var(--color-danger)", color: "#fff", padding: "var(--warn-pad)", borderRadius: 28, display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontWeight: 800, fontSize: "var(--warn-size)", lineHeight: 1.05, letterSpacing: "-0.02em", textTransform: "uppercase" }}>Приходите за {minutes} минут до приёма</span>
        <span style={{ fontWeight: 800, fontSize: "var(--warn-size2)", lineHeight: 1.15, textTransform: "uppercase" }}>Возьмите паспорт и деньги на оплату приёма — {restLabel}</span>
        <span style={{ fontSize: 15 }}>Перед приёмом в регистратуре нужно подписать документы.{address ? ` Адрес: ${address}.` : ""}</span>
      </div>
      <div className="only-mobile" style={{ background: WARN_BG, color: WARN_FG, padding: 16, borderRadius: 18, display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.25, textTransform: "uppercase", letterSpacing: "0.02em" }}>Приходите за {minutes} минут до приёма</span>
        <span style={{ fontSize: 14 }}>Возьмите паспорт и деньги на оплату приёма — {restLabel}. Перед приёмом в регистратуре нужно подписать документы.{address ? ` Адрес: ${address}.` : ""}</span>
      </div>
    </>
  );
}
