import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { CampoContrasena } from './CampoContrasena';

function Controlado({ error }: { error?: string }) {
  const [valor, setValor] = useState('');
  return (
    <CampoContrasena
      etiqueta="Contraseña"
      value={valor}
      onChange={(e) => setValor(e.target.value)}
      error={error}
    />
  );
}

const regla = (texto: string) => screen.getByText(texto).closest('li');

describe('CampoContrasena', () => {
  it('asocia la etiqueta y oculta el texto por defecto', () => {
    render(<Controlado />);
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
  });

  it('el botón muestra y oculta la contraseña con aria-pressed', async () => {
    render(<Controlado />);
    const boton = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(boton).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(boton);
    expect(boton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text');
  });

  it('marca las reglas en vivo y las anuncia con aria-live', async () => {
    render(<Controlado />);
    expect(screen.getByRole('list', { name: 'Reglas de la contraseña' })).toHaveAttribute(
      'aria-live',
      'polite',
    );
    expect(regla('Al menos 8 caracteres')).not.toHaveAttribute('data-cumple');

    await userEvent.type(screen.getByLabelText('Contraseña'), 'clave');
    expect(regla('Al menos una letra')).toHaveAttribute('data-cumple');
    expect(regla('Al menos un número')).not.toHaveAttribute('data-cumple');

    await userEvent.type(screen.getByLabelText('Contraseña'), '1234');
    for (const texto of ['Al menos 8 caracteres', 'Al menos una letra', 'Al menos un número']) {
      expect(regla(texto)).toHaveAttribute('data-cumple');
    }
  });

  it('el error se describe con aria-describedby y role="alert"', () => {
    render(<Controlado error="Tu contraseña aún no cumple todas las reglas." />);
    const campo = screen.getByLabelText('Contraseña');
    const alerta = screen.getByRole('alert');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo.getAttribute('aria-describedby')).toContain(alerta.id);
  });
});
