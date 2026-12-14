import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const kits = 'C:/Program Files (x86)/Windows Kits/10/bin';
const version = readdirSync(kits).filter((name) => /^10\./.test(name)).sort().at(-1);
const fxc = join(kits, version, 'x64', 'fxc.exe');
for (const file of process.argv.slice(2)) {
  const filled = join(file + '.ps.hlsl');
  writeFileSync(
    filled,
    readFileSync(file, 'utf8')
      .replaceAll('\0', '')
      .replace('@@ PIXEL OUTPUT @@', 'struct PS_OUTPUT { float4 c : SV_TARGET0; };\nPS_OUTPUT generateOutput() { PS_OUTPUT o; o.c = out_colour; return o; }')
      .replace('@@ PIXEL MAIN PARAMETERS @@', 'float4 dx_Position : SV_Position')
      .replace('@@ MAIN PROLOGUE @@', '')
  );
  for (const defines of [[], ['/DANGLE_ENABLE_LOOP_FLATTEN']]) {
    for (const flow of ['', '/Gfa', '/Gfp']) {
      const args = ['/nologo', '/T', 'ps_5_0', '/E', 'main', '/O1', ...defines, ...(flow ? [flow] : []), '/Fo', 'NUL', filled];
      let text;
      try {
        text = execFileSync(fxc, args, { encoding: 'utf8', stdio: 'pipe' });
        text = `ok ${text.trim()}`;
      } catch (error) {
        text = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim();
      }
      console.log(`--- ${file} ${defines.join(' ')} ${flow}\n${text.split('\n').filter((line) => /error|ok/i.test(line)).slice(0, 12).join('\n')}`);
    }
  }
}
