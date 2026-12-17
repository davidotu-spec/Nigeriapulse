import { createHash, randomBytes } from 'node:crypto';
import { AGE_RANGES, GENDERS, NIGERIA_STATES, EMPLOYMENT_STATUSES } from '../constants';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };
export const id = (v: unknown): string => {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(v)) fail(400, 'Invalid identifier.');
  return v as string;
};
export function object(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !keys.includes(k))) fail(400, 'Invalid request fields.');
  return value as Record<string, unknown>;
}
export function text(value: unknown, max: number, required = true): string {
  if (typeof value !== 'string') fail(400, 'Invalid text.');
  const s = (value as string).trim();
  if ((required && !s) || s.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) fail(400, 'Invalid text length or characters.');
  return s;
}
export const digest = (v: string) => createHash('sha256').update(v, 'utf8').digest('hex');
export const newApiKey = () => 'np_' + randomBytes(32).toString('base64url');
export function dateMs(v: any): number {
  if (v == null) return NaN;
  const d = v.toDate ? v.toDate() : v instanceof Date ? v : new Date(v);
  return d.getTime();
}
export function effectiveStatus(s: any, now = Date.now()): 'planned'|'active'|'archived' {
  if (s.status === 'archived' || !['active','planned'].includes(s.status) || !Number.isFinite(dateMs(s.activeFrom)) || !Number.isFinite(dateMs(s.activeTo)) || dateMs(s.activeTo) <= now) return 'archived';
  return dateMs(s.activeFrom) > now ? 'planned' : 'active';
}
export function countsValid(s: any): boolean {
  if (!s || s.integrityVersion !== 2 || !Array.isArray(s.options) || s.options.length < 2 || s.options.length > 10 ||
      !s.options.every((v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 200) ||
      !s.results || typeof s.results !== 'object' || Array.isArray(s.results) ||
      Object.keys(s.results).length !== s.options.length || !Number.isSafeInteger(s.totalVotes) || s.totalVotes < 0) return false;
  return s.options.every((_: string, i: number) => Number.isSafeInteger(s.results[i]) && s.results[i] >= 0) &&
    s.options.reduce((n: number, _: string, i: number) => n + s.results[i], 0) === s.totalVotes;
}
export const demographicsAllowed: Record<string, readonly string[]> = {
  ageRange: AGE_RANGES, gender: GENDERS, state: NIGERIA_STATES, employmentStatus: EMPLOYMENT_STATUSES,
};
export function parseDemographics(value: unknown): Record<string,string> {
  if (value == null) return {};
  const data = object(value, Object.keys(demographicsAllowed));
  const out: Record<string,string> = {};
  for (const [k,v] of Object.entries(data)) {
    if (v === '' || v == null) continue;
    const normalized = k === 'state' && v === 'Abuja (FCT)' ? 'FCT' : v;
    if (typeof normalized !== 'string' || !demographicsAllowed[k].includes(normalized)) fail(400,'Invalid demographic category.');
    out[k] = normalized as string;
  }
  return out;
}
export function parseVote(v: unknown) {
  const data = object(v, ['optionIndex','comment','demographics']);
  if (!Number.isInteger(data.optionIndex) || (data.optionIndex as number) < 0 || (data.optionIndex as number) > 9) fail(400,'Invalid voting option.');
  return { optionIndex: data.optionIndex as number, comment: data.comment == null ? '' : text(data.comment,500,false), demographics: parseDemographics(data.demographics) };
}
export function parseSurvey(v: unknown, now = Date.now()) {
  const data = object(v,['question','options','translations','activeFrom','activeTo','weekLabel']);
  const question = text(data.question,500), weekLabel = text(data.weekLabel,80);
  if (!Array.isArray(data.options) || data.options.length < 2 || data.options.length > 10) fail(400,'Enter 2–10 options.');
  const options = (data.options as unknown[]).map(x => text(x,200));
  if (new Set(options).size !== options.length) fail(400,'Options must be unique.');
  if (typeof data.activeFrom !== 'string' || typeof data.activeTo !== 'string') fail(400,'Invalid date range.');
  const from = new Date(data.activeFrom as string), to = new Date(data.activeTo as string);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to <= from || to.getTime() <= now) fail(400,'Invalid or expired date range.');
  const translations: Record<string,string> = {};
  if (data.translations != null) {
    for (const [k,v] of Object.entries(object(data.translations,['pidgin','hausa','yoruba','igbo']))) translations[k] = text(v,500,false);
  }
  return { question, options, translations, activeFrom:from, activeTo:to, weekLabel, status:from.getTime() > now ? 'planned':'active', results:Object.fromEntries(options.map((_,i)=>[i,0])), totalVotes:0, demographics:{}, integrityVersion:2 };
}
// Publish only server-owned, internally consistent surveys. No raw vote documents, no small cells.
export function publicSurvey(surveyId: string, s: any, now = Date.now()) {
  if (!countsValid(s) || typeof s.question!=='string' || !s.question.trim() || !['active','planned','archived'].includes(s.status) || dateMs(s.activeTo)<=dateMs(s.activeFrom) || effectiveStatus(s,now) === 'planned' || dateMs(s.activeFrom) > now || !Number.isFinite(dateMs(s.activeFrom)) || !Number.isFinite(dateMs(s.activeTo))) return null;
  const demographics: Record<string,Record<string,number>> = {};
  // Demographics are withheld until the poll closes to reduce differencing attacks.
  if (effectiveStatus(s,now) === 'archived') {
    for (const [group, categories] of Object.entries(demographicsAllowed)) {
      const raw = s.demographics?.[group] || {};
      const valid = categories.filter(k => Number.isSafeInteger(raw[k]) && raw[k] >= 0 && raw[k] <= s.totalVotes);
      // Suppress the entire dimension if a nonzero small cell would be disclosed or inferred.
      if (valid.some(k => raw[k] > 0 && raw[k] < 10)) continue;
      const selected = valid.filter(k => raw[k] >= 10);
      if (selected.length >= 2 && selected.reduce((n,k)=>n+raw[k],0) <= s.totalVotes) demographics[group] = Object.fromEntries(selected.map(k=>[k,raw[k]]));
    }
  }
  return {
    id:surveyId, question:typeof s.question==='string'?s.question.slice(0,500):'', options:s.options as string[],
    translations:Object.fromEntries(['pidgin','hausa','yoruba','igbo'].filter(k=>typeof s.translations?.[k]==='string').map(k=>[k,s.translations[k].slice(0,500)])),
    weekLabel:typeof s.weekLabel==='string'?s.weekLabel.slice(0,80):'',
    status:effectiveStatus(s,now), activeFrom:new Date(dateMs(s.activeFrom)).toISOString(), activeTo:new Date(dateMs(s.activeTo)).toISOString(),
    totalVotes:s.totalVotes as number, results:Object.fromEntries(s.options.map((_: string,i:number)=>[i,s.results[i]])), demographics,
    integrityVersion:2, methodology:'Self-selected platform responses; not a representative national sample. One vote per authenticated account/guest identity.',
  };
}
export function csvCell(value: unknown) {
  let s = String(value ?? '');
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g,'""') + '"';
}
export function aggregateCsv(s: NonNullable<ReturnType<typeof publicSurvey>>) {
  return ['question,option,count,total_responses', ...s.options.map((option,i)=>[s.question,option,s.results[i],s.totalVotes].map(csvCell).join(','))].join('\r\n')+'\r\n';
}
