import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AvisoStaging } from './AvisoStaging';

// Vitest corre desde `frontend/`; en jsdom, `import.meta.url` no es una URL `file:`.
const cssAviso = readFileSync(resolve('src/shared/ui/aviso-staging.module.css'), 'utf8');

const TEXTO = 'Entorno de pruebas: los datos no son reales';

describe('AvisoStaging (F02, FR-018)', () => {
  it('en staging se muestra con role="status" y el texto del entorno de pruebas', () => {
    render(<AvisoStaging entorno="staging" />);
    const aviso = screen.getByRole('status');
    expect(aviso).toHaveTextContent(TEXTO);
  });

  it.each(['produccion', 'local'] as const)('no se muestra en %s', (entorno) => {
    const { container } = render(<AvisoStaging entorno={entorno} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(TEXTO)).not.toBeInTheDocument();
  });

  it('no tapa la navegación: no es fixed ni sticky sobre el contenido', () => {
    render(<AvisoStaging entorno="staging" />);
    const posicion = getComputedStyle(screen.getByRole('status')).position;
    expect(['fixed', 'sticky']).not.toContain(posicion);
    expect(cssAviso).not.toMatch(/position\s*:\s*(fixed|sticky)/);
  });
});
