import "i18next";

import type { defaultNamespace, resources } from "./index";

// Makes translation keys type-checked: t("auth.login.title") autocompletes and typos fail to compile.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNamespace;
    resources: (typeof resources)["es"];
  }
}
