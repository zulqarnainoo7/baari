import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, type Member } from './auth.service.js';

export const COOKIE = 'baari_session';

interface SignedInRequest extends Request {
  member: Member;
}

export function readCookie(request: Request): string | null {
  const found = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  return found ? found.slice(COOKIE.length + 1) : null;
}

/** Lets a request through only when the person is signed in. */
@Injectable()
export class SignedIn implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SignedInRequest>();
    const token = readCookie(request);
    const member = token ? await this.auth.findMember(token) : null;
    if (!member) throw new UnauthorizedException('Sign in to continue.');
    request.member = member;
    return true;
  }
}

export const CurrentMember = createParamDecorator(
  (_: unknown, context: ExecutionContext): Member =>
    context.switchToHttp().getRequest<SignedInRequest>().member,
);

/** The shop always comes from the session, never from the request, so nobody can name another one. */
export const CurrentShop = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  const { member } = context.switchToHttp().getRequest<SignedInRequest>();
  if (!member.shopId) throw new ForbiddenException('Create your shop first.');
  return member.shopId;
});
