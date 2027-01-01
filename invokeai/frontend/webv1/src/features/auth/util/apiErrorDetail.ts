import { z } from 'zod';

const zApiError = z.object({
  data: z.object({
    // A message from the route, or the list FastAPI sends for a request that fails validation (422).
    detail: z.union([z.string(), z.array(z.object({ msg: z.string() })).min(1)]),
  }),
});

/** The server's explanation of a failed request as displayable text, or `fallback` when it sent none. */
export const getApiErrorDetail = (error: unknown, fallback: string): string => {
  const result = zApiError.safeParse(error);
  if (!result.success) {
    return fallback;
  }
  const { detail } = result.data.data;
  return typeof detail === 'string' ? detail : detail.map(({ msg }) => msg).join('\n');
};
