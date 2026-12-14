/**
 * A simple, email-client-safe HTML layout (tables and inline styles) plus the
 * plain-text version of the same message.
 */
export interface MailTemplate {
  title: string;
  greeting?: string;
  paragraphs: string[];
  /** Label/value rows shown in a highlighted box, e.g. the sign-in details. */
  details?: { label: string; value: string }[];
  button?: { label: string; url: string };
  footer?: string[];
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMail(template: MailTemplate) {
  const text = [
    ...(template.greeting ? [template.greeting, ''] : []),
    ...template.paragraphs.flatMap((line) => [line, '']),
    ...(template.details ?? []).map((row) => `${row.label}: ${row.value}`),
    ...(template.details?.length ? [''] : []),
    ...(template.button ? [`${template.button.label}: ${template.button.url}`, ''] : []),
    ...(template.footer ?? []).flatMap((line) => [line]),
    '',
    'FlowEdu',
  ].join('\n');

  const paragraph = (line: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(line)}</p>`;

  const details = template.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;background:#eef2ff;border-radius:12px;">
        <tr><td style="padding:16px 20px;">
          ${template.details
            .map(
              (row) => `<div style="margin:4px 0;font-size:15px;color:#334155;">
                <span style="display:inline-block;min-width:90px;color:#64748b;">${escapeHtml(row.label)}</span>
                <strong style="font-family:Consolas,Menlo,monospace;font-size:16px;color:#0f172a;">${escapeHtml(row.value)}</strong>
              </div>`,
            )
            .join('')}
        </td></tr>
      </table>`
    : '';

  const button = template.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
        <tr><td style="border-radius:10px;background:#4f46e5;">
          <a href="${escapeHtml(template.button.url)}" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(template.button.label)}</a>
        </td></tr>
      </table>
      <p style="margin:0 0 16px;font-size:13px;color:#64748b;">Or open this link: <a href="${escapeHtml(template.button.url)}" style="color:#4f46e5;">${escapeHtml(template.button.url)}</a></p>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(template.title)}</title></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:Inter,Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
        <tr><td style="padding:28px 32px 8px;font-size:22px;font-weight:800;color:#4f46e5;letter-spacing:-0.5px;">FlowEdu</td></tr>
        <tr><td style="padding:8px 32px 8px;">
          <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a;">${escapeHtml(template.title)}</h1>
          ${template.greeting ? paragraph(template.greeting) : ''}
          ${template.paragraphs.map(paragraph).join('')}
          ${details}
          ${button}
          ${(template.footer ?? []).map((line) => `<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#64748b;">${escapeHtml(line)}</p>`).join('')}
        </td></tr>
        <tr><td style="padding:16px 32px 28px;font-size:12px;color:#94a3b8;">FlowEdu · Language learning platform</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { text, html };
}
