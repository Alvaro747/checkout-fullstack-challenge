import { Logger } from '@nestjs/common';

/**
 * Silencia los logs de la app durante los tests unitarios para que la salida muestre solo
 * los resultados. Los tests que verifican logs espían Logger.prototype directamente.
 */
Logger.overrideLogger(false);
