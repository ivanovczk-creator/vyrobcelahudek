import {
  DEFAULT_ORDER_EMAIL_FROM,
  ORDER_NOTIFICATION_EMAIL,
  PACKAGING_NOTICE,
  googleReviewUrl,
  paymentConfig,
  siteConfig,
} from '../config/site';
import { formatDateCz } from './dates';
import type { OrderResult } from './order';

/**
 * Odesílání e-mailů k objednávce (volitelné).
 *
 * Zapne se nastavením proměnných prostředí (Netlify → Site settings → Environment variables):
 *   RESEND_API_KEY   – API klíč z https://resend.com
 *   ORDER_EMAIL_FROM – (volitelné) odesílatel ověřený v Resend; výchozí viz DEFAULT_ORDER_EMAIL_FROM v src/config/site.ts
 * Bez RESEND_API_KEY se objednávka jen zapíše do logu funkce (Netlify → Logs → Functions).
 *
 * Notifikace o nové objednávce chodí na ORDER_NOTIFICATION_EMAIL (src/config/site.ts),
 * stejná adresa je Reply-To v potvrzení pro zákazníka.
 *
 * Chcete-li použít jinou službu, upravte jen funkci `send` níže.
 */

const env = (key: string): string | undefined =>
  (typeof process !== 'undefined' ? process.env?.[key] : undefined) ?? (import.meta.env as Record<string, string | undefined>)[key];

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const kc = (n: number) => `${n.toLocaleString('cs-CZ')} Kč`;

async function send(apiKey: string, payload: { from: string; to: string[]; subject: string; html: string; text?: string; reply_to?: string },
) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

function summaryHtml(o: OrderResult) {
  const rows = o.lines.map((l) => `<li>${l.qty}× ${esc(l.name)} – ${kc(l.lineTotal)}</li>`).join('');
  return `<ul>${rows}</ul><p><strong>Celkem: ${kc(o.total)}</strong></p>
<p>Vyzvednutí: <strong>${esc(formatDateCz(o.date))}, ${esc(o.time)}</strong><br>
${esc(siteConfig.pickup.shopName)}, ${esc(siteConfig.pickup.street)}, ${esc(siteConfig.pickup.zip)} ${esc(siteConfig.pickup.city)}</p>`;
}

function summaryText(o: OrderResult) {
  const rows = o.lines.map((l) => `- ${l.qty}× ${l.name} – ${kc(l.lineTotal)}`).join('\n');
  return `${rows}

Celkem: ${kc(o.total)}

Vyzvednutí: ${formatDateCz(o.date)}, ${o.time}
${siteConfig.pickup.shopName}, ${siteConfig.pickup.street}, ${siteConfig.pickup.zip} ${siteConfig.pickup.city}`;
}

const REVIEW_INTRO = 'Až si lahůdky vyzvednete a ochutnáte, budeme moc rádi za krátké hodnocení na Googlu:';
const REVIEW_LABEL = 'Napsat recenzi na Googlu';

/** Doporučení recenze – jen na konci potvrzení pro zákazníka (ne v notifikaci pro obchodníka). */
const reviewHtml = `<hr style="border:0;border-top:1px solid #e5e5e5;margin:24px 0 16px">
<p>${REVIEW_INTRO}</p>
<p><a href="${esc(googleReviewUrl)}" style="display:inline-block;padding:10px 18px;background:#7a1f2b;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">${REVIEW_LABEL}</a></p>`;

const reviewText = `--
${REVIEW_INTRO}
${REVIEW_LABEL}: ${googleReviewUrl}`;

export async function sendOrderEmails(o: OrderResult): Promise<void> {
  const apiKey = env('RESEND_API_KEY');
  if (!apiKey) return;
  const from = env('ORDER_EMAIL_FROM')?.trim() || DEFAULT_ORDER_EMAIL_FROM;

  const shopEmail = ORDER_NOTIFICATION_EMAIL;

  // Oba e-maily se odesílají nezávisle: chyba jednoho nesmí zabránit doručení druhého.
  const shopMail = send(apiKey, {
    from,
    to: [shopEmail],
    reply_to: o.email,
    subject: `Nová objednávka ${o.vs} – ${o.name}`,
    html: `<h2>Nová objednávka ${esc(o.vs)}</h2>
${summaryHtml(o)}
<p>Zákazník: ${esc(o.name)}, ${esc(o.phone)}, ${esc(o.email)}</p>
<p>Poznámka: ${o.note ? esc(o.note).replace(/\n/g, '<br>') : '–'}</p>`,
  });

  const customerMail = send(apiKey, {
    from,
    to: [o.email],
    reply_to: shopEmail,
    subject: `Objednávka ${o.vs} přijata – ${siteConfig.name}`,
    html: `<h2>Děkujeme za objednávku!</h2>
${summaryHtml(o)}
<p style="color:#555"><em>${esc(PACKAGING_NOTICE)}</em></p>
<p>Platba převodem na účet <strong>${esc(paymentConfig.accountNumber)}</strong> (${esc(paymentConfig.recipientName)}), IBAN <strong>${esc(paymentConfig.ibanFormatted)}</strong>, variabilní symbol <strong>${esc(o.vs)}</strong>, částka <strong>${kc(o.total)}</strong>.
QR kód najdete na stránce po odeslání objednávky.</p>
<p>V případě dotazů volejte:<br />${siteConfig.contact.phones.map((p) => esc(p)).join('<br />')}</p>
${reviewHtml}`,
    text: `Děkujeme za objednávku!

${summaryText(o)}

${PACKAGING_NOTICE}

Platba převodem na účet ${paymentConfig.accountNumber} (${paymentConfig.recipientName}), IBAN ${paymentConfig.ibanFormatted}, variabilní symbol ${o.vs}, částka ${kc(o.total)}.
QR kód najdete na stránce po odeslání objednávky.

V případě dotazů volejte:
${siteConfig.contact.phones.join('\n')}

${reviewText}`,
  });

  const results = await Promise.allSettled([shopMail, customerMail]);
  const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed.length) throw new AggregateError(failed.map((f) => f.reason), 'Odeslání e-mailu selhalo');
}
