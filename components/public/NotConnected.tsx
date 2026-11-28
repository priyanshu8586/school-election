export default function NotConnected({ what }: { what: string }) {
  return (
    <div className="notice" role="status">
      <strong>Election data is not connected yet.</strong>
      <span className="muted">{what} will appear here once the school administrator connects the database.</span>
    </div>
  );
}
