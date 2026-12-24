// Reads a payer's price list (CSV, or rows pasted from Excel) and matches its
// lines to the hospital's own services. Browser-safe: nothing is saved here,
// the price list editor fills in its draft for staff to review.

export interface ImportRow {
  /** Line number in the file, for messages. */
  line: number;
  code: string | null;
  name: string;
  price: number;
  /** The file's price had kobo, which was rounded to whole Naira. */
  rounded: boolean;
  /** Only when the file has these columns and the cell is filled in. */
  copayPercent?: number;
  paymentMethod?: "fee_for_service" | "capitation";
  requiresAuthorization?: boolean;
}

export interface ParsedPriceList {
  rows: ImportRow[];
  skipped: { line: number; reason: string }[];
}

export interface ImportCatalogItem {
  key: string;
  name: string;
  code: string | null;
}

export interface ImportMatch {
  row: ImportRow;
  /** The hospital's service, when the code or name matches exactly. */
  key: string | null;
  matchedBy: "code" | "name" | null;
  /** A similar service for staff to confirm; never applied by itself. */
  suggestion: string | null;
}

/** Splits delimited text (comma, semicolon or tab; quoted cells) into rows. */
export function parseDelimited(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const sample = clean.split("\n").slice(0, 20).join("\n");
  const count = (d: string) => sample.split(d).length;
  const delimiter = ["\t", ";", ","].reduce((best, d) => (count(d) > count(best) ? d : best), ",");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === delimiter || c === "\n") {
      row.push(cell.trim());
      cell = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows;
}

const COLUMNS = {
  code: /^(nhia |nhis |hmo |payer |service |tariff |drug |item |procedure )?code( no\.?)?$/,
  name: /^(service|services|name|description|item|drug|drugs|medicine|medicines|investigation|investigations|procedure|procedures|generic name|service name|service description|item description|drug name|name of (drug|service|medicine|procedure))$/,
  form: /^(dosage form|form|presentation)$/,
  strength: /^strengths?$/,
  price: /^(price|tariff|amount|rate|cost|fee|unit price|approved price|nhia price|nhis price|nhia tariff|hmo tariff)$/,
  copay: /^co-?pay(ment)?$/,
  paidBy: /^(paid by|payment method|payment type)$/,
  auth: /^(needs auth|needs authori[sz]ation|requires authori[sz]ation|authori[sz]ation)$/,
} as const;
type Column = keyof typeof COLUMNS;

/** "Price (₦)" → "price", "Co-pay %" → "co-pay". */
const headerText = (h: string) =>
  h.toLowerCase().replace(/\(.*?\)|[₦%=:*]/g, " ").replace(/\b(ngn|naira)\b/g, " ").replace(/[\s_]+/g, " ").trim();

/** "₦1,500.00" → 1500; null when it isn't an amount. */
function parseAmount(cell: string): number | null {
  const s = cell.replace(/₦|NGN|,|\s/gi, "").replace(/^N(?=\d)/i, "");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

const parseYes = (cell: string) => /^(yes|y|true|1|required)$/i.test(cell);

export function parsePriceList(text: string): ParsedPriceList | { error: string } {
  if (text.startsWith("PK\u0003\u0004")) return { error: "This is an Excel file. Save it as CSV first, or copy the rows and paste them here." };
  const cells = parseDelimited(text);

  // Lists often start with a title, so look for the header row.
  let header = -1;
  let col: Partial<Record<Column, number>> = {};
  for (let i = 0; i < Math.min(cells.length, 30) && header < 0; i++) {
    const found: Partial<Record<Column, number>> = {};
    cells[i].forEach((c, index) => {
      const h = headerText(c);
      for (const key of Object.keys(COLUMNS) as Column[]) {
        if (found[key] === undefined && COLUMNS[key].test(h)) {
          found[key] = index;
          break;
        }
      }
    });
    if (found.name !== undefined && found.price !== undefined) {
      header = i;
      col = found;
    }
  }
  if (header < 0) return { error: "Couldn't find the headings. The list needs a service name column and a price column, e.g. Code, Service, Price." };

  const rows: ImportRow[] = [];
  const skipped: ParsedPriceList["skipped"] = [];
  cells.slice(header + 1).forEach((r, i) => {
    const line = header + 2 + i;
    const at = (key: Column) => (col[key] !== undefined ? r[col[key]] ?? "" : "");
    const base = at("name");
    if (r.every((c) => c === "")) return;
    if (!base) return void skipped.push({ line, reason: "No service name" });
    // Section headings have a name but no price.
    if (at("price") === "") return void skipped.push({ line, reason: `No price for “${base}”` });
    const amount = parseAmount(at("price"));
    if (amount === null) return void skipped.push({ line, reason: `Can't read the price “${at("price")}”` });
    const price = Math.round(amount);
    if (price === 0) return void skipped.push({ line, reason: `Price for “${base}” is under ₦1` });

    const row: ImportRow = {
      line,
      code: at("code") || null,
      name: [base, at("strength"), at("form")].filter(Boolean).join(" "),
      price,
      rounded: price !== amount,
    };
    if (at("copay")) {
      const copay = Number(at("copay").replace("%", ""));
      if (!Number.isInteger(copay) || copay < 0 || copay > 100) return void skipped.push({ line, reason: `Can't read the co-pay “${at("copay")}”` });
      row.copayPercent = copay;
    }
    if (at("paidBy")) row.paymentMethod = /capitat/i.test(at("paidBy")) ? "capitation" : "fee_for_service";
    if (at("auth")) row.requiresAuthorization = parseYes(at("auth"));
    rows.push(row);
  });
  if (rows.length === 0) return { error: "No priced services found under the headings." };
  return { rows, skipped };
}

/** Comparable form of a name: case, punctuation and "500 mg" spacing ignored. */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/ — (bed per day|per dose)$/, "")
    .replace(/(\d)\s+(mg|mcg|g|kg|ml|l|iu|units?|%)(?![a-z])/g, "$1$2")
    .replace(/[^a-z0-9.%]+/g, " ")
    .trim();
}

const normaliseCode = (code: string) => code.toUpperCase().replace(/\s+/g, "");

function similarity(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/**
 * Matches rows to services: by code already on the price list, then by name.
 * Each service is matched once; names shared by several services aren't
 * matched. Near misses (e.g. a different strength) are only suggested.
 */
export function matchPriceList(rows: ImportRow[], catalog: ImportCatalogItem[]): ImportMatch[] {
  const index = (key: (c: ImportCatalogItem) => string | null) => {
    const map = new Map<string, string[]>();
    for (const c of catalog) {
      const k = key(c);
      if (k) map.set(k, [...(map.get(k) ?? []), c.key]);
    }
    return map;
  };
  const byCode = index((c) => (c.code ? normaliseCode(c.code) : null));
  const byName = index((c) => normaliseName(c.name));
  const used = new Set<string>();
  const only = (keys: string[] | undefined) => (keys?.length === 1 && !used.has(keys[0]) ? keys[0] : null);

  const matches: ImportMatch[] = rows.map((row) => ({ row, key: null, matchedBy: null, suggestion: null }));
  for (const how of ["code", "name"] as const) {
    for (const m of matches) {
      if (m.key || (how === "code" && !m.row.code)) continue;
      const key = only(how === "code" ? byCode.get(normaliseCode(m.row.code!)) : byName.get(normaliseName(m.row.name)));
      if (!key) continue;
      m.key = key;
      m.matchedBy = how;
      used.add(key);
    }
  }

  const tokens = (s: string) => new Set(normaliseName(s).split(" ").filter(Boolean));
  const open = catalog.filter((c) => !used.has(c.key)).map((c) => ({ key: c.key, tokens: tokens(c.name) }));
  for (const m of matches) {
    if (m.key) continue;
    const rowTokens = tokens(m.row.name);
    let best = 0.5;
    for (const c of open) {
      const score = similarity(rowTokens, c.tokens);
      if (score >= best && (score > best || !m.suggestion)) {
        best = score;
        m.suggestion = c.key;
      }
    }
  }
  return matches;
}
