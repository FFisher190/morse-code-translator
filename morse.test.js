const test = require('node:test');
const assert = require('node:assert/strict');
const Morse = require('./morse.js');

test('translates standard English words case-insensitively', () => {
  const res = Morse.translateEnglishToMorse('Hello World');
  assert.equal(res.morseText, '.... . .-.. .-.. --- / .-- --- .-. .-.. -..');
  assert.equal(res.stats.words, 2);
  assert.equal(res.stats.sentences, 1);
  assert.deepEqual(res.stats.unsupported, []);
});

test('breaks multi-sentence and multi-line input into per-sentence and per-word entries', () => {
  const res = Morse.translateEnglishToMorse(
    'SOS! Standing by.\nVersion v2.5 is ready?'
  );
  assert.equal(res.sentences.length, 3);
  assert.equal(res.sentences[0].text, 'SOS!');
  assert.equal(res.sentences[0].words.length, 1);
  assert.equal(res.sentences[0].words[0].morse, '... --- ... -.-.--');

  assert.equal(res.sentences[1].text, 'Standing by.');
  assert.equal(res.sentences[1].words.length, 2);
  assert.equal(res.sentences[1].words[0].original, 'Standing');
  assert.equal(res.sentences[1].words[1].original, 'by.');

  // Decimals inside words like v2.5 should stay in one sentence & word
  assert.equal(res.sentences[2].text, 'Version v2.5 is ready?');
  assert.equal(res.sentences[2].words[1].original, 'v2.5');
});

test('supports all A-Z letters, 0-9 digits, and punctuation round-trip', () => {
  const allChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,?\'!/()&:;=+-_"$@';
  const encoded = Morse.translateEnglishToMorse(allChars);
  assert.deepEqual(encoded.stats.unsupported, []);

  const decoded = Morse.translateMorseToEnglish(encoded.morseText);
  assert.equal(decoded.englishText, allChars);
  assert.deepEqual(decoded.stats.unknownTokens, []);
});

test('normalizes smart quotes and typographic dashes', () => {
  const res = Morse.translateEnglishToMorse('“It’s — fine”');
  assert.deepEqual(res.stats.unsupported, []);
  const decoded = Morse.translateMorseToEnglish(res.morseText);
  assert.equal(decoded.englishText, '"IT\'S - FINE"');
});

test('handles empty/whitespace input and flags unsupported characters cleanly', () => {
  const emptyRes = Morse.translateEnglishToMorse('   \n  ');
  assert.equal(emptyRes.morseText, '');
  assert.equal(emptyRes.sentences.length, 0);
  assert.equal(emptyRes.stats.words, 0);

  const emojiRes = Morse.translateEnglishToMorse('Hi 😀!');
  assert.deepEqual(emojiRes.stats.unsupported, ['😀']);
  assert.equal(emojiRes.morseText, '.... .. / -.-.--');

  const standaloneEmojiRes = Morse.translateEnglishToMorse('Hi 😀 there');
  assert.equal(standaloneEmojiRes.morseText, '.... .. / - .... . .-. .');
});

test('supports visual symbol formatting and decoding visual Morse symbols', () => {
  const visual = Morse.formatSymbols('... --- ...', 'visual');
  assert.equal(visual, '··· −−− ···');

  const decoded = Morse.translateMorseToEnglish('··· −−− ··· / ···· ··');
  assert.equal(decoded.englishText, 'SOS HI');
});

test('supports custom word separators (3 spaces vs slash)', () => {
  const res = Morse.translateEnglishToMorse('HI THERE', { wordSeparator: '   ' });
  assert.equal(res.morseText, '.... ..   - .... . .-. .');

  const decoded = Morse.translateMorseToEnglish(res.morseText);
  assert.equal(decoded.englishText, 'HI THERE');
});

test('builds accurate PARIS timing units for SOS', () => {
  const res = Morse.translateEnglishToMorse('SOS');
  const timeline = Morse.buildTimingTimeline(res.sentences);

  // S = ... (1,1,1), gap=3, O = --- (3,3,3), gap=3, S = ... (1,1,1)
  const totalUnits = timeline.reduce((sum, step) => sum + step.units, 0);
  // S: 1+1+1+1+1=5; gap:3; O: 3+1+3+1+3=11; gap:3; S: 5 -> total 27 units
  assert.equal(totalUnits, 27);
  assert.equal(timeline[0].sentenceIndex, 0);
  assert.equal(timeline[0].wordIndex, 0);
  assert.equal(timeline[0].charIndex, 0);
});
