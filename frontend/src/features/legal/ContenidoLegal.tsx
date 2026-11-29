import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import estilos from './legal.module.css';

/**
 * Texto de un documento legal en Markdown. El título (`# …`) se omite porque la pantalla ya lo
 * muestra; los enlaces externos se abren en otra pestaña.
 */
export function ContenidoLegal({ markdown }: { markdown: string }) {
  return (
    <div className={estilos.contenido}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: () => null,
          a: ({ href, children }) => (
            <a
              href={href}
              target={href?.startsWith('http') ? '_blank' : undefined}
              rel="noreferrer"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className={estilos.tabla}>
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
