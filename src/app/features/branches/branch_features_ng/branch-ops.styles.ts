// src/app/features/branches/branch-ops.styles.ts
// One small stylesheet shared by the new branch screens (keeps each component to a single file).
export const BRANCH_OPS_CSS = `
  .bo{padding:20px;max-width:1200px;margin:0 auto}
  .bo h1{font-size:22px;margin:0 0 4px;color:#111827}
  .bo .sub{color:#6b7280;font-size:14px;margin:0 0 16px}
  .bo-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
  .bo-tabs a{padding:8px 14px;border-radius:999px;background:#f3f4f6;color:#374151;text-decoration:none;font-size:13px;font-weight:600}
  .bo-tabs a.on{background:#5b2bb5;color:#fff}
  .bo-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
  .bo-bar select,.bo-bar input,.bo input,.bo select,.bo textarea{border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font-size:14px;background:#fff;font-family:inherit}
  .bo textarea{width:100%;min-height:70px;box-sizing:border-box}
  .bo-btn{background:#5b2bb5;color:#fff;border:0;border-radius:8px;padding:9px 14px;font-weight:600;cursor:pointer;font-size:14px}
  .bo-btn.sec{background:#fff;color:#374151;border:1px solid #d1d5db}
  .bo-btn.sm{padding:5px 10px;font-size:12px}
  .bo-btn:disabled{opacity:.5;cursor:not-allowed}
  .bo-card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:auto}
  .bo table{width:100%;border-collapse:collapse;font-size:14px}
  .bo th{background:#f9fafb;text-align:left;padding:10px 12px;font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.03em;white-space:nowrap}
  .bo th.sortable{cursor:pointer}
  .bo td{padding:11px 12px;border-top:1px solid #f1f2f4;vertical-align:top}
  .bo td.num,.bo th.num{text-align:right;white-space:nowrap}
  .bo tfoot td{font-weight:700;background:#faf5ff}
  .bo .muted{color:#6b7280;font-size:12px}
  .bo .up{color:#059669}.bo .down{color:#dc2626}
  .bo .chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600}
  .chip.ok{background:#d1fae5;color:#065f46}.chip.warn{background:#fef3c7;color:#92400e}.chip.bad{background:#fee2e2;color:#991b1b}.chip.grey{background:#f3f4f6;color:#4b5563}
  .bo .err{background:#fee2e2;color:#991b1b;padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:14px}
  .bo .okmsg{background:#d1fae5;color:#065f46;padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:14px}
  .bo .empty{padding:30px;text-align:center;color:#6b7280}
  .bo-modal{position:fixed;inset:0;background:rgba(17,24,39,.5);display:flex;align-items:center;justify-content:center;z-index:1000;padding:16px}
  .bo-modal .box{background:#fff;border-radius:14px;width:100%;max-width:460px;padding:20px;max-height:90vh;overflow:auto}
  .bo-modal h3{margin:0 0 12px}
  .bo-modal label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px;color:#374151}
  .bo-modal input,.bo-modal select,.bo-modal textarea{width:100%;box-sizing:border-box}
  .bo-modal .row{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}
  .bo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
  .bo-tile{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:14px}
  .bo-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
  .bo-form label{display:block;font-size:13px;font-weight:600;margin-bottom:4px;color:#374151}
  .bo-form input{width:100%;box-sizing:border-box}
  @media (max-width:640px){.bo{padding:12px}.bo th,.bo td{padding:8px}}
`;
