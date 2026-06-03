import type { ProposalWithLinesDTO, ProposalLineDTO } from '@repo/types';
import '../../styles/proposal-template.css';

// ─── Company details (hardcoded for MVP) ─────────────────────────────────────

const COMPANY_NAME = 'Acme Services Ltd.';
const COMPANY_ADDRESS_LINE1 = '123 Business Street';
const COMPANY_ADDRESS_LINE2 = 'Warsaw, 00-001, Poland';
const COMPANY_EMAIL = 'hello@acmeservices.example';
const COMPANY_VAT = 'VAT: PL1234567890';

const PAYMENT_TERMS = 'Payment due within 14 days of invoice date.';

// ─── Helpers ─────────────────────────────────────────────────────────────────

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
  // isoDate is a yyyy-mm-dd string from the API
  const [year, month, day] = isoDate.split('T')[0].split('-');
  const d = new Date(Number(year), Number(month) - 1, Number(day));
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

// ─── Component ───────────────────────────────────────────────────────────────

export interface ProposalTemplateProps {
  proposal: ProposalWithLinesDTO;
}

/**
 * ProposalTemplate — pure presentational component.
 * Accepts a full proposal with lines and renders a self-contained HTML/CSS document
 * suitable for both the browser preview page and Puppeteer PDF generation.
 *
 * No state, no hooks. Styles live in proposal-template.css (inline-safe, no external
 * font imports) so Puppeteer can render the component without fetching remote resources.
 */
export function ProposalTemplate({ proposal }: ProposalTemplateProps) {
  const grandTotal = parseFloat(proposal.total);

  return (
    <div className="proposal-template" data-testid="proposal-template">
      {/* ── Header: logo + company details ── */}
      <header className="proposal-template__header">
        <img
          src="/logo.png"
          alt="Company logo"
          className="proposal-template__logo"
        />
        <address className="proposal-template__company-details">
          <strong>{COMPANY_NAME}</strong>
          {COMPANY_ADDRESS_LINE1}
          <br />
          {COMPANY_ADDRESS_LINE2}
          <br />
          {COMPANY_EMAIL}
          <br />
          {COMPANY_VAT}
        </address>
      </header>

      {/* ── Meta: client name + proposal date ── */}
      <section className="proposal-template__meta" aria-label="Proposal details">
        <div className="proposal-template__meta-item">
          <span className="proposal-template__meta-label">Prepared for</span>
          <span
            className="proposal-template__meta-value"
            data-testid="proposal-client-name"
          >
            {proposal.clientName}
          </span>
        </div>
        <div className="proposal-template__meta-item">
          <span className="proposal-template__meta-label">Date</span>
          <span
            className="proposal-template__meta-value"
            data-testid="proposal-date"
          >
            {formatDate(proposal.date)}
          </span>
        </div>
        <div className="proposal-template__meta-item">
          <span className="proposal-template__meta-label">Status</span>
          <span
            className="proposal-template__meta-value"
            data-testid="proposal-status"
          >
            {proposal.status}
          </span>
        </div>
      </section>

      {/* ── Project description ── */}
      {proposal.description && (
        <section className="proposal-template__description">
          <h2 className="proposal-template__section-title">Project description</h2>
          <p
            className="proposal-template__description-text"
            data-testid="proposal-description"
          >
            {proposal.description}
          </p>
        </section>
      )}

      {/* ── Line items table ── */}
      <section aria-label="Itemised services">
        <h2 className="proposal-template__section-title">Services</h2>
        <table className="proposal-template__items" aria-label="Proposal line items">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col" style={{ textAlign: 'right' }}>
                Quantity
              </th>
              <th scope="col" style={{ textAlign: 'right' }}>
                Unit Price
              </th>
              <th scope="col" style={{ textAlign: 'right' }}>
                Line Total
              </th>
            </tr>
          </thead>
          <tbody>
            {proposal.lines.map((line) => (
              <tr key={line.id} data-testid={`proposal-line-${line.id}`}>
                <td>{line.name}</td>
                <td>{line.quantity}</td>
                <td>{formatAmount(effectivePrice(line))}</td>
                <td>{formatAmount(lineTotal(line))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="proposal-template__total-row">
              <td colSpan={3} className="proposal-template__total-label">
                Grand Total
              </td>
              <td
                className="proposal-template__total-amount"
                data-testid="proposal-total"
              >
                {formatAmount(grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {/* ── Payment terms ── */}
      <section className="proposal-template__payment-terms">
        <h2 className="proposal-template__section-title">Payment terms</h2>
        <p className="proposal-template__payment-terms-text">{PAYMENT_TERMS}</p>
      </section>

      {/* ── Footer ── */}
      <footer className="proposal-template__footer">
        This proposal was generated by AI Bid Assistant.
      </footer>
    </div>
  );
}
