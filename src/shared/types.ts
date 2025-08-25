/**
 * Representa el resultado de una operación que puede fallar.
 * Permite manejo explícito de errores sin excepciones.
 */
export type Result<T, E extends Error = Error> = 
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E }

/**
 * Crea un resultado exitoso.
 * @param value - El valor del resultado exitoso
 * @returns Resultado marcado como exitoso
 */
export function Ok<T>(value: T): Result<T, never> {
  return { ok: true, value }
}

/**
 * Crea un resultado de error.
 * @param error - El error del resultado fallido
 * @returns Resultado marcado como fallido
 */
export function Err<E extends Error>(error: E): Result<never, E> {
  return { ok: false, error }
}

/**
 * Verifica si un resultado es exitoso.
 * @param result - El resultado a verificar
 * @returns true si el resultado es exitoso
 */
export function isOk<T, E extends Error>(result: Result<T, E>): result is { ok: true; value: T } {
  return result.ok === true
}

/**
 * Verifica si un resultado es un error.
 * @param result - El resultado a verificar
 * @returns true si el resultado es un error
 */
export function isErr<T, E extends Error>(result: Result<T, E>): result is { ok: false; error: E } {
  return result.ok === false
}

/**
 * Hace que todas las propiedades de un tipo sean de solo lectura recursivamente.
 * Útil para crear estructuras inmutables profundas.
 */
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P]
}

/**
 * Crea un tipo branded para distinguir valores del mismo tipo base.
 * Útil para crear tipos nominales en TypeScript.
 */
export type Brand<T, B extends string> = T & { readonly __brand: B }

/**
 * Representa un array que garantiza tener al menos un elemento.
 * Útil para operaciones que requieren arrays no vacíos.
 */
export type NonEmptyArray<T> = readonly [T, ...T[]]

/**
 * Tipo que puede ser null además del tipo base.
 * Alternativa explícita a la unión manual con null.
 */
export type Nullable<T> = T | null

/**
 * Tipo que puede ser undefined además del tipo base.
 * Alternativa explícita a la unión manual con undefined.
 */
export type Undefinable<T> = T | undefined