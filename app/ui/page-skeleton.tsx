import "./page-skeleton.css";

export default function PageSkeleton({ documentLoading = false }: { documentLoading?: boolean }) {
  return <div className={documentLoading ? "page-skeleton page-reload-screen" : "page-skeleton"} role="status">
    <span className="sr-only">Loading page…</span>
    <div className="page-skeleton-sidebar" aria-hidden="true">
      <div className="page-skeleton-brand"><span /><span /></div>
      <div className="page-skeleton-navigation">
        {Array.from({ length: 10 }, (_, index) => <div key={index}><span /><span /></div>)}
      </div>
      <div className="page-skeleton-nav-footer"><span /><span /></div>
    </div>
    <div className="page-skeleton-header" aria-hidden="true">
      <div className="page-skeleton-brand"><span /><span /></div>
      <div className="page-skeleton-actions"><span /><span /><span /><span /></div>
    </div>
    <div className="page-skeleton-content" aria-hidden="true">
      <div className="page-skeleton-title"><span /><span /></div>
      <div className="page-skeleton-card"><span /><span /><span /><span /></div>
      <div className="page-skeleton-card"><span /><span /><span /></div>
      <div className="page-skeleton-card"><span /><span /><span /></div>
    </div>
  </div>;
}
