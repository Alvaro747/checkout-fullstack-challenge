// Genera src/domain/colombia-locations.ts con los departamentos y municipios de Colombia
// a partir de la DIVIPOLA del DANE publicada en datos.gov.co (conjunto gdxc-w37w).
// Uso: npm run locations:update. El archivo generado se versiona; solo hace falta regenerarlo
// si el DANE actualiza la división político-administrativa.
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE =
  'https://www.datos.gov.co/resource/gdxc-w37w.json?$limit=5000&$select=cod_dpto,dpto,cod_mpio,nom_mpio&$order=cod_mpio';
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'domain',
  'colombia-locations.ts',
);

const LOWER = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e']);

/** «SAN ANDRÉS DE TUMACO» → «San Andrés de Tumaco»; «BOGOTÁ, D.C.» → «Bogotá, D.C.». */
export function titleCase(text) {
  return text
    .toLocaleLowerCase('es-CO')
    .split(' ')
    .map((word, index) => {
      if (word === 'd.c.') return 'D.C.';
      if (index > 0 && LOWER.has(word)) return word;
      return word.charAt(0).toLocaleUpperCase('es-CO') + word.slice(1);
    })
    .join(' ');
}

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`datos.gov.co respondió ${response.status}`);
const rows = await response.json();

const byDepartment = new Map();
for (const row of rows) {
  const department = byDepartment.get(row.cod_dpto) ?? {
    code: row.cod_dpto,
    name: titleCase(row.dpto),
    cities: [],
  };
  department.cities.push({ code: row.cod_mpio, name: titleCase(row.nom_mpio) });
  byDepartment.set(row.cod_dpto, department);
}

const collator = new Intl.Collator('es-CO');
const departments = [...byDepartment.values()]
  .map((d) => ({
    ...d,
    cities: d.cities.sort((a, b) => collator.compare(a.name, b.name)),
  }))
  .sort((a, b) => collator.compare(a.name, b.name));

const cityCount = departments.reduce((sum, d) => sum + d.cities.length, 0);
const body = departments.map((d) => `  ${JSON.stringify(d)},`).join('\n');

await writeFile(
  OUT,
  `// Archivo generado por scripts/generate-locations.mjs: no editar a mano.
// Fuente: DIVIPOLA del DANE (datos.gov.co, conjunto gdxc-w37w).
// ${departments.length} departamentos y ${cityCount} municipios o áreas no municipalizadas.
import type { Department } from './locations';

export const COLOMBIA: readonly Department[] = [
${body}
];
`,
);
console.log(
  `${departments.length} departamentos · ${cityCount} municipios → ${OUT}`,
);
