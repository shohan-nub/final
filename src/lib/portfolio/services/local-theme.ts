import "server-only";

import { localThemeStore } from "../repositories/local-theme";
import { SettingsRepository } from "../repositories/settings";
import { SettingsService } from "./settings";

export { localThemeReadEnabled, localThemeRequestAllowed } from "../repositories/local-theme";

export function createLocalThemeService() {
  return new SettingsService(new SettingsRepository(localThemeStore));
}
