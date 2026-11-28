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
  @media (max-width:640px){.bo{padding:12px}}

  .bo-back{display:inline-flex;align-items:center;gap:6px;margin:0 0 10px;padding:6px 14px 6px 10px;border-radius:999px;background:#fff;border:1px solid #d1d5db;color:#374151;font-size:13px;font-weight:600;text-decoration:none}
  .bo-back:hover{background:#f3f4f6}
  .bo h1{word-break:break-word}
  .bo-tabs{overflow-x:auto;-webkit-overflow-scrolling:touch}
  @media (max-width:700px){
    .bo-tabs{flex-wrap:nowrap;padding-bottom:6px;margin-right:-12px;padding-right:12px}
    .bo-tabs a{flex:0 0 auto;white-space:nowrap}
    .bo-bar{align-items:stretch}.bo-bar>*{flex:1 1 100%;min-width:0}
    .bo-bar select,.bo-bar input,.bo-bar .bo-btn{width:100%;box-sizing:border-box}
    /* iOS month/date pickers have a wide built-in minimum: let them shrink to the screen */
    .bo-bar label{display:block;min-width:0;max-width:100%}
    .bo-bar input[type=month],.bo-bar input[type=date]{min-width:0;max-width:100%;-webkit-appearance:none;appearance:none;height:44px;text-align:left}
    .bo-card{overflow:visible;background:transparent;border:0}
    /* tables turn into one card per row on phones */
    .bo table.stack,.bo table.stack tbody,.bo table.stack tfoot,.bo table.stack tr,.bo table.stack td{display:block;width:100%;box-sizing:border-box}
    .bo table.stack thead,.bo table.stack td:empty{display:none}
    .bo table.stack tbody tr{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px 14px;margin-bottom:10px}
    .bo table.stack tfoot tr{background:#faf5ff;border:1px solid #e9d5ff;border-radius:14px;padding:12px 14px}
    .bo table.stack td{border:0;padding:5px 0;display:flex;justify-content:space-between;align-items:baseline;gap:14px;text-align:right}
    .bo table.stack td:before{content:attr(data-label);flex:0 0 38%;text-align:left;font-size:12px;font-weight:600;color:#6b7280}
    .bo table.stack td[data-label=""]{display:block;text-align:left}
    .bo table.stack td[data-label=""]:before,.bo table.stack td[data-label="#"]{display:none}
    .bo table.stack td.num,.bo table.stack td{white-space:normal}
    .bo table.stack td[data-label="Branch"],.bo table.stack td[data-label="Member"]{display:block;text-align:left;font-size:16px;padding-bottom:8px}
    .bo table.stack td[data-label="Branch"]:before,.bo table.stack td[data-label="Member"]:before{display:none}
    .bo table.stack td .muted{text-align:right}
    .bo table.stack td[data-label="Branch"] .muted{text-align:left}
    .bo table.stack td[data-label="Actions"]{justify-content:flex-start;flex-wrap:wrap;padding-top:10px}
    .bo-modal .box{max-width:100%;padding:16px}
    .bo-grid{grid-template-columns:1fr}
  }
  @media (min-width:701px) and (max-width:1000px){.bo{padding:16px}.bo th,.bo td{padding:9px 8px;font-size:13px}}
`;
