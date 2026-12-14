import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const kits = 'C:/Program Files (x86)/Windows Kits/10/bin';
const version = readdirSync(kits).filter((name) => /^10\./.test(name)).sort().at(-1);
const fxc = join(kits, version, 'x64', 'fxc.exe');
let failed = false;
for (const file of process.argv.slice(2)) {
  const filled = `${file}.ps.hlsl`;
  writeFileSync(
    filled,
    readFileSync(file, 'utf8')
      .replaceAll('\0', '')
      .replace(
        '@@ PIXEL OUTPUT @@',
        'struct PS_OUTPUT { float4 c : SV_TARGET0; };\nPS_OUTPUT generateOutput() { PS_OUTPUT o; o.c = out_colour; return o; }'
      )
      .replace('@@ PIXEL MAIN PARAMETERS @@', 'float4 dx_Position : SV_Position')
      .replace('@@ MAIN PROLOGUE @@', '')
  );
  for (const define of ['/DANGLE_NO_LOOP_FLATTEN', '/DANGLE_ENABLE_LOOP_FLATTEN']) {
    try {
      execFileSync(fxc, ['/nologo', '/T', 'ps_5_0', '/E', 'main', '/O1', define, '/Fo', 'NUL', filled], { stdio: 'pipe' });
      console.log(`ok ${file} ${define}`);
    } catch (error) {
      failed = true;
      const errors = `${error.stdout}${error.stderr}`.split('\n').filter((line) => /error/i.test(line));
      console.log(`FAIL ${file} ${define}\n${errors.slice(0, 12).join('\n')}`);
    }
  }
}
process.exitCode = failed ? 1 : 0;
