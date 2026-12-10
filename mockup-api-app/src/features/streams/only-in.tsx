import { useTranslation } from "react-i18next";

import { DropdownMenuItem } from "@/components/ui/DropdownMenu";
import type { RowExtras } from "@/features/resources/FieldsEditor";
import type { ResourceField } from "@/features/resources/resource-fields";

import type { StreamSchema } from "./api";
import { OnlyInNote } from "./Notices";

/**
 * "Only in" for the common fields: an option in each row's menu, and under a row that has it, the
 * states in which the field has a value. Out of them it is sent as null.
 */
export function useOnlyIn(
  schema: StreamSchema,
  onChange: (schema: StreamSchema) => void,
): RowExtras | undefined {
  const { t } = useTranslation();
  const states = schema.emitter.enabled ? schema.emitter.states.map((state) => state.name) : [];
  if (states.length === 0) return undefined;
  const setStates = (field: ResourceField, list: string[] | null) => {
    const { [field.name]: _gone, ...rest } = schema.fieldStates;
    onChange({ ...schema, fieldStates: list ? { ...rest, [field.name]: list } : rest });
  };
  return {
    menu: (field) =>
      field.name && !(field.name in schema.fieldStates) ? (
        <DropdownMenuItem onSelect={() => setStates(field, [states[0] ?? ""])}>
          {t("streams.regular.onlyInAdd")}
        </DropdownMenuItem>
      ) : null,
    note: (field) => {
      const list = schema.fieldStates[field.name];
      if (!list) return null;
      return (
        <OnlyInNote
          field={field.name}
          states={states}
          value={list}
          onChange={(next) => setStates(field, next)}
        />
      );
    },
  };
}
