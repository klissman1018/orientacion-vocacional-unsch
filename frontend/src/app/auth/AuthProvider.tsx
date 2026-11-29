import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { cerrarSesion as cerrarSesionEnApi } from '../../features/auth/api';
import { escuchar, refrescarSesion } from '../../shared/http/apiClient';
import type { SesionDto, UsuarioSesionDto } from '../../shared/http/tipos';
import * as token from '../../shared/http/token';
import { AuthContext, type ContextoAuth, type EstadoSesion } from './contexto';
import { RUTAS } from './redirecciones';

/**
 * Sesión del frontend (research R-17). Al arrancar intenta recuperar la sesión con la cookie
 * del refresh; si la renovación falla en cualquier momento, vuelve a `/ingresar?motivo=sesion`.
 * Debe estar dentro del router (usa `useNavigate`) y de `QueryClientProvider`.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSesionDto | null>(null);
  const [estado, setEstado] = useState<EstadoSesion>('cargando');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Recupera la sesión al abrir la app (o al recargar la página).
  useEffect(() => {
    let vigente = true;
    refrescarSesion()
      .then((sesion) => {
        if (!vigente) return;
        setUsuario(sesion.usuario);
        setEstado('autenticado');
      })
      .catch(() => {
        if (!vigente) return;
        token.limpiar();
        setEstado('anonimo');
      });
    return () => {
      vigente = false;
    };
  }, []);

  // Cada renovación trae los datos actualizados del usuario (rol, pendientes, avance).
  useEffect(() => escuchar('sesion-renovada', (sesion) => setUsuario(sesion.usuario)), []);

  useEffect(
    () =>
      escuchar('sesion-terminada', () => {
        setUsuario(null);
        setEstado('anonimo');
        queryClient.clear();
        void navigate(`${RUTAS.ingresar}?motivo=sesion`, { replace: true });
      }),
    [navigate, queryClient],
  );

  const iniciarSesion = useCallback((sesion: SesionDto) => {
    token.guardar(sesion.accessToken);
    setUsuario(sesion.usuario);
    setEstado('autenticado');
  }, []);

  const cerrarSesion = useCallback(async () => {
    try {
      await cerrarSesionEnApi();
    } catch {
      // Aunque la API no responda, la sesión local se cierra igual.
    }
    token.limpiar();
    queryClient.clear();
    setUsuario(null);
    // Mientras se navega, las rutas protegidas no deben redirigir a `/ingresar?volver=…`.
    setEstado('saliendo');
    void navigate(RUTAS.ingresar, { replace: true });
  }, [navigate, queryClient]);

  // La salida termina cuando ya se muestra `/ingresar` (la ruta es lazy: puede tardar).
  const { pathname } = useLocation();
  useEffect(() => {
    if (estado === 'saliendo' && pathname === RUTAS.ingresar) setEstado('anonimo');
  }, [estado, pathname]);

  const valor = useMemo<ContextoAuth>(
    () => ({ usuario, estado, iniciarSesion, cerrarSesion }),
    [usuario, estado, iniciarSesion, cerrarSesion],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
