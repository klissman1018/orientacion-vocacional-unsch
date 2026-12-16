import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HojaInferior } from './HojaInferior';

describe('HojaInferior', () => {
  it('con nombreRegion, el cuerpo es una región con nombre que se puede enfocar', () => {
    render(
      <HojaInferior abierta onCerrar={() => {}} titulo="Términos" nombreRegion="Texto completo">
        <p>Texto largo</p>
      </HojaInferior>,
    );
    const region = screen.getByRole('region', { name: 'Texto completo' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveTextContent('Texto largo');
  });

  it('sin nombreRegion, el cuerpo no es una región ni recibe el foco', () => {
    render(
      <HojaInferior abierta onCerrar={() => {}} titulo="Confirmar">
        <p>Texto corto</p>
      </HojaInferior>,
    );
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByText('Texto corto').parentElement).not.toHaveAttribute('tabindex');
  });
});
