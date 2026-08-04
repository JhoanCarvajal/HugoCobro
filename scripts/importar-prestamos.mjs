// scripts/importar-prestamos.mjs
// Importa préstamos de prueba a HugoCobro.
//
// Dry-run (no escribe, no requiere credenciales):
//   node scripts/importar-prestamos.mjs --dry-run
// Commit a producción:
//   GOOGLE_APPLICATION_CREDENTIALS=<llave.json> GCLOUD_PROJECT=hugocobro-42dce \
//     node scripts/importar-prestamos.mjs --commit
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLIENTES } from './importar-prestamos/dataset.mjs';
import { construirPlan, resumenNumeros } from './importar-prestamos/transformar.mjs';

const args = process.argv.slice(2);
const esCommit = args.includes('--commit');
const CTX_PLACEHOLDER = { negocioId: '<negocioId>', rutaId: '<rutaId>', uid: '<uid>' };

function mostrarResumen(plan) {
  console.table(resumenNumeros(plan));
}

async function dryRun() {
  const plan = construirPlan(CLIENTES, CTX_PLACEHOLDER);
  const out = resolve(process.cwd(), 'import-preview.json');
  writeFileSync(out, JSON.stringify(plan, null, 2));
  console.log('DRY-RUN — no se escribió nada. IDs de referencia (negocioId/rutaId/uid) = placeholders.');
  mostrarResumen(plan);
  console.log(`Preview completo guardado en: ${out}`);
}

async function main() {
  if (!esCommit) {
    await dryRun();
    return;
  }
  // El modo --commit se implementa en la Task 7.
  const { commit } = await import('./importar-prestamos/commit.mjs');
  await commit(CLIENTES);
}

main().catch((err) => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
