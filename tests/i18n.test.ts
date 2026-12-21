import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { messages, t, type MessageKey } from '../src/lib/i18n'

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort()
}

describe('message dictionaries', () => {
  it('defines the same keys in English and Korean', () => {
    const en = Object.keys(messages.en).sort()
    const ko = Object.keys(messages.ko).sort()
    expect(ko).toEqual(en)
  })

  it('has no empty translation', () => {
    for (const lang of ['en', 'ko'] as const) {
      for (const [key, text] of Object.entries(messages[lang])) {
        expect(text.trim(), `${lang}:${key}`).not.toBe('')
      }
    }
  })

  it('keeps the same placeholders in both languages', () => {
    for (const key of Object.keys(messages.en) as MessageKey[]) {
      expect(placeholders(messages.ko[key]), key).toEqual(placeholders(messages.en[key]))
    }
  })

  it('fills placeholders and leaves unknown ones visible', () => {
    expect(t('en', 'scan.summary', { count: 3, total: '$12.00' })).toBe('3 items · $12.00')
    expect(t('ko', 'scan.summary', { count: 3, total: '12,000원' })).toBe('3개 품목 · 12,000원')
    expect(t('en', 'scan.summary', { count: 3 })).toBe('3 items · {total}')
    expect(t('ko', 'cart.editAria', { name: '우유' })).toBe('우유 수정')
  })

  it('asks for every message key a component names in a literal', () => {
    const srcDir = fileURLToPath(new URL('../src', import.meta.url))
    const files = readdirSync(srcDir, { recursive: true })
      .map(String)
      .filter((name) => /\.(ts|tsx)$/.test(name) && !name.endsWith('i18n.ts'))
    const keys = new Set<string>()
    for (const file of files) {
      const source = readFileSync(join(srcDir, file), 'utf8')
      for (const match of source.matchAll(/\bt\(\s*(?:lang|'en'|'ko')\s*,\s*'([^']+)'/g)) {
        keys.add(match[1] ?? '')
      }
    }
    expect(keys.size).toBeGreaterThan(20)
    for (const key of keys) {
      expect(messages.en, key).toHaveProperty(key)
      expect(messages.ko, key).toHaveProperty(key)
    }
  })
})
