// @ts-nocheck
import postgres from 'npm:postgres@3.4.7';
import './core.js';
import { makeHandler } from './handler.js';

const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_ANON_KEY');
const sql = postgres(Deno.env.get('SUPABASE_DB_URL'), { prepare: false, max: 3 });
async function getUser(token) {
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  return r.ok ? (await r.json()).id : null;
}
Deno.serve(makeHandler({ sql, getUser, origins: ['https://keralatourism-survey.github.io'], Core: globalThis.Core }));
