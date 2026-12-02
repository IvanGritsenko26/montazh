'use client'

// Голосовой ввод (Web Speech API, ru-RU) — УТП спеки: «Голосовой ввод и
// работа в перчатках». Деградирует корректно: если API недоступен,
// кнопка микрофона скрывается.

import { useCallback, useEffect, useRef, useState } from 'react'

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: unknown) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

export function useSpeechRecognition() {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const recRef = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    const id = requestAnimationFrame(() => setSupported(Boolean(Ctor)))
    return () => cancelAnimationFrame(id)
  }, [])

  const start = useCallback((onFinal?: (text: string) => void) => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Ctor) return
    if (recRef.current) {
      try { recRef.current.stop() } catch { /* noop */ }
    }
    const rec = new Ctor()
    rec.lang = 'ru-RU'
    rec.continuous = false
    rec.interimResults = true
    rec.onresult = (e) => {
      let interim = ''
      let final = ''
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]
        const t = r[0]?.transcript ?? ''
        // Результаты финализируются при isFinal — по индексу достоверности
        // (в упрощённом виде: последний сегмент = финальный)
        if (i === e.results.length - 1 && (r as unknown as { isFinal?: boolean }).isFinal) final += t
        else interim += t
      }
      setTranscript(final || interim)
      if (final && onFinal) onFinal(final.trim())
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recRef.current = rec
    setTranscript('')
    setListening(true)
    try { rec.start() } catch { setListening(false) }
  }, [])

  const stop = useCallback(() => {
    try { recRef.current?.stop() } catch { /* noop */ }
    setListening(false)
  }, [])

  return { supported, listening, transcript, start, stop }
}

// ---------- Парсер голосовых замеров ----------
// «кабель ВВГнг 3 на 2,5 сорок метров» → { name, quantity, unit }

const WORD_NUMBERS: Record<string, number> = {
  'один': 1, 'одна': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5,
  'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10,
  'двадцать': 20, 'тридцать': 30, 'сорок': 40, 'пятьдесят': 50, 'шестьдесят': 60,
  'семьдесят': 70, 'восемьдесят': 80, 'девяносто': 90, 'сто': 100, 'двести': 200, 'триста': 300,
}

const UNIT_MAP: [RegExp, string][] = [
  [/квадратн\w*\s*метр\w*|м\.?\s*кв\.?|кв\.?\s*м\.?/i, 'м²'],
  [/куб\w*\s*метр\w*|м\.?\s*куб\.?/i, 'м³'],
  [/метр\w*|м\.?(?=\s|$)/i, 'м'],
  [/штук\w*|шт\.?/i, 'шт'],
  [/килограмм\w*|кг\.?/i, 'кг'],
  [/комплект\w*|компл\w*/i, 'компл'],
  [/точк\w*/i, 'точка'],
  [/литр\w*|л\.?(?=\s|$)/i, 'л'],
]

export interface ParsedMeasurement {
  name: string
  quantity: number | null
  unit: string | null
}

export function parseVoiceMeasurement(text: string): ParsedMeasurement {
  let rest = ` ${text.trim()} `
  let quantity: number | null = null
  let unit: string | null = null

  // Число цифрами: «45», «3,5»
  const digitMatch = rest.match(/(\d+(?:[.,]\d+)?)/)
  if (digitMatch) {
    quantity = parseFloat(digitMatch[1].replace(',', '.'))
    rest = rest.replace(digitMatch[0], ' ')
  }

  // Единица измерения
  for (const [re, u] of UNIT_MAP) {
    const m = rest.match(re)
    if (m) {
      unit = u
      rest = rest.replace(m[0], ' ')
      break
    }
  }

  // Число словами, если цифр не было
  if (quantity === null) {
    const words = rest.toLowerCase().split(/\s+/).filter(Boolean)
    let acc: number | null = null
    for (const w of words) {
      const n = WORD_NUMBERS[w]
      if (n !== undefined) {
        acc = (acc ?? 0) + n
      } else if (acc !== null) {
        break
      }
    }
    if (acc !== null) {
      quantity = acc
      rest = rest.replace(new RegExp(`\\b(${Object.keys(WORD_NUMBERS).join('|')})\\b`, 'i'), ' ')
    }
  }

  const name = rest.replace(/\s+/g, ' ').trim()
  return { name: name || text.trim(), quantity, unit }
}
