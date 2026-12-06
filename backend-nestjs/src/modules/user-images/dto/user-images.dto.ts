import { z } from 'zod';

export const uploadImageSchema = z.strictObject({ key: z.literal('user-image') });
export type UploadImageDto = z.infer<typeof uploadImageSchema>;

export const imageParamsSchema = z.object({ id: z.uuid() });
export type ImageParamsDto = z.infer<typeof imageParamsSchema>;

export const uploadResponseSchema = z.object({
  id: z.uuidv7(),
  key: z.string(),
  status: z.literal('pending'),
  url: z.url(),
  method: z.literal('PUT'),
  expiresIn: z.number(),
  headers: z.object({ 'If-None-Match': z.literal('*').optional() }),
});
// Resposta da confirmação: a foto só é devolvida depois de marcada como pronta.
export const imageResponseSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  contentType: z.string(),
  size: z.number().int().positive(),
  status: z.literal('ready'),
});
export const downloadResponseSchema = z.object({
  url: z.url(),
  expiresIn: z.number(),
});
