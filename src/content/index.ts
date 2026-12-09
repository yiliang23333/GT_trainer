import { isScaleId, type ScaleId } from '../theory/scales';
import { isRoot, type Root } from '../theory/neck';
import stylesJson from './styles.json';

export const STYLES = ['blues', 'rock', 'jazz', 'funk', 'metal'] as const;
export type Style = typeof STYLES[number];

export interface StyleGuide {
  id: string;
  style: Style;
  nameKey: string;
  noteKey: string;
  practiceTonic: Root;
  scaleIds: ScaleId[];
}

export class ContentError extends Error {}

export function expectString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new ContentError(`${field} must be a non-empty string`);
  return value;
}

export function expectArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value) || value.length === 0) throw new ContentError(`${field} must be a non-empty array`);
  return value;
}

export function expectRecord(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ContentError(`${field} must be an object`);
  return value as Record<string, unknown>;
}

export function expectSchema(value: unknown, kind: string): Record<string, unknown> {
  const record = expectRecord(value, kind);
  if (record.schemaVersion !== 1) throw new ContentError(`${kind}: unsupported schemaVersion`);
  if (record.kind !== kind) throw new ContentError(`${kind}: wrong kind`);
  const provenance = expectRecord(record.provenance, `${kind}.provenance`);
  if (provenance.type !== 'original') throw new ContentError(`${kind}: only original content is bundled`);
  return record;
}

export function parseStyleGuides(value: unknown): StyleGuide[] {
  const root = expectSchema(value, 'styleScaleGuide');
  const seen = new Set<string>();
  return expectArray(root.styles, 'styles').map((raw, index) => {
    const item = expectRecord(raw, `styles[${index}]`);
    const id = expectString(item.id, 'id');
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    const style = expectString(item.style, 'style');
    if (!(STYLES as readonly string[]).includes(style)) throw new ContentError(`Unknown style ${style}`);
    const tonic = expectString(item.practiceTonic, 'practiceTonic');
    if (!isRoot(tonic)) throw new ContentError(`Unknown tonic ${tonic}`);
    const scaleIds = expectArray(item.scaleIds, 'scaleIds').map(scale => {
      const scaleId = expectString(scale, 'scaleId');
      if (!isScaleId(scaleId)) throw new ContentError(`Unknown scale ${scaleId}`);
      return scaleId;
    });
    return {
      id, style: style as Style, practiceTonic: tonic, scaleIds,
      nameKey: expectString(item.nameKey, 'nameKey'), noteKey: expectString(item.noteKey, 'noteKey')
    };
  });
}

export const styleGuides: StyleGuide[] = parseStyleGuides(stylesJson);
