// Prepares everything after "npm install". Safe to run again at any time.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import webpush from 'web-push';

const root = join(import.meta.dirname, '..');
const envFile = join(root, '.env');

function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

/** Fills in empty secrets only, so running setup twice never replaces a key that is in use. */
function setUpEnvFile() {
  console.log('1/2 Settings file');
  if (!existsSync(envFile)) {
    copyFileSync(join(root, '.env.example'), envFile);
    console.log('    Created .env');
  }
  let text = readFileSync(envFile, 'utf8');
  const isEmpty = (name) => !new RegExp(`^${name}=\\S`, 'm').test(text);
  const fill = (name, value) => {
    const line = `${name}=${value}`;
    const pattern = new RegExp(`^${name}=.*$`, 'm');
    text = pattern.test(text) ? text.replace(pattern, line) : `${text.trimEnd()}\n${line}\n`;
  };
  if (isEmpty('APP_SECRET')) fill('APP_SECRET', randomBytes(32).toString('hex'));
  if (isEmpty('VAPID_PUBLIC_KEY') || isEmpty('VAPID_PRIVATE_KEY')) {
    const keys = webpush.generateVAPIDKeys();
    fill('VAPID_PUBLIC_KEY', keys.publicKey);
    fill('VAPID_PRIVATE_KEY', keys.privateKey);
  }
  writeFileSync(envFile, text);
  process.loadEnvFile(envFile);
}

async function setUpDatabase() {
  console.log('2/2 Database');
  if (process.env.DATABASE_URL.includes('YOUR_PASSWORD')) {
    stop(
      'Open .env, replace YOUR_PASSWORD with your PostgreSQL password, then run npm run setup again.',
    );
  }
  const url = new URL(process.env.DATABASE_URL);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.href });
  try {
    await client.connect();
    // The tests empty their database every time, so they get a separate one.
    for (const database of [name, `${name}_test`]) {
      const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
        database,
      ]);
      if (!rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(database)}`);
      console.log(`    Database "${database}" is ready`);
    }
  } catch (error) {
    if (error.code === '28P01') {
      stop(
        'PostgreSQL refused the password. Correct DATABASE_URL in .env, then run npm run setup again.',
      );
    }
    if (error.code === 'ECONNREFUSED') {
      stop('PostgreSQL is not running. Start it, then run npm run setup again.');
    }
    stop(`PostgreSQL said: ${error.message}`);
  } finally {
    await client.end().catch(() => {});
  }
}

setUpEnvFile();
await setUpDatabase();
console.log('\nReady. Start the app with: npm run dev\nThen open http://localhost:5173');
