/**
 * Regenerates src/data/validWords.json from
 * https://github.com/JorgeDuenasLerin/diccionario-espanol-txt (data/allwords.txt)
 *
 * Keeps only 5-letter Spanish words, strips diacritics (preserving Ñ),
 * and ensures all curated answer words remain in the valid guess set.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const SOURCE_URL =
  'https://raw.githubusercontent.com/JorgeDuenasLerin/diccionario-espanol-txt/master/data/allwords.txt';

const SPANISH_5_REGEX = /^[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]{5}$/;

export function normalizeSpanishWord(word) {
  return word
    .trim()
    .toLowerCase()
    .replace(/ñ/g, '\u0000')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0000/g, 'ñ')
    .toUpperCase();
}

async function main() {
  const res = await fetch(SOURCE_URL);
  if (!res.ok) {
    throw new Error(`No se pudo descargar el diccionario: HTTP ${res.status}`);
  }
  const text = await res.text();
  const validSet = new Set();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('-') || line.endsWith('-')) continue;
    const head = line.split(',')[0].trim();
    if (SPANISH_5_REGEX.test(head)) {
      validSet.add(normalizeSpanishWord(head));
    }
  }

  const outDir = path.resolve(process.cwd(), 'src/data');
  await fs.mkdir(outDir, { recursive: true });

  const answerPath = path.join(outDir, 'answerWords.json');
  const existingAnswers = JSON.parse(await fs.readFile(answerPath, 'utf8'));
  const filteredAnswers = [...new Set(existingAnswers.map(normalizeSpanishWord))]
    .filter((w) => w.length === 5 && validSet.has(w))
    .sort();

  const sortedValid = [...validSet].sort();

  await fs.writeFile(
    path.join(outDir, 'validWords.json'),
    JSON.stringify(sortedValid),
    'utf8'
  );
  await fs.writeFile(answerPath, JSON.stringify(filteredAnswers), 'utf8');

  console.log(
    `Diccionario actualizado: ${sortedValid.length} palabras válidas, ${filteredAnswers.length} palabras objetivo.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
