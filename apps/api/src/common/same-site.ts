import type { NextFunction, Request, Response } from 'express';

/** Browsers send the sign-in cookie by themselves, so changes from other websites are refused. */
export function sameSiteOnly(publicUrl: string) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const { origin } = request.headers;
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    if (isRead || !origin || origin === publicUrl) return next();
    response.status(403).json({ message: `Open the app at ${publicUrl} and try again.` });
  };
}
