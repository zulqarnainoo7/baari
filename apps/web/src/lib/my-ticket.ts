/** Remembers the visitor's ticket, so scanning the QR code again does not give a second number. */
const key = (shopCode: string) => `baari-ticket-${shopCode.toUpperCase()}`;

export function rememberTicket(shopCode: string, secret: string): void {
  try {
    localStorage.setItem(key(shopCode), secret);
  } catch {
    // Private windows can refuse storage. The ticket address still works.
  }
}

export function recallTicket(shopCode: string): string | null {
  try {
    return localStorage.getItem(key(shopCode));
  } catch {
    return null;
  }
}

export function forgetTicket(shopCode: string): void {
  try {
    localStorage.removeItem(key(shopCode));
  } catch {
    // Nothing was stored.
  }
}
