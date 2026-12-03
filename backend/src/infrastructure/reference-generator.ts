import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { ReferenceGenerator } from '../domain/reference-generator';

/** Sin 0/O ni 1/I para que el cliente pueda leerla y dictarla sin confusiones. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const LENGTH = 8;

/**
 * Número de transacción visible (TX-8F2K91QZ). 32 símbolos × 8 posiciones = 40 bits aleatorios
 * criptográficos: colisiones despreciables y no se puede adivinar la de otro cliente.
 * 256 es múltiplo de 32, así que byte % 32 no introduce sesgo.
 */
@Injectable()
export class CryptoReferenceGenerator implements ReferenceGenerator {
  next(): string {
    const bytes = randomBytes(LENGTH);
    const code = Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]);
    return `TX-${code.join('')}`;
  }
}
