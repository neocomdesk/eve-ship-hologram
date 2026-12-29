const HEAT_SHADER = /\/quadheatv5\.fx$/;
const SAIL_SHADER = /\/quadsailsv5\.fx$/;
const PRIMARY = 0;
const REACTOR = 3;
const HEAT_TONES = { [PRIMARY]: 0, [REACTOR]: 1 };
const WHITE_HEAT = 2;
const UNSET = [0, 0, 0, 0];
const SHADER_HEAT_DATA = [1, 0, 0, 0];

const round = (value) => Math.round(value * 100000) / 100000;

function parameter(area, name, unnamed) {
  const found = area.parameters?.find((one) => one.name === name);
  return found ? (found.value ?? UNSET) : unnamed;
}

export function areaLook(area, decal) {
  if (decal) {
    const paint = parameter(area, 'GeneralData', [1])[0];
    return { cut: true, ...(paint === 1 ? {} : { paint: round(paint) }) };
  }
  if (SAIL_SHADER.test(area.shader ?? '')) return { cut: true };
  if (!HEAT_SHADER.test(area.shader ?? '')) return null;
  return {
    heat: [1, 2, 3, 4].flatMap((slot) =>
      parameter(area, `Mtl${slot}HeatGlowData`, SHADER_HEAT_DATA).slice(1).map(round)
    ),
    tone: HEAT_TONES[area.areaType ?? PRIMARY] ?? WHITE_HEAT,
  };
}

export function lookIndexes(looks) {
  const listed = [];
  const places = looks.map((look) => {
    if (look === null) return 0;
    const text = JSON.stringify(look);
    const at = listed.indexOf(text);
    return 1 + (at < 0 ? listed.push(text) - 1 : at);
  });
  return { places, looks: listed.map((text) => JSON.parse(text)) };
}
