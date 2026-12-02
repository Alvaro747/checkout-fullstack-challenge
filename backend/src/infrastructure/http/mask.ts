/**
 * Enmascarado de datos personales en las respuestas (OWASP: exponer solo lo necesario).
 * La API no tiene autenticación, así que quien conozca un id no debe ver el email ni el celular completos.
 */

/** "ana.gomez@correo.co" → "a********@correo.co" */
export const maskEmail = (email: string): string => {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  const user = email.slice(0, at);
  return `${user[0]}${'*'.repeat(Math.max(user.length - 1, 1))}${email.slice(at)}`;
};

/** "3001234567" → "******4567" */
export const maskPhone = (phone: string): string =>
  phone.length <= 4
    ? '*'.repeat(phone.length)
    : `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`;
