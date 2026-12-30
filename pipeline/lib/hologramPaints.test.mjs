import { describe, expect, it } from 'vitest';
import {
  factionPatternMaterial,
  materialSetLook,
  recordName,
  wornLooks,
  blockedByType,
  parsePattern,
  patternLayers,
  patternPlaces,
  patternRows,
  skinChoices,
  wornInsert,
} from './hologramPaints.mjs';

function blackFile(root) {
  const strings = [];
  const id = (text) => {
    if (!strings.includes(text)) strings.push(text);
    return strings.indexOf(text);
  };
  const u16 = (value) => Buffer.from(Uint16Array.of(value).buffer);
  const u32 = (value) => Buffer.from(Uint32Array.of(value).buffer);
  let next = 1;
  const object = ({ class: name, ...members }) => {
    const parts = [u16(id(name))];
    for (const [member, value] of Object.entries(members)) {
      parts.push(u16(id(member)));
      if (typeof value === 'string') parts.push(u16(id(value)));
      else if (typeof value === 'boolean') parts.push(Buffer.from([value ? 1 : 0]));
      else if (typeof value === 'number') parts.push(u32(value));
      else if (Array.isArray(value) && typeof value[0] === 'number')
        parts.push(Buffer.from(Float32Array.from(value).buffer));
      else if (Array.isArray(value)) parts.push(u32(value.length), ...value.map(object));
      else parts.push(object(value));
    }
    const body = Buffer.concat(parts);
    return Buffer.concat([u32(next++), u32(body.length), body]);
  };
  const data = object(root);
  const table = (list, encoding) => {
    const text = Buffer.from(list.join('\0') + '\0', encoding);
    return Buffer.concat([u32(2 + text.length), u16(list.length), text]);
  };
  return Buffer.concat([Buffer.alloc(8), table(strings, 'latin1'), table([], 'utf16le'), data]);
}

const transform = (position) => ({
  class: 'EveSOFDataPatternTransform',
  position,
  scaling: [1, 2, 4],
  rotation: [0, 0, 0, 1],
  isMirrored: true,
});

const patternBytes = blackFile({
  class: 'EveSOFDataPattern',
  name: 'x_caldari',
  layer1: {
    class: 'EveSOFDataPatternLayer',
    textureName: 'PatternMask1Map',
    textureResFilePath: 'res:/texture/projection/stripes.dds',
    projectionTypeU: 2,
    projectionTypeV: 1,
    materialSource: 4,
    isTargetMtl1: false,
    isTargetMtl2: false,
  },
  layer2: {
    class: 'EveSOFDataPatternLayer',
    textureName: 'PatternMask2Map',
    textureResFilePath: 'res:/texture/projection/squares.dds',
    materialSource: 5,
  },
  projections: [
    {
      class: 'EveSOFDataPatternPerHull',
      name: 'CC1_T1',
      transformLayer1: transform([1, 0, 0]),
      transformLayer2: transform([0, 3, 0]),
    },
    { class: 'EveSOFDataPatternPerHull', name: 'cb1_t1', transformLayer2: transform([0, 0, 0]) },
  ],
});

describe('materialSetLook', () => {
  it('reads the faction, the four materials, the pattern and its two materials', () => {
    expect(
      materialSetLook({
        sofFactionName: 'serenity',
        material1: 'grey_gunmetal_metallic',
        material3: 'none',
        material4: 'red_crimson_metallic',
        sofPatternName: 'Heroine_Minmatar',
        custommaterial1: 'white_snow_enamel',
        resPathInsert: 'nefantar',
      })
    ).toEqual({
      faction: 'serenity',
      materials: ['grey_gunmetal_metallic', null, null, 'red_crimson_metallic'],
      pattern: { name: 'heroine_minmatar', materials: ['white_snow_enamel', null] },
      insert: 'nefantar',
    });
  });

  it('keeps the type\'s faction and insert when the set names none, and "none" cancels an insert', () => {
    expect(materialSetLook({ sofPatternName: 'None', resPathInsert: 'None' })).toEqual({
      faction: null,
      materials: null,
      pattern: null,
      insert: null,
    });
    expect(materialSetLook({}).insert).toBeUndefined();
  });
});

describe('wornInsert', () => {
  it("takes the set's insert over the faction's, and none cancels it", () => {
    expect(wornInsert(undefined, 'navy')).toBe('navy');
    expect(wornInsert(null, 'navy')).toBeNull();
    expect(wornInsert('quafe', 'navy')).toBe('quafe');
  });
});

describe('skinChoices', () => {
  const skins = [
    { _key: 9, skinMaterialID: 2, types: [641, 999], visibleTranquility: true },
    { _key: 5, skinMaterialID: 1, types: [641], visibleTranquility: true },
    { _key: 7, skinMaterialID: 1, types: [641], visibleTranquility: true },
    { _key: 6, skinMaterialID: 3, types: [641], visibleTranquility: false },
    { _key: 8, skinMaterialID: 4, types: [641, 587], visibleTranquility: true },
    { _key: 10, skinMaterialID: 5, types: [587], visibleTranquility: true },
  ];
  const materials = new Map([
    [1, { materialSetID: 11, displayName: { en: 'Quafe' } }],
    [2, { materialSetID: 12, displayName: { en: 'Inner Zone' } }],
    [3, { materialSetID: 13, displayName: { en: 'Hidden' } }],
    [4, { materialSetID: 14, displayName: { en: 'Abyssal' } }],
    [5, { materialSetID: 15, displayName: { en: 'Broken' } }],
  ]);

  it('lists the published SKINs of each built type by name, once per material set', () => {
    const choices = skinChoices({
      skins,
      materials,
      built: new Set([641, 587]),
      drawable: (set) => set !== 15,
    });
    expect(choices).toEqual({
      587: [[8, 'Abyssal', 14]],
      641: [
        [8, 'Abyssal', 14],
        [9, 'Inner Zone', 12],
        [5, 'Quafe', 11],
      ],
    });
  });
});

describe('parsePattern', () => {
  it('reads both layers and each hull projection, keyed by lower-case hull name', () => {
    const pattern = parsePattern(patternBytes);
    expect(pattern.layers).toEqual([
      {
        mask: 'res:/texture/projection/stripes.dds',
        modes: [2, 1],
        source: 4,
        targets: [0, 0, 1, 1],
      },
      { mask: 'res:/texture/projection/squares.dds', modes: [0, 0], source: 5, targets: [1, 1, 1, 1] },
    ]);
    expect(Object.keys(pattern.hulls)).toEqual(['cc1_t1', 'cb1_t1']);
    expect(pattern.hulls.cb1_t1[0]).toBeNull();
    expect(pattern.hulls.cc1_t1[0].position).toEqual([1, 0, 0]);
  });

  it('is null for a SOF6 pattern, which this reader does not place', () => {
    expect(parsePattern(blackFile({ class: 'EveSOFDataPattern', sof6: true }))).toBeNull();
  });
});

describe('patternRows', () => {
  const at = (rows, [x, y, z]) => [
    rows[0] * x + rows[1] * y + rows[2] * z + rows[3],
    rows[4] * x + rows[5] * y + rows[6] * z + rows[7],
  ];

  it("maps the box's y and z half extents onto the mask's 0 to 1", () => {
    const rows = patternRows({ position: [0, 0, -10], scaling: [0.1, 20, 5] });
    expect(at(rows, [0, 0, -10])).toEqual([0.5, 0.5]);
    expect(at(rows, [3, 20, -10])).toEqual([1, 0.5]);
    expect(at(rows, [0, -20, -15])).toEqual([0, 0]);
    expect(rows[8]).toBe(0);
  });

  it('turns with the box and keeps the mirror flag', () => {
    const quarter = Math.SQRT1_2;
    const rows = patternRows({
      scaling: [1, 2, 2],
      rotation: [quarter, 0, 0, quarter],
      isMirrored: true,
    });
    expect(at(rows, [0, 0, 2]).map((value) => Math.round(value * 1000) / 1000)).toEqual([1, 0.5]);
    expect(rows[8]).toBe(1);
  });

  it('is null without a box that has a y and z extent', () => {
    expect(patternRows(undefined)).toBeNull();
    expect(patternRows({ scaling: [1, 0, 1] })).toBeNull();
    expect(patternRows({ scaling: [1, 1e-40, 1] })).toBeNull();
    expect(patternRows({ scaling: [1, 1, -1e-9] })).toBeNull();
    expect(patternRows({ scaling: [0, 1, -1] })).not.toBeNull();
  });
});

describe('patternLayers', () => {
  const pattern = parsePattern(patternBytes);

  it('pairs each layer with its pattern material, or its hull slot', () => {
    expect(patternLayers(pattern, ['red_enamel', 'gold_metal'])).toEqual([
      { ...pattern.layers[0], material: 'red_enamel' },
      { ...pattern.layers[1], material: 'gold_metal' },
    ]);
    const slotted = { ...pattern, layers: [{ ...pattern.layers[0], source: 2 }, null] };
    expect(patternLayers(slotted, [null, null])).toEqual([
      { ...pattern.layers[0], source: 2, material: null },
      null,
    ]);
  });

  it('marks a layer whose pattern material the set does not name, for the fallback', () => {
    expect(patternLayers(pattern, [null, 'gold_metal'])?.[0]).toEqual({
      ...pattern.layers[0],
      material: null,
      unnamed: true,
    });
  });

  it('drops a layer that targets no slot', () => {
    const untargeted = { ...pattern, layers: [{ ...pattern.layers[0], targets: [0, 0, 0, 0] }, null] };
    expect(patternLayers(untargeted, ['red_enamel', null])).toBeNull();
  });
});

describe('patternPlaces', () => {
  const pattern = parsePattern(patternBytes);
  const layers = patternLayers(pattern, ['red_enamel', 'gold_metal']);

  it("places each drawn layer on the hull, by the hull's own projection", () => {
    const rows = patternPlaces(pattern, layers, 'CC1_T1');
    expect(rows.map((row) => row.length)).toEqual([9, 9]);
    expect(patternPlaces(pattern, [null, layers[1]], 'cc1_t1')?.[0]).toBeNull();
  });

  it('is null for a hull the pattern does not place', () => {
    expect(patternPlaces(pattern, [layers[0], null], 'cb1_t1')).toBeNull();
    expect(patternPlaces(pattern, layers, 'gb2_t1')).toBeNull();
  });
});

describe('recordName', () => {
  it("reads the record's own name, which Carbon keys it by", () => {
    expect(recordName(patternBytes)).toBe('x_caldari');
    expect(recordName(blackFile({ class: 'EveSOFDataFaction', name: 'Halloween_19_Duvolle' }))).toBe(
      'halloween_19_duvolle'
    );
  });

  it('answers null for a record with no name', () => {
    expect(recordName(blackFile({ class: 'EveSOFDataFaction', description: 'x' }))).toBeNull();
  });
});

describe('factionPatternMaterial', () => {
  it("reads the faction's default material for the first pattern layer, or null", () => {
    const faction = (members) => blackFile({ class: 'EveSOFDataFaction', name: 'sanshabase', ...members });
    expect(factionPatternMaterial(faction({ defaultPatternLayer1MaterialName: 'blend_02' }))).toBe(
      'blend_02'
    );
    expect(factionPatternMaterial(faction({ description: 'sansha' }))).toBeNull();
    expect(factionPatternMaterial(faction({ defaultPatternLayer1MaterialName: '' }))).toBeNull();
  });
});

describe('wornLooks', () => {
  it("keeps only what the SKIN faction's look changes, with null where it has none", () => {
    const shown = {
      gb2_t1__gallentebase: { decals: 'federation', planeTints: [[0, 0, 1]], pointLights: 'lit' },
      gb2_t1__quafe: { decals: 'quafe', planeTints: [[0, 0, 1]], pointLights: undefined },
    };
    const looks = wornLooks(new Map([[3, { gb2_t1__gallentebase: 'gb2_t1__quafe' }]]), (key) => shown[key]);
    expect(looks.get(3)).toEqual({ gb2_t1__gallentebase: { decals: 'quafe', pointLights: null } });
  });

  it('gives an empty look where the SKIN faction changes nothing, so the type keeps its own', () => {
    const same = { decals: 'x' };
    const looks = wornLooks(new Map([[3, { a__b: 'a__c' }]]), () => same);
    expect(looks.get(3)).toEqual({ a__b: {} });
  });
});

describe('blockedByType', () => {
  it("gives each area type the SKIN material slots its areas block, when they all agree", () => {
    const areas = [
      { areaType: 0 },
      { areaType: 1, blockedMaterials: 1 },
      { areaType: 1, blockedMaterials: 1 },
      { areaType: 3, blockedMaterials: 12 },
    ];
    expect(blockedByType(areas)).toEqual({ masks: { 1: 1, 3: 12 }, mixed: [] });
  });

  it('blocks nothing on a type whose areas disagree, and names it', () => {
    const areas = [{ areaType: 3, blockedMaterials: 12 }, { areaType: 3 }, { blockedMaterials: 2 }];
    expect(blockedByType(areas)).toEqual({ masks: { 0: 2 }, mixed: [3] });
  });
});
