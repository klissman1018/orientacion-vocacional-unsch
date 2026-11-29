// Sin dependencias de Nest: lo usan el servicio y el script `legal:publicar`.

/** Clave de Redis de los documentos vigentes de una universidad (10 min, research R-13). */
export const claveVigentes = (universidadId: string): string => `legal:${universidadId}:vigentes`;

export const TTL_VIGENTES_SEG = 600;

/** Título del documento: el primer encabezado `# ` del Markdown. */
export function tituloDeMarkdown(contenido: string, porDefecto: string): string {
  const linea = contenido.split(/\r?\n/).find((l) => l.startsWith('# '));
  return linea ? linea.slice(2).trim() : porDefecto;
}
