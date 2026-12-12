// Prefixos de imagens de empresas serão habilitados conforme os domínios.
// Fotos pessoais são validadas exclusivamente pelo módulo user-images.
export const IMAGE_KEYS = [] as const;
export type ImageKey = (typeof IMAGE_KEYS)[number];

/** Chave do objeto de uma imagem de empresa no S3. */
export function companyImageKey(image: { organizationId: string; keyPrefix: string; id: string }) {
  return `images/${image.organizationId}/${image.keyPrefix}/${image.id}`;
}

/** Chave do objeto de uma foto pessoal no S3; fotos importadas mantêm a chave original. */
export function userImageKey(image: { userId: string; id: string; importedKey: string | null }) {
  return image.importedKey ?? `user-image/${image.userId}/${image.id}`;
}
