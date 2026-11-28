export default function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="notice" role="status">
      <strong>{title}</strong>
      {hint && <span className="muted">{hint}</span>}
    </div>
  );
}
