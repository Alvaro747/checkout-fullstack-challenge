import type { FactoryProvider, InjectionToken } from '@nestjs/common';

/** Un token de inyección por cada parámetro del constructor, en el mismo orden. */
type TokensFor<Args extends unknown[]> = { [K in keyof Args]: InjectionToken };

/**
 * Provider de Nest para un caso de uso que no conoce Nest (sin decoradores): lo construye con sus
 * dependencias inyectadas. El tipo obliga a pasar exactamente un token por parámetro.
 */
export function useCaseProvider<T, Args extends unknown[]>(
  useCase: new (...args: Args) => T,
  inject: TokensFor<Args>,
): FactoryProvider<T> {
  return {
    provide: useCase,
    useFactory: (...deps: unknown[]) => new useCase(...(deps as Args)),
    inject: [...inject],
  };
}
