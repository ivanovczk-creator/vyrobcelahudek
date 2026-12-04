import {
  DEFAULT_ORDER_EMAIL_FROM,
  ORDER_NOTIFICATION_EMAIL,
  PACKAGING_NOTICE,
  SITE_URL,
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
 * HTML e-maily: tabulkový layout (max. 600 px), pouze inline CSS, bez externích stylů – kvůli Gmailu, Seznamu,
 * Apple Mailu a Outlooku. Ke každému e-mailu se posílá i čistá textová verze (doručitelnost).
 *
 * Chcete-li použít jinou službu, upravte jen funkci `send` níže.
 */

const env = (key: string): string | undefined =>
  (typeof process !== 'undefined' ? process.env?.[key] : undefined) ?? (import.meta.env as Record<string, string | undefined>)[key];

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const NBSP = '\u00a0';
const kc = (n: number) =>
  `${n.toLocaleString('cs-CZ', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}${NBSP}Kč`;
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Barvy a písma podle webu (viz src/styles/global.css). */
const C = {
  page: '#f7f3ec',
  card: '#ffffff',
  border: '#e3d6bb',
  text: '#1f2937',
  muted: '#5b6470',
  accent: '#721d2a',
  accentSoft: '#fbf1f2',
  accentBorder: '#e7c4ca',
  cream: '#faf6ee',
  noteBg: '#fff4cf',
  noteBorder: '#f0d27a',
} as const;
const SANS = "Arial,Helvetica,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

const LOGO_URL = `${SITE_URL}/images/logo-email.png`;
const QR_CID = 'qr-platba';

const pickupAddress = () => {
  const p = siteConfig.pickup;
  return `${p.shopName}, ${p.street}, ${p.zip} ${p.city}`;
};

// ---------------------------------------------------------------------------------------------------------------
// Stavební bloky HTML
// ---------------------------------------------------------------------------------------------------------------

/** Společný rámec: krémové pozadí, bílá karta (max. 600 px) a skrytý preheader. */
function layout(title: string, preheader: string, inner: string): string {
  return `<!DOCTYPE html>
<html lang="cs" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${C.page};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;color:${C.page};font-size:1px;line-height:1px;mso-hide:all;">${esc(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.card}" style="width:100%;max-width:600px;background-color:${C.card};border:1px solid ${C.border};border-top:4px solid ${C.accent};border-radius:16px;">
${inner}
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td align="center" style="padding:16px 12px 0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.muted};">
${esc(siteConfig.name)} &ndash; ${esc(siteConfig.owner)}, ${esc(siteConfig.city)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Jeden řádek karty s odsazením. */
const row = (content: string, padding = '0 28px 20px') =>
  `<tr><td style="padding:${padding};font-family:${SANS};font-size:15px;line-height:22px;color:${C.text};">${content}</td></tr>`;

/** Jemně podbarvený rámeček (vnořená tabulka, funguje i v Outlooku). */
function box(content: string, bg: string, borderColor: string, padding = '16px 18px'): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="width:100%;background-color:${bg};border:1px solid ${borderColor};border-radius:12px;">
<tr><td style="padding:${padding};font-family:${SANS};font-size:15px;line-height:22px;color:${C.text};">${content}</td></tr>
</table>`;
}

/** „Bulletproof“ tlačítko – funguje i bez podpory CSS v Outlooku. */
function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
<tr><td align="center" bgcolor="${C.accent}" style="background-color:${C.accent};border-radius:999px;">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:12px 26px;font-family:${SANS};font-size:15px;font-weight:bold;line-height:20px;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(label)}</a>
</td></tr>
</table>`;
}

const smallLabel = (text: string) =>
  `<div style="font-family:${SANS};font-size:12px;line-height:16px;letter-spacing:1px;text-transform:uppercase;color:${C.accent};font-weight:bold;">${esc(text)}</div>`;

/** Dvousloupcový řádek „popisek – hodnota“ (platební údaje, kontakty). */
function kvRows(rows: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
${rows
  .map(
    ([k, v]) => `<tr>
<td valign="top" style="padding:4px 12px 4px 0;font-family:${SANS};font-size:14px;line-height:20px;color:${C.muted};white-space:nowrap;">${esc(k)}</td>
<td valign="top" align="right" style="padding:4px 0;font-family:${SANS};font-size:15px;line-height:20px;color:${C.text};font-weight:bold;">${v}</td>
</tr>`,
  )
  .join('\n')}
</table>`;
}

function contactHtml(): string {
  const { person, phones, email } = siteConfig.contact;
  const tel = phones.map((p) => `<a href="${esc(telHref(p))}" style="color:${C.accent};font-weight:bold;text-decoration:none;">${esc(p)}</a>`).join('<br>');
  return `<strong>${esc(person)}</strong><br>${tel}<br><a href="mailto:${esc(email)}" style="color:${C.accent};text-decoration:underline;">${esc(email)}</a>`;
}

// ---------------------------------------------------------------------------------------------------------------
// E-mail pro zákazníka
// ---------------------------------------------------------------------------------------------------------------

function itemsTable(o: OrderResult): string {
  const th = (label: string, align: string) =>
    `<td align="${align}" style="padding:8px 0;border-bottom:2px solid ${C.border};font-family:${SANS};font-size:12px;line-height:16px;letter-spacing:1px;text-transform:uppercase;color:${C.muted};font-weight:bold;">${label}</td>`;
  const body = o.lines
    .map(
      (l) => `<tr>
<td valign="top" style="padding:10px 8px 10px 0;border-bottom:1px solid #efe7d6;font-family:${SANS};font-size:15px;line-height:21px;color:${C.text};">${esc(l.name)}<br><span style="font-size:12px;line-height:16px;color:${C.muted};">${kc(l.unitPrice)} / ks</span></td>
<td valign="top" align="center" style="padding:10px 8px;border-bottom:1px solid #efe7d6;font-family:${SANS};font-size:15px;line-height:21px;color:${C.text};white-space:nowrap;">${l.qty}${NBSP}ks</td>
<td valign="top" align="right" style="padding:10px 0 10px 8px;border-bottom:1px solid #efe7d6;font-family:${SANS};font-size:15px;line-height:21px;color:${C.text};white-space:nowrap;">${kc(l.lineTotal)}</td>
</tr>`,
    )
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
<tr>${th('Položka', 'left')}${th('Množství', 'center')}${th('Cena', 'right')}</tr>
${body}
<tr>
<td colspan="2" style="padding:14px 8px 4px 0;font-family:${SANS};font-size:17px;line-height:24px;color:${C.text};font-weight:bold;">Celkem</td>
<td align="right" style="padding:14px 0 4px 8px;font-family:${SANS};font-size:17px;line-height:24px;color:${C.accent};font-weight:bold;white-space:nowrap;">${kc(o.total)}</td>
</tr>
</table>
<p style="margin:10px 0 0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.muted};">${esc(PACKAGING_NOTICE)}</p>`;
}

function customerHtml(o: OrderResult, hasQr: boolean): string {
  const header = `<tr><td align="center" style="padding:28px 28px 8px;">
<img src="${LOGO_URL}" width="72" height="72" alt="${esc(siteConfig.name)} – ${esc(siteConfig.owner)}" style="display:block;border:0;outline:none;text-decoration:none;width:72px;height:72px;margin:0 auto;">
</td></tr>
<tr><td align="center" style="padding:8px 28px 4px;font-family:${SERIF};font-size:28px;line-height:34px;color:${C.accent};font-weight:bold;">Děkujeme za objednávku</td></tr>
<tr><td align="center" style="padding:0 28px 22px;font-family:${SANS};font-size:15px;line-height:22px;color:${C.muted};">Objednávka č. <strong style="color:${C.text};">${esc(o.vs)}</strong></td></tr>`;

  const greeting = row(`Dobrý den, ${esc(o.name)}, vaši objednávku jsme přijali a připravíme ji čerstvě na míru.`);

  const pickup = row(
    box(
      `${smallLabel('Vyzvednutí')}
<div style="padding-top:6px;font-family:${SERIF};font-size:20px;line-height:26px;color:${C.text};font-weight:bold;">${esc(capitalize(formatDateCz(o.date)))}, ${esc(o.time)}</div>
<div style="padding-top:6px;font-family:${SANS};font-size:14px;line-height:20px;color:${C.text};">${esc(siteConfig.pickup.shopName)}<br>${esc(siteConfig.pickup.street)}, ${esc(siteConfig.pickup.zip)} ${esc(siteConfig.pickup.city)}</div>`,
      C.accentSoft,
      C.accentBorder,
    ),
  );

  const items = row(`${smallLabel('Přehled objednávky')}<div style="height:6px;line-height:6px;font-size:0;">&nbsp;</div>${itemsTable(o)}`);

  const deposit = o.paymentMethod === 'deposit';
  const qr = hasQr
    ? `<div style="padding-top:14px;text-align:center;"><img src="cid:${QR_CID}" width="200" height="200" alt="QR kód pro platbu ${kc(o.amountToPayNow)}" style="display:block;border:0;width:200px;height:200px;margin:0 auto;background:#ffffff;"><div style="padding-top:6px;font-family:${SANS};font-size:12px;line-height:16px;color:${C.muted};">QR kód platí ${deposit ? `<strong>pouze zálohu ${kc(o.amountToPayNow)}</strong>` : '<strong>celou objednávku</strong>'} &ndash; naskenujte v aplikaci své banky</div></div>`
    : '';
  const payRows: [string, string][] = [
    ['Číslo účtu', esc(paymentConfig.accountNumber)],
    ['IBAN', esc(paymentConfig.ibanFormatted)],
    ['Variabilní symbol', esc(o.vs)],
    [deposit ? 'Záloha k úhradě nyní' : 'Částka k úhradě', `<span style="color:${C.accent};font-size:17px;">${kc(o.amountToPayNow)}</span>`],
  ];
  if (deposit) {
    payRows.push(['Doplatek při vyzvednutí', kc(o.remainingOnPickup)], ['Celkem za objednávku', kc(o.total)]);
  }
  payRows.push(['Příjemce', esc(paymentConfig.recipientName)]);
  const payment = row(
    box(
      `${smallLabel(deposit ? `Záloha ${kc(o.amountToPayNow)} předem` : 'Úhrada objednávky')}
<div style="padding-top:6px;font-family:${SANS};font-size:14px;line-height:20px;color:${C.text};">${
        deposit
          ? `Záloha ${kc(o.amountToPayNow)} k úhradě předem (doplatek ${kc(o.remainingOnPickup)} při vyzvednutí).`
          : `Celá částka ${kc(o.total)} se hradí předem převodem.`
      }</div>
<div style="height:8px;line-height:8px;font-size:0;">&nbsp;</div>
${kvRows(payRows)}
${qr}
<div style="padding-top:12px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.muted};">Objednávku připravíme po připsání ${deposit ? 'zálohy' : 'platby'}.</div>`,
      C.cream,
      C.border,
    ),
  );

  const review = `<tr><td style="padding:4px 28px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${C.border};font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>
<tr><td align="center" style="padding:20px 28px 8px;font-family:${SANS};font-size:15px;line-height:22px;color:${C.text};">Až si lahůdky vychutnáte, budeme rádi za hodnocení na Googlu</td></tr>
<tr><td align="center" style="padding:6px 28px 24px;">${button(googleReviewUrl, 'Napsat recenzi na Googlu')}</td></tr>`;

  const contact = row(
    `<div style="text-align:center;font-size:14px;line-height:22px;">${smallLabel('Dotazy k objednávce')}<div style="padding-top:6px;">${contactHtml()}</div></div>`,
    '0 28px 28px',
  );

  return layout(
    `Objednávka ${o.vs} přijata`,
    `Vyzvednutí ${capitalize(formatDateCz(o.date))}, ${o.time}. Celkem ${kc(o.total)}.`,
    [header, greeting, pickup, items, payment, review, contact].join('\n'),
  );
}

function customerText(o: OrderResult): string {
  const lines = o.lines.map((l) => `- ${l.name}: ${l.qty} ks, ${kc(l.lineTotal)}`).join('\n');
  return `DĚKUJEME ZA OBJEDNÁVKU
Objednávka č. ${o.vs}

Dobrý den, ${o.name}, vaši objednávku jsme přijali a připravíme ji čerstvě na míru.

VYZVEDNUTÍ
${capitalize(formatDateCz(o.date))}, ${o.time}
${pickupAddress()}

PŘEHLED OBJEDNÁVKY
${lines}
Celkem: ${kc(o.total)}
${PACKAGING_NOTICE}

${
    o.paymentMethod === 'deposit'
      ? `ZÁLOHA ${kc(o.amountToPayNow).toUpperCase()} PŘEDEM
Záloha ${kc(o.amountToPayNow)} k úhradě předem (doplatek ${kc(o.remainingOnPickup)} při vyzvednutí).`
      : `ÚHRADA OBJEDNÁVKY
Celá částka ${kc(o.total)} se hradí předem převodem.`
  }
Číslo účtu: ${paymentConfig.accountNumber}
IBAN: ${paymentConfig.ibanFormatted}
Variabilní symbol: ${o.vs}
${o.paymentMethod === 'deposit' ? `Záloha k úhradě nyní: ${kc(o.amountToPayNow)}
Doplatek při vyzvednutí: ${kc(o.remainingOnPickup)}
Celkem za objednávku: ${kc(o.total)}` : `Částka k úhradě: ${kc(o.amountToPayNow)}`}
Příjemce: ${paymentConfig.recipientName}
QR kód pro platbu (${o.paymentMethod === 'deposit' ? `pouze záloha ${kc(o.amountToPayNow)}` : 'celá objednávka'}) najdete na stránce po odeslání objednávky. Objednávku připravíme po připsání ${o.paymentMethod === 'deposit' ? 'zálohy' : 'platby'}.

DOTAZY K OBJEDNÁVCE
${siteConfig.contact.person}
${siteConfig.contact.phones.join('\n')}
${siteConfig.contact.email}

--
Až si lahůdky vychutnáte, budeme rádi za hodnocení na Googlu:
${googleReviewUrl}
`;
}

// ---------------------------------------------------------------------------------------------------------------
// E-mail pro Martina (nová objednávka) – optimalizováno pro rychlé čtení na mobilu
// ---------------------------------------------------------------------------------------------------------------

function shopHtml(o: OrderResult): string {
  const deposit = o.paymentMethod === 'deposit';
  // Výrazný štítek se způsobem platby: co hlídat na účtu a co vybrat při výdeji.
  const payBadge = deposit
    ? box(
        `<div style="font-family:${SANS};font-size:12px;line-height:16px;letter-spacing:1px;text-transform:uppercase;font-weight:bold;color:#ffffff;">Platba při vyzvednutí</div>
<div style="padding-top:4px;font-family:${SANS};font-size:18px;line-height:25px;font-weight:bold;color:#ffffff;">Čekat zálohu ${kc(o.amountToPayNow)}, doplatek ${kc(o.remainingOnPickup)} na místě</div>
<div style="padding-top:4px;font-family:${SANS};font-size:13px;line-height:19px;color:#f3d9dd;">Celkem ${kc(o.total)} &bull; záloha přijde na účet s VS ${esc(o.vs)}</div>`,
        C.accent,
        C.accent,
      )
    : box(
        `<div style="font-family:${SANS};font-size:12px;line-height:16px;letter-spacing:1px;text-transform:uppercase;font-weight:bold;color:#1e5e32;">Platba předem</div>
<div style="padding-top:4px;font-family:${SANS};font-size:18px;line-height:25px;font-weight:bold;color:#1e5e32;">Celkem ${kc(o.total)} &ndash; hlídat na účtu, na místě nic nevybírat</div>
<div style="padding-top:4px;font-family:${SANS};font-size:13px;line-height:19px;color:#3d6b4a;">Platba přijde na účet s VS ${esc(o.vs)}</div>`,
        '#e6f4ea',
        '#9ccaa8',
      );
  const top = `<tr><td style="padding:24px 24px 6px;">${smallLabel(`Nová objednávka ${o.vs}`)}</td></tr>
<tr><td style="padding:0 24px 16px;">${payBadge}</td></tr>
<tr><td style="padding:0 24px 4px;font-family:${SANS};font-size:13px;line-height:18px;color:${C.muted};">Vyzvednutí</td></tr>
<tr><td style="padding:0 24px 18px;font-family:${SERIF};font-size:30px;line-height:36px;color:${C.accent};font-weight:bold;">${esc(capitalize(formatDateCz(o.date)))}<br><span style="font-size:26px;line-height:32px;color:${C.text};">${esc(o.time)}</span></td></tr>`;

  const customer = row(
    box(
      `${smallLabel('Zákazník')}
<div style="padding-top:6px;font-size:20px;line-height:26px;font-weight:bold;">${esc(o.name)}</div>
<div style="padding-top:8px;font-size:18px;line-height:26px;"><a href="${esc(telHref(o.phone))}" style="color:${C.accent};font-weight:bold;text-decoration:none;">&#9742;&nbsp;${esc(o.phone)}</a></div>
<div style="padding-top:2px;font-size:16px;line-height:24px;word-break:break-all;"><a href="mailto:${esc(o.email)}" style="color:${C.accent};text-decoration:underline;">${esc(o.email)}</a></div>`,
      C.cream,
      C.border,
    ),
    '0 24px 16px',
  );

  const note = o.note
    ? row(
        box(
          `${smallLabel('Poznámka zákazníka')}<div style="padding-top:6px;font-size:17px;line-height:25px;font-weight:bold;">${esc(o.note).replace(/\r?\n/g, '<br>')}</div>`,
          C.noteBg,
          C.noteBorder,
        ),
        '0 24px 16px',
      )
    : '';

  const items = o.lines
    .map(
      (l) => `<tr>
<td valign="top" width="64" style="padding:10px 12px 10px 0;border-bottom:1px solid #efe7d6;font-family:${SERIF};font-size:24px;line-height:28px;color:${C.accent};font-weight:bold;white-space:nowrap;">${l.qty}${NBSP}×</td>
<td valign="top" style="padding:10px 8px 10px 0;border-bottom:1px solid #efe7d6;font-family:${SANS};font-size:17px;line-height:26px;color:${C.text};">${esc(l.name)}</td>
<td valign="top" align="right" style="padding:10px 0;border-bottom:1px solid #efe7d6;font-family:${SANS};font-size:14px;line-height:26px;color:${C.muted};white-space:nowrap;">${kc(l.lineTotal)}</td>
</tr>`,
    )
    .join('\n');
  const list = row(
    `${smallLabel('Položky')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:4px;">
${items}
<tr>
<td colspan="2" style="padding:14px 8px 0 0;font-family:${SANS};font-size:17px;line-height:24px;font-weight:bold;">Celkem<br><span style="font-size:12px;line-height:16px;font-weight:normal;color:${C.muted};">${deposit ? `záloha ${kc(o.amountToPayNow)} předem, doplatek ${kc(o.remainingOnPickup)} na místě` : 'platba předem'} &bull; VS ${esc(o.vs)}</span></td>
<td align="right" style="padding:14px 0 0;font-family:${SANS};font-size:18px;line-height:24px;font-weight:bold;color:${C.accent};white-space:nowrap;">${kc(o.total)}</td>
</tr>
</table>`,
    '0 24px 24px',
  );

  return layout(
    `Nová objednávka ${o.vs}`,
    `${capitalize(formatDateCz(o.date))}, ${o.time} – ${o.name}, ${o.phone}`,
    [top, customer, note, list].join('\n'),
  );
}

function shopText(o: OrderResult): string {
  const lines = o.lines.map((l) => `${l.qty}× ${l.name} (${kc(l.lineTotal)})`).join('\n');
  const payLine =
    o.paymentMethod === 'deposit'
      ? `PLATBA PŘI VYZVEDNUTÍ – čekat zálohu ${kc(o.amountToPayNow)}, doplatek ${kc(o.remainingOnPickup)} na místě (celkem ${kc(o.total)})`
      : `PLATBA PŘEDEM – celkem ${kc(o.total)}, na místě nic nevybírat`;
  return `NOVÁ OBJEDNÁVKA ${o.vs}

${payLine}

VYZVEDNUTÍ: ${capitalize(formatDateCz(o.date))}, ${o.time}

ZÁKAZNÍK
${o.name}
${o.phone}
${o.email}

POZNÁMKA: ${o.note ? o.note : '–'}

POLOŽKY
${lines}

Celkem: ${kc(o.total)} (VS ${o.vs})
`;
}

// ---------------------------------------------------------------------------------------------------------------
// Odesílání
// ---------------------------------------------------------------------------------------------------------------

interface Attachment {
  filename: string;
  /** Base64. */
  content: string;
  /** Pro vložení do HTML přes `cid:`. */
  content_id?: string;
  content_type?: string;
}

async function send(
  apiKey: string,
  payload: {
    from: string;
    to: string[];
    subject: string;
    html: string;
    text?: string;
    reply_to?: string;
    attachments?: Attachment[];
  },
) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

/** QR platba jako PNG vložený do e-mailu (cid). Při chybě se QR v e-mailu vynechá – údaje k platbě zůstanou. */
async function qrAttachment(spayd: string): Promise<Attachment | null> {
  try {
    const QRCode = (await import('qrcode')).default;
    const png = await QRCode.toBuffer(spayd, { type: 'png', width: 400, margin: 2, errorCorrectionLevel: 'M' });
    return {
      filename: 'qr-platba.png',
      content: Buffer.from(png).toString('base64'),
      content_id: QR_CID,
      content_type: 'image/png',
    };
  } catch (err) {
    console.error('[MAIL] QR kód se nepodařilo vytvořit:', err);
    return null;
  }
}

export async function sendOrderEmails(o: OrderResult): Promise<void> {
  const apiKey = env('RESEND_API_KEY');
  if (!apiKey) return;
  const from = env('ORDER_EMAIL_FROM')?.trim() || DEFAULT_ORDER_EMAIL_FROM;

  const shopEmail = ORDER_NOTIFICATION_EMAIL;
  const qr = await qrAttachment(o.spayd);

  // Oba e-maily se odesílají nezávisle: chyba jednoho nesmí zabránit doručení druhého.
  const shopMail = send(apiKey, {
    from,
    to: [shopEmail],
    reply_to: o.email,
    subject: `Nová objednávka ${o.vs} – ${o.name}`,
    html: shopHtml(o),
    text: shopText(o),
  });

  const customerMail = send(apiKey, {
    from,
    to: [o.email],
    reply_to: shopEmail,
    subject: `Objednávka ${o.vs} přijata – ${siteConfig.name}`,
    html: customerHtml(o, qr !== null),
    text: customerText(o),
    ...(qr ? { attachments: [qr] } : {}),
  });

  const results = await Promise.allSettled([shopMail, customerMail]);
  const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed.length) throw new AggregateError(failed.map((f) => f.reason), 'Odeslání e-mailu selhalo');
}