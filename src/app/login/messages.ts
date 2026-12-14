/** Sign-in errors (PRD AUTH-4), shared by the form and the action. */
import { t } from "@/lib/i18n";

export const loginMessages = {
  empty: t("Enter your password."),
  wrong: t("That's not the password set on the server. Try again."),
};
