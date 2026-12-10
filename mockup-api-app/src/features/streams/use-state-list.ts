import { useTranslation } from "react-i18next";

/** A list of states that reads short: "a, b, c y 4 más". */
export function useStateList() {
  const { t } = useTranslation();
  return (states: readonly string[], shown = 3) =>
    states.length <= shown
      ? states.join(", ")
      : t("streams.states.andMore", {
          list: states.slice(0, shown).join(", "),
          count: states.length - shown,
        });
}
