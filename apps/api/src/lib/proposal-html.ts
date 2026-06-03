import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ProposalWithLinesDTO, ProposalLineDTO } from '@repo/types';

// ── Company details (hardcoded for MVP — mirrors ProposalTemplate.tsx) ─────────

const COMPANY_NAME = 'Acme Services Ltd.';
const COMPANY_ADDRESS_LINE1 = '123 Business Street';
const COMPANY_ADDRESS_LINE2 = 'Warsaw, 00-001, Poland';
const COMPANY_EMAIL = 'hello@acmeservices.example';
const COMPANY_VAT = 'VAT: PL1234567890';

const PAYMENT_TERMS = 'Payment due within 14 days of invoice date.';

// ── Logo: read once at module load time and encode as data URI ───────────────

/**
 * Resolve the logo from the web app's public directory.
 * The API builds to CJS so we use __dirname (available in CJS) to traverse
 * from the compiled output back to apps/web/public/logo.png.
 * An explicit LOGO_PATH env var can override the lookup entirely.
 */
function loadLogoDataUri(): string {
  const candidates = [
    // Running from source (ts-node / tsx): apps/api/src/lib → apps/web/public
    path.resolve(__dirname, '../../../../apps/web/public/logo.png'),
    // Running from compiled CJS dist: apps/api/dist/lib → apps/web/public
    path.resolve(__dirname, '../../../apps/web/public/logo.png'),
    // Explicit override via environment variable
    ...(process.env.LOGO_PATH ? [process.env.LOGO_PATH] : []),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const buffer = fs.readFileSync(candidate);
      return `data:image/png;base64,${buffer.toString('base64')}`;
    }
  }

  // If the logo cannot be found, return an empty string (logo will be hidden).
  console.warn('[proposal-html] logo.png not found — logo will be omitted from PDF');
  return '';
}

const LOGO_DATA_URI = loadLogoDataUri();

// ── Helpers (mirrors ProposalTemplate.tsx) ────────────────────────────────────

function effectivePrice(line: ProposalLineDTO): number {
  const raw = line.overridePrice !== null ? line.overridePrice : line.basePrice;
  return parseFloat(raw);
}

function lineTotal(line: ProposalLineDTO): number {
  return effectivePrice(line) * line.quantity;
}

function formatAmount(value: number): string {
  return value.toFixed(2);
}

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('T')[0].split('-');
  const d = new Date(Number(year), Number(month) - 1, Number(day));
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/** Escape HTML special characters to prevent XSS / broken markup. */
function esc(value: string | null | undefined): string {
  if (value == null) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── CSS (inlined — mirrors apps/web/src/styles/proposal-template.css) ────────

const CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.5;
    color: #111827;
    background: #ffffff;
  }

  .proposal-template {
    max-width: 800px;
    margin: 0 auto;
    padding: 40px 48px;
  }

  /* Header */
  .proposal-template__header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 40px;
  }

  .proposal-template__logo {
    max-height: 60px;
    max-width: 200px;
    object-fit: contain;
  }

  .proposal-template__company-details {
    text-align: right;
    font-size: 13px;
    color: #4b5563;
    line-height: 1.6;
    font-style: normal;
  }

  .proposal-template__company-details strong {
    display: block;
    font-size: 15px;
    color: #111827;
    margin-bottom: 2px;
  }

  /* Section headings */
  .proposal-template__section-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #6b7280;
    margin: 0 0 6px 0;
  }

  /* Meta block */
  .proposal-template__meta {
    display: flex;
    gap: 48px;
    padding: 20px 0;
    border-top: 2px solid #e5e7eb;
    border-bottom: 1px solid #e5e7eb;
    margin-bottom: 32px;
  }

  .proposal-template__meta-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .proposal-template__meta-label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: #9ca3af;
  }

  .proposal-template__meta-value {
    font-size: 15px;
    font-weight: 600;
    color: #111827;
  }

  /* Description */
  .proposal-template__description {
    margin-bottom: 32px;
  }

  .proposal-template__description-text {
    font-size: 14px;
    color: #374151;
    white-space: pre-wrap;
  }

  /* Line items table */
  .proposal-template__items {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 24px;
  }

  .proposal-template__items thead th {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #6b7280;
    padding: 8px 12px 8px 0;
    border-bottom: 2px solid #e5e7eb;
    text-align: left;
  }

  .proposal-template__items thead th:last-child {
    text-align: right;
    padding-right: 0;
  }

  .proposal-template__items tbody tr {
    border-bottom: 1px solid #f3f4f6;
  }

  .proposal-template__items tbody td {
    padding: 10px 12px 10px 0;
    font-size: 14px;
    color: #374151;
    vertical-align: middle;
  }

  .proposal-template__items tbody td:not(:first-child) {
    text-align: right;
  }

  .proposal-template__items tbody td:last-child {
    padding-right: 0;
    font-weight: 600;
    color: #111827;
  }

  /* Grand total */
  .proposal-template__total-row {
    border-top: 2px solid #111827;
  }

  .proposal-template__total-row td {
    padding: 12px 0 0 0;
  }

  .proposal-template__total-label {
    font-size: 14px;
    font-weight: 700;
    color: #111827;
    text-align: right;
    padding-right: 12px !important;
  }

  .proposal-template__total-amount {
    font-size: 18px;
    font-weight: 800;
    color: #111827;
    text-align: right;
    padding-right: 0;
    white-space: nowrap;
  }

  /* Payment terms */
  .proposal-template__payment-terms {
    margin-top: 40px;
    padding-top: 24px;
    border-top: 1px solid #e5e7eb;
  }

  .proposal-template__payment-terms-text {
    font-size: 13px;
    color: #6b7280;
  }

  /* Footer */
  .proposal-template__footer {
    margin-top: 48px;
    padding-top: 16px;
    border-top: 1px solid #e5e7eb;
    font-size: 11px;
    color: #9ca3af;
    text-align: center;
  }
`;

// ── Template function ─────────────────────────────────────────────────────────

/**
 * Renders a proposal to a self-contained HTML string suitable for Puppeteer.
 *
 * Mirrors the structure of ProposalTemplate.tsx. All external resources
 * (CSS, logo) are inlined so Puppeteer does not need network access.
 */
export function renderProposalHtml(proposal: ProposalWithLinesDTO): string {
  const grandTotal = parseFloat(proposal.total);

  const lineRows = proposal.lines
    .map(
      (line) => `
      <tr>
        <td>${esc(line.name)}</td>
        <td>${line.quantity}</td>
        <td>${formatAmount(effectivePrice(line))}</td>
        <td>${formatAmount(lineTotal(line))}</td>
      </tr>`,
    )
    .join('');

  const descriptionSection = proposal.description
    ? `
    <section class="proposal-template__description">
      <h2 class="proposal-template__section-title">Project description</h2>
      <p class="proposal-template__description-text">${esc(proposal.description)}</p>
    </section>`
    : '';

  const logoImg = LOGO_DATA_URI
    ? `<img src="${LOGO_DATA_URI}" alt="Company logo" class="proposal-template__logo" />`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Proposal — ${esc(proposal.clientName)}</title>
  <style>${CSS}</style>
</head>
<body>
  <div class="proposal-template">

    <!-- Header: logo + company details -->
    <header class="proposal-template__header">
      ${logoImg}
      <address class="proposal-template__company-details">
        <strong>${esc(COMPANY_NAME)}</strong>
        ${esc(COMPANY_ADDRESS_LINE1)}<br />
        ${esc(COMPANY_ADDRESS_LINE2)}<br />
        ${esc(COMPANY_EMAIL)}<br />
        ${esc(COMPANY_VAT)}
      </address>
    </header>

    <!-- Meta: client name, date, status -->
    <section class="proposal-template__meta" aria-label="Proposal details">
      <div class="proposal-template__meta-item">
        <span class="proposal-template__meta-label">Prepared for</span>
        <span class="proposal-template__meta-value">${esc(proposal.clientName)}</span>
      </div>
      <div class="proposal-template__meta-item">
        <span class="proposal-template__meta-label">Date</span>
        <span class="proposal-template__meta-value">${formatDate(proposal.date)}</span>
      </div>
      <div class="proposal-template__meta-item">
        <span class="proposal-template__meta-label">Status</span>
        <span class="proposal-template__meta-value">${esc(proposal.status)}</span>
      </div>
    </section>

    ${descriptionSection}

    <!-- Line items table -->
    <section aria-label="Itemised services">
      <h2 class="proposal-template__section-title">Services</h2>
      <table class="proposal-template__items" aria-label="Proposal line items">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col" style="text-align:right">Quantity</th>
            <th scope="col" style="text-align:right">Unit Price</th>
            <th scope="col" style="text-align:right">Line Total</th>
          </tr>
        </thead>
        <tbody>
          ${lineRows}
        </tbody>
        <tfoot>
          <tr class="proposal-template__total-row">
            <td colspan="3" class="proposal-template__total-label">Grand Total</td>
            <td class="proposal-template__total-amount">${formatAmount(grandTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </section>

    <!-- Payment terms -->
    <section class="proposal-template__payment-terms">
      <h2 class="proposal-template__section-title">Payment terms</h2>
      <p class="proposal-template__payment-terms-text">${esc(PAYMENT_TERMS)}</p>
    </section>

    <!-- Footer -->
    <footer class="proposal-template__footer">
      This proposal was generated by AI Bid Assistant.
    </footer>

  </div>
</body>
</html>`;
}
