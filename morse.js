(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MorseTranslator = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * International Morse Code table (ITU-R M.1677-1 + standard punctuation).
   */
  const CHAR_TO_MORSE = Object.freeze({
    A: '.-',
    B: '-...',
    C: '-.-.',
    D: '-..',
    E: '.',
    F: '..-.',
    G: '--.',
    H: '....',
    I: '..',
    J: '.---',
    K: '-.-',
    L: '.-..',
    M: '--',
    N: '-.',
    O: '---',
    P: '.--.',
    Q: '--.-',
    R: '.-.',
    S: '...',
    T: '-',
    U: '..-',
    V: '...-',
    W: '.--',
    X: '-..-',
    Y: '-.--',
    Z: '--..',
    0: '-----',
    1: '.----',
    2: '..---',
    3: '...--',
    4: '....-',
    5: '.....',
    6: '-....',
    7: '--...',
    8: '---..',
    9: '----.',
    '.': '.-.-.-',
    ',': '--..--',
    '?': '..--..',
    "'": '.----.',
    '!': '-.-.--',
    '/': '-..-.',
    '(': '-.--.',
    ')': '-.--.-',
    '&': '.-...',
    ':': '---...',
    ';': '-.-.-.',
    '=': '-...-',
    '+': '.-.-.',
    '-': '-....-',
    _: '..--.-',
    '"': '.-..-.',
    $: '...-..-',
    '@': '.--.-.',
  });

  const MORSE_TO_CHAR = Object.freeze(
    Object.fromEntries(
      Object.entries(CHAR_TO_MORSE).map(([char, code]) => [code, char])
    )
  );

  const TYPING_NORMALIZATIONS = Object.freeze({
    '\u2018': "'",
    '\u2019': "'",
    '\u201C': '"',
    '\u201D': '"',
    '\u2013': '-',
    '\u2014': '-',
    '\u00A0': ' ',
  });

  /**
   * Normalizes smart punctuation and typographic spaces before lookup.
   * @param {string} ch
   * @returns {string}
   */
  function normalizeChar(ch) {
    const mapped = TYPING_NORMALIZATIONS[ch] || ch;
    return mapped.toUpperCase();
  }

  /**
   * Formats standard dot/dash string into ASCII (.-) or visual (·−) glyphs.
   * @param {string} code
   * @param {'ascii'|'visual'} style
   * @returns {string}
   */
  function formatSymbols(code, style = 'ascii') {
    if (style !== 'visual') {
      return code;
    }
    return code.replace(/\./g, '·').replace(/-/g, '−');
  }

  /**
   * Normalizes Morse input variants (middle dot, bullet, en/em dash, Unicode minus)
   * back into standard '.' and '-' tokens.
   * @param {string} morse
   * @returns {string}
   */
  function normalizeMorseSymbols(morse) {
    return String(morse || '')
      .replace(/[·•∙]/g, '.')
      .replace(/[−–—]/g, '-');
  }

  /**
   * Translates a single word token into per-character entries and combined Morse.
   * @param {string} word
   * @returns {{
   *   original: string,
   *   morse: string,
   *   characters: Array<{ char: string, normalized: string, morse: string, supported: boolean }>,
   *   unsupportedCount: number
   * }}
   */
  function translateWord(word) {
    const characters = [];
    const morseParts = [];
    let unsupportedCount = 0;

    for (const ch of Array.from(word)) {
      const normalized = normalizeChar(ch);
      const code = CHAR_TO_MORSE[normalized];
      if (code) {
        characters.push({
          char: ch,
          normalized,
          morse: code,
          supported: true,
        });
        morseParts.push(code);
      } else {
        unsupportedCount += 1;
        characters.push({
          char: ch,
          normalized,
          morse: '?',
          supported: false,
        });
      }
    }

    return {
      original: word,
      morse: morseParts.join(' '),
      characters,
      unsupportedCount,
    };
  }

  /**
   * Splits English text into logical lines and sentences while preserving
   * sentence-ending punctuation with each sentence.
   * @param {string} text
   * @returns {Array<{ text: string, lineIndex: number, sentenceIndex: number }>}
   */
  function splitIntoSentences(text) {
    const raw = String(text || '').replace(/\r\n?/g, '\n');
    if (!raw.trim()) {
      return [];
    }

    const lines = raw.split('\n');
    const sentences = [];
    let globalIndex = 0;

    lines.forEach((line, lineIndex) => {
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        return;
      }

      // Split on sentence-ending punctuation only when followed by whitespace or end of line,
      // so decimals/domains like "v2.5" or "example.com" stay intact inside their word.
      const parts = trimmedLine.match(/.*?[.!?]+["')\]]*(?=\s|$)|.+$/g) || [trimmedLine];
      for (const part of parts) {
        const cleaned = part.trim();
        if (cleaned) {
          sentences.push({
            text: cleaned,
            lineIndex,
            sentenceIndex: globalIndex++,
          });
        }
      }
    });

    return sentences;
  }

  /**
   * Translates English text into both a full Morse output string and a structured
   * sentence-by-sentence and word-by-word breakdown.
   * @param {string} input
   * @param {{ wordSeparator?: string }} [options]
   * @returns {{
   *   morseText: string,
   *   sentences: Array<{
   *     index: number,
   *     lineIndex: number,
   *     text: string,
   *     morse: string,
   *     words: Array<ReturnType<typeof translateWord>>
   *   }>,
   *   stats: {
   *     characters: number,
   *     words: number,
   *     sentences: number,
   *     unsupported: string[]
   *   }
   * }}
   */
  function translateEnglishToMorse(input, options = {}) {
    const wordSeparator = options.wordSeparator || ' / ';
    const raw = String(input || '').replace(/\r\n?/g, '\n');
    const rawSentences = splitIntoSentences(raw);

    if (rawSentences.length === 0) {
      return {
        morseText: '',
        sentences: [],
        stats: {
          characters: raw.length,
          words: 0,
          sentences: 0,
          unsupported: [],
        },
      };
    }

    const unsupportedSet = new Set();
    let totalWords = 0;

    const sentences = rawSentences.map((entry) => {
      const wordTokens = entry.text.split(/\s+/).filter(Boolean);
      const words = wordTokens.map((token) => {
        const translated = translateWord(token);
        totalWords += 1;
        for (const chInfo of translated.characters) {
          if (!chInfo.supported) {
            unsupportedSet.add(chInfo.char);
          }
        }
        return translated;
      });

      const sentenceMorse = words
        .map((w) => w.morse)
        .filter(Boolean)
        .join(wordSeparator);

      return {
        index: entry.sentenceIndex,
        lineIndex: entry.lineIndex,
        text: entry.text,
        morse: sentenceMorse,
        words,
      };
    });

    // Preserve line grouping in the full Morse output while joining
    // multiple sentences on the same line with the word separator.
    const lineGroups = new Map();
    for (const sentence of sentences) {
      if (!sentence.morse) continue;
      if (!lineGroups.has(sentence.lineIndex)) {
        lineGroups.set(sentence.lineIndex, []);
      }
      lineGroups.get(sentence.lineIndex).push(sentence.morse);
    }

    const morseText = Array.from(lineGroups.values())
      .map((lineSentences) => lineSentences.join(wordSeparator))
      .join('\n');

    return {
      morseText,
      sentences,
      stats: {
        characters: raw.length,
        words: totalWords,
        sentences: sentences.length,
        unsupported: Array.from(unsupportedSet),
      },
    };
  }

  /**
   * Decodes Morse code into English text along with per-sentence/line and word breakdown.
   * Supports '/', '|', or 3+ spaces as word separators and spaces between letters.
   * @param {string} morseInput
   * @returns {{
   *   englishText: string,
   *   sentences: Array<{
   *     index: number,
   *     text: string,
   *     morse: string,
   *     words: Array<{ morse: string, decoded: string, characters: Array<{ morse: string, char: string, supported: boolean }> }>
   *   }>,
   *   stats: {
   *     words: number,
   *     sentences: number,
   *     unknownTokens: string[]
   *   }
   * }}
   */
  function translateMorseToEnglish(morseInput) {
    const normalized = normalizeMorseSymbols(morseInput).replace(/\r\n?/g, '\n');
    if (!normalized.trim()) {
      return {
        englishText: '',
        sentences: [],
        stats: {
          words: 0,
          sentences: 0,
          unknownTokens: [],
        },
      };
    }

    const unknownSet = new Set();
    let totalWords = 0;
    const lines = normalized.split('\n').filter((line) => line.trim().length > 0);

    const sentences = lines.map((line, index) => {
      // Split words on '/' or '|' or 3+ consecutive spaces
      const wordChunks = line
        .trim()
        .split(/\s*[\/|]\s*|\s{3,}/)
        .filter(Boolean);

      const words = wordChunks.map((chunk) => {
        totalWords += 1;
        const letterTokens = chunk.trim().split(/\s+/).filter(Boolean);
        const characters = letterTokens.map((code) => {
          const decodedChar = MORSE_TO_CHAR[code];
          if (decodedChar) {
            return { morse: code, char: decodedChar, supported: true };
          }
          unknownSet.add(code);
          return { morse: code, char: '', supported: false };
        });

        return {
          morse: chunk.trim(),
          decoded: characters.map((c) => c.char).join(''),
          characters,
        };
      });

      return {
        index,
        text: words.map((w) => w.decoded).join(' '),
        morse: line.trim(),
        words,
      };
    });

    return {
      englishText: sentences.map((s) => s.text).join('\n'),
      sentences,
      stats: {
        words: totalWords,
        sentences: sentences.length,
        unknownTokens: Array.from(unknownSet),
      },
    };
  }

  /**
   * Builds a precise timing schedule (in Morse dot units) for audio/light playback,
   * tagged with sentenceIndex, wordIndex, and charIndex for live UI highlighting.
   * Standard PARIS timing:
   * - dit: 1 unit on
   * - dah: 3 units on
   * - intra-char gap: 1 unit off
   * - inter-char gap: 3 units off
   * - inter-word gap: 7 units off
   * @param {ReturnType<typeof translateEnglishToMorse>['sentences']} sentences
   * @returns {Array<{
   *   type: 'tone'|'pause',
   *   units: number,
   *   symbol?: '.'|'-',
   *   sentenceIndex?: number,
   *   wordIndex?: number,
   *   charIndex?: number
   * }>}
   */
  function buildTimingTimeline(sentences) {
    const timeline = [];
    if (!Array.isArray(sentences) || sentences.length === 0) {
      return timeline;
    }

    const activeWords = [];
    sentences.forEach((sentence, sIdx) => {
      sentence.words.forEach((word, wIdx) => {
        const supportedChars = word.characters
          .map((ch, cIdx) => ({ ...ch, charIndex: cIdx }))
          .filter((ch) => ch.supported);
        if (supportedChars.length > 0) {
          activeWords.push({
            sentenceIndex: sIdx,
            wordIndex: wIdx,
            characters: supportedChars,
          });
        }
      });
    });

    activeWords.forEach((wordEntry, globalWordIdx) => {
      wordEntry.characters.forEach((ch, activeCharIdx) => {
        const symbols = Array.from(ch.morse);
        symbols.forEach((sym, symIdx) => {
          timeline.push({
            type: 'tone',
            units: sym === '-' ? 3 : 1,
            symbol: sym,
            sentenceIndex: wordEntry.sentenceIndex,
            wordIndex: wordEntry.wordIndex,
            charIndex: ch.charIndex,
          });
          if (symIdx < symbols.length - 1) {
            timeline.push({ type: 'pause', units: 1 });
          }
        });

        if (activeCharIdx < wordEntry.characters.length - 1) {
          timeline.push({ type: 'pause', units: 3 });
        }
      });

      if (globalWordIdx < activeWords.length - 1) {
        timeline.push({ type: 'pause', units: 7 });
      }
    });

    return timeline;
  }

  return {
    CHAR_TO_MORSE,
    MORSE_TO_CHAR,
    normalizeChar,
    formatSymbols,
    normalizeMorseSymbols,
    translateWord,
    splitIntoSentences,
    translateEnglishToMorse,
    translateMorseToEnglish,
    buildTimingTimeline,
  };
});
