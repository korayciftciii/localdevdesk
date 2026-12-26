import { translate } from '../shared/i18n'
import { getSettings } from './settings'

export const tx = (key: string, ...args: unknown[]): string => translate(getSettings().language, key, args)
export const locale = (): string => (getSettings().language === 'en' ? 'en-GB' : 'tr-TR')
