/**
 * Enrichment persistence: calls the ML service to normalise product titles into
 * structured attributes (brand, category, color/material/gender, confidence) and
 * writes the result back onto the product row. This is what turns a freshly
 * crawled, raw product (enrichment_status='pending', empty attributes) into a
 * normalised catalog entry.
 */
import { sql } from 'drizzle-orm';
import { db } from '../db/connection.js';
import { config } from '../config/index.js';

export interface EnrichInput {
  product_id?: string;
  title: string;
  brand?: string;
  raw_attributes?: Record<string, unknown>;
  category?: Record<string, string>;
}

interface MlEnrichmentResult {
  product_id?: string | null;
  brand?: string | null;
  standardised_title?: string;
  category?: { l1?: string; l2?: string; l3?: string };
  attributes?: {
    color?: string[];
    material?: string | null;
    gender?: string | null;
    size?: string | null;
    size_type?: string | null;
  };
  confidence?: Record<string, number>;
  enrichment_method?: string;
}

const CRITICAL_FIELDS = ['brand', 'category', 'color'] as const;
const CONFIDENCE_THRESHOLD = 0.7;

/** complete when every critical field is confident; otherwise partial. */
function deriveStatus(confidence: Record<string, number> = {}): 'complete' | 'partial' {
  const confident = CRITICAL_FIELDS.every((f) => (confidence[f] ?? 0) >= CONFIDENCE_THRESHOLD);
  return confident ? 'complete' : 'partial';
}

/** Call the ML enrichment endpoint for a batch of products. */
export async function enrichViaMl(products: EnrichInput[]): Promise<MlEnrichmentResult[]> {
  const res = await fetch(`${config.mlService.url}/api/ml/enrich`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      products: products.map((p) => ({
        product_id: p.product_id,
        title: p.title,
        brand: p.brand,
        raw_attributes: p.raw_attributes ?? {},
        category: p.category,
      })),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`ML service responded ${res.status}: ${detail.slice(0, 200)}`);
  }
  const data = (await res.json()) as { results?: MlEnrichmentResult[] };
  return data.results ?? [];
}

/**
 * Persist already-computed ML enrichment results to the DB (only for results
 * that carry a product_id). Returns the number of rows updated.
 */
export async function persistEnrichment(results: MlEnrichmentResult[]): Promise<number> {
  let updated = 0;
  for (const r of results) {
    if (!r.product_id) continue;
    const category = {
      l1: r.category?.l1 ?? '',
      l2: r.category?.l2 ?? '',
      l3: r.category?.l3 ?? '',
    };
    const attributes = r.attributes ?? {};
    const confidence = r.confidence ?? {};
    const status = deriveStatus(confidence);

    await db.execute(sql`
      UPDATE products SET
        brand = COALESCE(NULLIF(${r.brand ?? null}, ''), brand),
        category = ${JSON.stringify(category)}::jsonb,
        attributes = ${JSON.stringify(attributes)}::jsonb,
        confidence_scores = ${JSON.stringify(confidence)}::jsonb,
        enrichment_status = ${status},
        updated_at = NOW()
      WHERE product_id = ${r.product_id}
    `);
    updated += 1;
  }
  return updated;
}
