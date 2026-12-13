import { describe, expect, it } from 'vitest';
import type { UsuarioSesionDto } from '../../shared/http/tipos';
import { debeReintentar } from '../providers/AppProviders';
import { ErrorApi } from '../../shared/http/problema';
import { inicioPorRol, redireccionPara, rutaIngresar, volverSeguro } from './redirecciones';

const USUARIO: UsuarioSesionDto = {
  id: 'u1',
  email: 'ana@correo.com',
  rol: 'postulante',
  universidad: { id: 'un1', slug: 'unsch', nombre: 'UNSCH' },
  nombres: 'Ana',
  debeCambiarPassword: false,
  requiereTutor: false,
  documentosPendientes: [],
  perfil: { porcentaje: 25, faltantes: [] },
  eliminacion: null,
};

describe('redireccionPara', () => {
  it('sin sesión → /ingresar con volver', () => {
    expect(redireccionPara({ usuario: null, ruta: '/perfil' })).toBe('/ingresar?volver=%2Fperfil');
  });

  it('sigue el orden del contrato: eliminación > contraseña > documentos > rol', () => {
    const todo: UsuarioSesionDto = {
      ...USUARIO,
      eliminacion: { fechaAnonimizacion: '2026-12-05T00:00:00Z' },
      debeCambiarPassword: true,
      documentosPendientes: [{ tipo: 'terminos', version: 2, versionAceptada: 1 }],
    };
    const roles = ['administrador'] as const;
    expect(redireccionPara({ usuario: todo, ruta: '/admin/usuarios', roles })).toBe(
      '/cancelar-eliminacion',
    );
    expect(redireccionPara({ usuario: { ...todo, eliminacion: null }, ruta: '/x', roles })).toBe(
      '/cambiar-contrasena',
    );
    expect(
      redireccionPara({
        usuario: { ...todo, eliminacion: null, debeCambiarPassword: false },
        ruta: '/x',
        roles,
      }),
    ).toBe('/aceptar-documentos');
    expect(redireccionPara({ usuario: USUARIO, ruta: '/admin/usuarios', roles })).toBe(
      '/sin-permiso',
    );
  });

  it('no redirige si ya está en la pantalla destino', () => {
    const conPendiente = { ...USUARIO, debeCambiarPassword: true };
    expect(redireccionPara({ usuario: conPendiente, ruta: '/cambiar-contrasena?x=1' })).toBeNull();
  });

  it('deja pasar a un rol permitido', () => {
    expect(
      redireccionPara({ usuario: USUARIO, ruta: '/inicio', roles: ['postulante', 'estudiante'] }),
    ).toBeNull();
  });
});

describe('utilidades de rutas', () => {
  it('inicio por rol', () => {
    expect(inicioPorRol('estudiante')).toBe('/inicio');
    expect(inicioPorRol('orientador')).toBe('/orientador');
    expect(inicioPorRol('administrador')).toBe('/admin/usuarios');
  });

  it('no agrega volver para la raíz ni para /ingresar', () => {
    expect(rutaIngresar('/')).toBe('/ingresar');
    expect(rutaIngresar('/ingresar?volver=x')).toBe('/ingresar');
  });

  it.each(['https://malo.com', '//malo.com', '/\\malo.com', '', null])(
    'rechaza volver=%j',
    (valor) => {
      expect(volverSeguro(valor, '/inicio')).toBe('/inicio');
    },
  );

  it('acepta un volver interno', () => {
    expect(volverSeguro('/perfil?seccion=colegio', '/inicio')).toBe('/perfil?seccion=colegio');
  });
});

describe('reintentos de TanStack Query', () => {
  it('reintenta errores de red y 5xx hasta 2 veces; nunca los 4xx', () => {
    expect(debeReintentar(0, new ErrorApi({ code: 'red', status: 0 }))).toBe(true);
    expect(debeReintentar(1, new ErrorApi({ code: 'error_interno', status: 500 }))).toBe(true);
    expect(debeReintentar(2, new ErrorApi({ code: 'error_interno', status: 500 }))).toBe(false);
    expect(debeReintentar(0, new ErrorApi({ code: 'validacion', status: 422 }))).toBe(false);
    expect(debeReintentar(0, new Error('x'))).toBe(false);
  });
});
