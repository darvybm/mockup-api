import type { TFunction } from "i18next";

import { operatorNeedsValue, type ResponseFormValues, type RuleFormValues } from "./endpoint-form";

/** One rule in plain words: "el header X-Role es igual a «admin»". */
export function ruleSentence(rule: RuleFormValues, t: TFunction): string {
  const subject = `${t(`editor.summary.source.${rule.source}`)} ${rule.key || "…"}`;
  const verb = t(`editor.summary.operator.${rule.operator}`);
  return operatorNeedsValue(rule.operator)
    ? `${subject} ${verb} «${rule.value || "…"}»`
    : `${subject} ${verb}`;
}

/**
 * When a response answers, in plain words: "Si el header X-Role es igual a «admin» y existe el
 * query debug". The default response answers when no other one does.
 */
export function responseSummary(
  response: ResponseFormValues,
  t: TFunction,
  { withIf = true }: { withIf?: boolean } = {},
): string {
  if (response.defaultResponse) {
    return t("editor.summary.default");
  }
  if (response.rules.length === 0) {
    return t("editor.summary.noRules");
  }
  const joiner = ` ${t(response.matchMode === "ALL" ? "editor.summary.and" : "editor.summary.or")} `;
  const condition = response.rules.map((rule) => ruleSentence(rule, t)).join(joiner);
  return withIf ? `${t("editor.summary.if")} ${condition}` : condition;
}
