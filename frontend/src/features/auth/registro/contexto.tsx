import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type BorradorRegistro, borrarBorrador, guardarBorrador, leerBorrador } from './borrador';

interface ContextoRegistro {
  borrador: BorradorRegistro;
  /** Solo en memoria: se pierde al recargar y hay que volver a escribirla. */
  password: string;
  actualizar: (cambios: Partial<BorradorRegistro>) => void;
  setPassword: (password: string) => void;
  /** Borra todo (al terminar el registro o si la persona es menor de 14). */
  descartar: () => void;
}

const Contexto = createContext<ContextoRegistro | null>(null);

export function useRegistro(): ContextoRegistro {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useRegistro() debe usarse dentro de <RegistroProvider>.');
  return valor;
}

interface RegistroProviderProps {
  children: ReactNode;
  /** Datos iniciales (para pruebas); por defecto, el borrador guardado. */
  inicial?: BorradorRegistro;
  passwordInicial?: string;
}

/** Estado compartido de los 3 pasos del registro. */
export function RegistroProvider({
  children,
  inicial,
  passwordInicial = '',
}: RegistroProviderProps) {
  const [borrador, setBorrador] = useState<BorradorRegistro>(() => inicial ?? leerBorrador());
  const [password, setPassword] = useState(passwordInicial);
  const descartado = useRef(false);

  useEffect(() => {
    if (!descartado.current) guardarBorrador(borrador);
  }, [borrador]);

  const actualizar = useCallback((cambios: Partial<BorradorRegistro>) => {
    descartado.current = false;
    setBorrador((actual) => ({ ...actual, ...cambios }));
  }, []);

  const descartar = useCallback(() => {
    descartado.current = true;
    borrarBorrador();
    setBorrador({});
    setPassword('');
  }, []);

  const valor = useMemo(
    () => ({ borrador, password, actualizar, setPassword, descartar }),
    [borrador, password, actualizar, descartar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
