import { HomeAssistant } from '../types';
import { en, TextKey, Texts } from './en';
import { fr } from './fr';
import { cs } from './cs';

/** To add a language: copy en.ts, translate the values and list it here. */
const LANGUAGES: { [language: string]: Texts } = { en, fr, cs };

const DEFAULT_LANGUAGE = 'en';

/** Language of the Home Assistant user ('fr-CA' gives 'fr'), English when not translated. */
export const cardLanguage = (hass: HomeAssistant | undefined): string => {
    const selected: string = (hass && ((hass.locale && hass.locale.language) || hass.language)) || DEFAULT_LANGUAGE;
    const language = selected.toLowerCase().split(/[-_]/)[0];
    return LANGUAGES[language] ? language : DEFAULT_LANGUAGE;
};

/**
 * Text in the language of the user, in English when the translation misses it.
 * {name} placeholders are replaced by the given values.
 */
export const localize = (
    hass: HomeAssistant | undefined,
    key: TextKey,
    values: { [name: string]: string } = {}
): string => Object.keys(values).reduce(
    (text, name) => text.replace(`{${name}}`, () => values[name]),
    LANGUAGES[cardLanguage(hass)][key] ?? en[key]
);

export type { TextKey } from './en';
