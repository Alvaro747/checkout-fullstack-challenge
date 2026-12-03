/**
 * Variables de entorno de los tests e2e. Se cargan ANTES de importar AppModule
 * (ConfigModule las valida al importarse), así el e2e nunca depende de un .env local.
 * Los valores son ficticios: la BD y la pasarela se reemplazan por dobles en memoria.
 */
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  PAYMENT_API_URL: 'https://sandbox.example.com/v1',
  PAYMENT_PUBLIC_KEY: 'pub_test',
  PAYMENT_PRIVATE_KEY: 'prv_test',
  PAYMENT_INTEGRITY_KEY: 'test_integrity',
  BASE_FEE_IN_CENTS: '300000',
  DELIVERY_FEE_IN_CENTS: '1000000',
  // Sin intervalo: los tests ejecutan la ronda de cierre a mano, de forma determinista.
  PAYMENT_RECONCILE_INTERVAL_MS: '0',
});
