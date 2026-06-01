/**
 * POST /api/dedup/check — proxy to the ML service's pairwise dedup check.
 *
 * Accepts either the flat shape ({ title_a, title_b, brand_a, ... }) or the
 * nested shape ({ product_a, product_b }), normalises to the ML contract, and
 * forwards to POST /api/ml/dedup/check. Returns match decision + scores.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config/index.js';
import { parseOrThrow } from '../models/schemas.js';

const productSide = z.object({
  title: z.string().min(1),
  brand: z.string().optional(),
  category: z.record(z.string()).optional(),
  raw_attributes: z.record(z.unknown()).optional(),
});

const flatBody = z.object({
  title_a: z.string().min(1),
  title_b: z.string().min(1),
  brand_a: z.string().optional(),
  brand_b: z.string().optional(),
  category_a: z.string().optional(),
  category_b: z.string().optional(),
  attributes_a: z.record(z.unknown()).optional(),
  attributes_b: z.record(z.unknown()).optional(),
});

const nestedBody = z.object({ product_a: productSide, product_b: productSide });

const dedupCheckBody = z.union([nestedBody, flatBody]);

export default async function dedupRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/api/dedup/check', async (request, reply) => {
    const parsed = parseOrThrow(dedupCheckBody, request.body);

    const payload =
      'product_a' in parsed
        ? parsed
        : {
            product_a: {
              title: parsed.title_a,
              brand: parsed.brand_a,
              category: parsed.category_a ? { l1: parsed.category_a } : undefined,
              raw_attributes: parsed.attributes_a ?? {},
            },
            product_b: {
              title: parsed.title_b,
              brand: parsed.brand_b,
              category: parsed.category_b ? { l1: parsed.category_b } : undefined,
              raw_attributes: parsed.attributes_b ?? {},
            },
          };

    const res = await fetch(`${config.mlService.url}/api/ml/dedup/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      reply.code(502);
      return {
        error: {
          code: 'ML_SERVICE_ERROR',
          message: `Dedup service responded ${res.status}: ${detail.slice(0, 200)}`,
          request_id: request.id,
        },
      };
    }

    return res.json();
  });
}
