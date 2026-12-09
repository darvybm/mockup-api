import type { SourcePatch } from "./GeneratorPicker";
import { FIXED, GENERATOR_BY_KEY, ONE_OF } from "./generators";
import { newField, type FieldType, type ResourceField } from "./resource-fields";

export const INPUT_CLASS =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-sm transition-colors outline-none hover:border-line-strong focus:border-brand aria-invalid:border-danger";

/** Types whose values can be told apart, so "unique" means something. */
export const UNIQUE_TYPES: readonly FieldType[] = ["STRING", "INTEGER", "NUMBER", "UUID", "DATE"];

/** A field's own rules exist when it has arguments, a list, a fixed value or is unique. */
/** Whether a field takes a value from elsewhere, such as its stream's source: nothing to set. */
export const isLinkedField = (field: ResourceField) =>
  field.generator !== null && GENERATOR_BY_KEY.get(field.generator)?.category === "source";

export const hasRules = (field: ResourceField) =>
  (field.args.length > 0 && !isLinkedField(field)) ||
  field.unique ||
  field.generator === FIXED ||
  field.generator === ONE_OF;

/** Whether the panel has anything to show for a field. */
export const showsRules = (field: ResourceField) =>
  field.type === "ARRAY" ||
  field.generator === FIXED ||
  field.generator === ONE_OF ||
  (field.generator !== null &&
    !isLinkedField(field) &&
    (GENERATOR_BY_KEY.get(field.generator)?.params.length ?? 0) > 0) ||
  (UNIQUE_TYPES.includes(field.type) && field.generator !== FIXED);

/** The value of a field changed by a picker: how it makes values, keeping name and flags. */
export const applySource = (field: ResourceField, patch: SourcePatch): ResourceField => ({
  ...field,
  ...patch,
  unique: field.unique && UNIQUE_TYPES.includes(patch.type) && patch.generator !== FIXED,
});

/** How a field of a type makes values when nothing is chosen: a plain value, or empty structure. */
export const emptySource = (type: FieldType): SourcePatch => ({
  type,
  generator: null,
  args: [],
  references: null,
  value: undefined,
  fields: type === "OBJECT" ? [] : undefined,
  items: type === "ARRAY" ? newField() : undefined,
});
