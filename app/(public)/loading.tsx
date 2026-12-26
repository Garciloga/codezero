// Instant fallback for public pages: header and footer stay in place while the page streams in.
export default function PublicLoading() {
  return <main className="wrap public-loading" aria-busy="true">
    <div className="public-loading-block public-loading-title" />
    <div className="public-loading-block public-loading-line" />
    <div className="public-loading-block public-loading-line short" />
    <div className="public-loading-grid">
      <div className="public-loading-block" /><div className="public-loading-block" /><div className="public-loading-block" />
    </div>
  </main>;
}
