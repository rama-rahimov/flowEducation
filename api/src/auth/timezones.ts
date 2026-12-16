import { registerDecorator, type ValidationOptions } from 'class-validator';

/** Any IANA time zone the runtime knows (Asia/Baku, Europe/Moscow, America/Chicago, UTC...). */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > 120) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function IsTimeZone(options?: ValidationOptions) {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'isTimeZone',
      target: target.constructor,
      propertyName,
      options: { message: 'Choose a valid time zone.', ...options },
      validator: { validate: (value: unknown) => isValidTimeZone(value) },
    });
  };
}
