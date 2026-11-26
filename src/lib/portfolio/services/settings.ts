import "server-only";

import type { SettingsRecord, SettingsRepository } from "../repositories/settings";
import type { WebsiteColors } from "../management-types";
import type { SiteSettings } from "../types";
import { ServiceError } from "./errors";
import { manage, ManagementError, requireRecord } from "./management-errors";
import { optionalText } from "./management-validation";
import { colorColumns, colorKeys, hasReadableText, parseThemePreference, validHex } from "../theme";

import { parseProcessCardColors } from "../process-colors";

function toSettings(settings: SettingsRecord): SiteSettings {
  return {
    primaryColor: settings.primary_color,
    secondaryColor: settings.secondary_color,
    backgroundColor: settings.background_color,
    textColor: settings.text_color,
    accentColor: settings.accent_color,
    mutedTextColor: settings.muted_text_color,
    surfaceColor: settings.surface_color,
    publicEmail: settings.public_email,
  };
}

export class SettingsService {
  constructor(private readonly settings: SettingsRepository) {}

  async get(): Promise<SiteSettings> {
    const settings = await this.settings.getSingleton();
    if (!settings) throw new ServiceError("NOT_FOUND", "Site settings not found.");
    return toSettings(settings);
  }

  async getPublicAppearance() {
    const appearance = await this.settings.getAppearance();
    return appearance ? {
      ...toSettings(appearance), design: appearance.theme_design, processColors: parseProcessCardColors(appearance.process_colors),
    } : this.get();
  }

  publishAppearance(input: unknown) {
    return manage(async () => {
      const theme = parseThemePreference(input);
      if (!theme || (input as { design?: unknown }).design !== theme.design)
        throw new ManagementError("INVALID_INPUT", "Provide all seven colors and an appearance preset.");
      const values = Object.fromEntries(colorKeys.map(key => [colorColumns[key], theme.colors[key]]));
      const row = requireRecord(await this.settings.updateSingleton({ ...values, theme_design: theme.design }), "Site settings");
      return { ...toSettings(row), design: theme.design };
    });
  }

  publishProcessColors(input: unknown) {
    return manage(async () => {
      if (!input || typeof input !== "object" || Array.isArray(input))
        throw new ManagementError("INVALID_INPUT", "Provide the process card colors.");
      const colors = parseProcessCardColors(input);
      for (const [id, item] of Object.entries(input)) {
        const palette = colors[id as keyof typeof colors];
        if (!item || typeof item !== "object" || Array.isArray(item) || !palette ||
            Object.keys(item).length !== Object.keys(palette).length)
          throw new ManagementError("INVALID_INPUT", "Use valid HEX colors for the four process cards.");
        if (palette.text && (!palette.background || !hasReadableText(palette.text, palette.background)))
          throw new ManagementError("INVALID_INPUT", "Choose a readable text and background combination.");
      }
      requireRecord(await this.settings.updateSingleton({ process_colors: colors }), "Site settings");
      return colors;
    });
  }

  getCurrentSettings(): Promise<SiteSettings> {
    return manage(() => this.get());
  }

  updateColors(colors: Partial<WebsiteColors>): Promise<SiteSettings> {
    return manage(async () => {
      const values: Partial<SettingsRecord> = {};
      for (const name of colorKeys) {
        const value = colors[name];
        if (value === undefined) continue;
        if (!validHex(value)) {
          throw new ManagementError("INVALID_INPUT", `${name} must be a six-digit hexadecimal color.`);
        }
        values[colorColumns[name]] = value.toLowerCase();
      }
      if (!Object.keys(values).length) throw new ManagementError("INVALID_INPUT", "Provide at least one website color.");
      return toSettings(requireRecord(await this.settings.updateSingleton(values), "Site settings"));
    });
  }

  publishColors(input: unknown): Promise<SiteSettings> {
    return manage(async () => {
      if (typeof input !== "object" || input === null || Array.isArray(input)
          || Object.keys(input).length !== colorKeys.length
          || !colorKeys.every(key => Object.hasOwn(input, key) && (input as Record<string, unknown>)[key] !== undefined)) {
        throw new ManagementError("INVALID_INPUT", "Provide all seven website colors.");
      }
      return this.updateColors(input as WebsiteColors);
    });
  }

  updatePublicEmail(value: string | null): Promise<SiteSettings> {
    return manage(async () => {
      const email = optionalText(value, "Public email", 254);
      if (email && !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(email)) {
        throw new ManagementError("INVALID_INPUT", "Public email is invalid.");
      }
      if (email && email.indexOf("@") > 64) throw new ManagementError("INVALID_INPUT", "Public email is invalid.");
      return toSettings(requireRecord(await this.settings.updateSingleton({ public_email: email }), "Site settings"));
    });
  }
}
