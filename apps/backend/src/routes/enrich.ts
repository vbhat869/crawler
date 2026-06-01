/**
 * POST /api/enrich — normalise product titles into structured attributes.
 *
 * Accepts either a single product ({ title, brand?, raw_attributes?, category? })
 * or a batch ({ products: [...] }). Forwards to the ML service and, for any
 * product that carries a `product_id`, PERSISTS the enriched result back onto the
 * product row (brand, category, attributes, confidence, status). The crawler
 * relies on this to turn raw crawled products into normalised catalog entries.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { enrichViaMl, persistEnrichment, type EnrichInput } from '../services/enrichService.js';
import { parseOrThrow } from '../models/schemas.js';

const productInput = z.object({
  product_id: z.string().optional(),
  title: z.string().min(1),
  brand: z.string().optional(),
  raw_attributes: z.record(z.unknown()).optional(),
  category: z.record(z.string()).optional(),
});

const enrichBody = z.union([
  z.object({ products: z.array(productInput).min(1).max(50) }),
  productInput,
]);

export default async function enrichRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/api/enrich', async (request, reply) => {
    const parsed = parseOrThrow(enrichBody, request.body);
    const products: EnrichInput[] = 'products' in parsed ? parsed.products : [parsed];

    try {
      const results = await enrichViaMl(products);
      // Persist results for products identified by id (the crawler path).
      const persisted = await persistEnrichment(results);
      return { results, persisted, meta: { request_id: request.requestId } };
    } catch (err) {
      reply.code(502);
      return {
        error: {
          code: 'ML_SERVICE_ERROR',
          message: err instanceof Error ? err.message : 'Enrichment failed',
          request_id: request.requestId,
        },
      };
    }
  });
}
