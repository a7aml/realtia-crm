import { trimOrNull } from './transforms.js';

/** Up to 12 digits and 2 decimals, above zero; kept as a string (money). */
export const POSITIVE_AMOUNT = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;
/** Up to 12 digits and 2 decimals, zero allowed (filters). */
export const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
/** ISO 4217 code. */
export const CURRENCY = /^[A-Z]{3}$/;

/** Numbers sent as JSON numbers or strings both arrive as a decimal string. */
export const decimalString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'number' ? String(value) : trimOrNull({ value });

export const upperCode = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
