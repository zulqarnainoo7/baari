import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT_ENV = fileURLToPath(new URL('../../../../.env', import.meta.url));

const schema = z
  .object({
    NODE_ENV: z.string().default('development'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    PORT: z.coerce.number().int().positive().default(4100),
    /** The address people type in the browser. Used in emails, alerts and security checks. */
    PUBLIC_URL: z.url().default('http://localhost:5173'),
    APP_SECRET: z.string().min(32, 'must have at least 32 characters. Run: npm run setup'),
    SMTP_URL: z.string().default(''),
    MAIL_FROM: z.string().default(''),
    VAPID_PUBLIC_KEY: z.string().default(''),
    VAPID_PRIVATE_KEY: z.string().default(''),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  })
  .superRefine((env, context) => {
    const problem = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    if (env.SMTP_URL && !env.MAIL_FROM) problem('MAIL_FROM', 'is needed together with SMTP_URL');
    if (env.NODE_ENV !== 'production') return;
    // On a laptop the sign-in code is printed in the terminal. On a server nobody would see it.
    if (!env.SMTP_URL) problem('SMTP_URL', 'is needed to send sign-in codes');
    if (!env.PUBLIC_URL.startsWith('https://')) problem('PUBLIC_URL', 'must start with https://');
  });

export type Env = z.infer<typeof schema>;
export const ENV = Symbol('ENV');

export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (result.success) return { ...result.data, PUBLIC_URL: new URL(result.data.PUBLIC_URL).origin };
  const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Check your .env file:\n${problems.join('\n')}`);
}

export function loadEnv(): Env {
  // Real environment variables win over the file, which is what hosting services expect.
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);
  return readEnv();
}
