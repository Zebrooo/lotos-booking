// Нижняя панель шага записи: на телефоне закреплена у нижнего края (запас
// под ней даёт подвал, см. app.css), на десктопе — обычный блок.
export function StickyBar({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return <div className={className ? `flow-bar ${className}` : "flow-bar"} style={style}>{children}</div>;
}
