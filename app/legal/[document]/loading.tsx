export default function LoadingLegalDocument() {
  return <div className="legal-document-layout legal-document-loading" role="status">
    <span className="sr-only">Loading legal document…</span>
    <div className="legal-document-panel legal-document-navigation" aria-hidden="true">
      <span /><span /><span /><span />
    </div>
    <div className="legal-document-panel legal-document-article" aria-hidden="true">
      <div className="legal-document-heading"><span /></div>
      <div className="legal-document-section"><span /><span /><span /></div>
      <div className="legal-document-section"><span /><span /><span /></div>
    </div>
    <div className="legal-document-panel legal-document-sidebar" aria-hidden="true">
      <span /><span /><span />
    </div>
  </div>;
}
