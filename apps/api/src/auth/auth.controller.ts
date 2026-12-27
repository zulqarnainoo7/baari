import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Ip,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { Limiter } from '../common/limiter.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ENV, type Env } from '../config/env.js';
import { COOKIE, CurrentMember, readCookie, SignedIn } from './auth.guard.js';
import { AuthService, type Member, SESSION_DAYS } from './auth.service.js';

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .pipe(z.email('Enter a valid email.'));
const codeSchema = z.object({ email: emailField });
const verifySchema = z.object({
  email: emailField,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'The code has 6 digits.'),
});

@Controller('auth')
export class AuthController {
  private readonly codeLimit = new Limiter(10, 60);
  private readonly verifyLimit = new Limiter(30, 60);
  private readonly cookie: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) env: Env,
  ) {
    this.cookie = {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.PUBLIC_URL.startsWith('https://'),
      path: '/',
    };
  }

  @Post('code')
  @HttpCode(204)
  async sendCode(
    @Body(new ZodPipe(codeSchema)) body: z.infer<typeof codeSchema>,
    @Ip() ip: string,
  ) {
    this.codeLimit.check(ip);
    await this.auth.sendCode(body.email);
  }

  @Post('verify')
  @HttpCode(200)
  async verify(
    @Body(new ZodPipe(verifySchema)) body: z.infer<typeof verifySchema>,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.verifyLimit.check(ip);
    const token = await this.auth.signIn(body.email, body.code);
    response.cookie(COOKIE, token, { ...this.cookie, maxAge: SESSION_DAYS * 86_400_000 });
    return this.auth.describe((await this.auth.findMember(token))!);
  }

  @Post('sign-out')
  @HttpCode(204)
  async signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readCookie(request);
    if (token) await this.auth.signOut(token);
    response.clearCookie(COOKIE, this.cookie);
  }

  @Get('me')
  @UseGuards(SignedIn)
  me(@CurrentMember() member: Member) {
    return this.auth.describe(member);
  }
}
