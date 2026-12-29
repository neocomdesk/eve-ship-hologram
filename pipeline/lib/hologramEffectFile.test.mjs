import { describe, expect, it } from 'vitest';
import { BlackReader } from './hologramBlack.mjs';
import {
  EFFECT_CLASSES,
  PARTICLE_CLASSES,
  parseEffectFile,
  parseEffectParts,
  parseFirst,
} from './hologramEffectFile.mjs';

const STRINGS = [
  '',
  'EveChildContainer',
  'name',
  'root',
  'curveSets',
  'TriCurveSet',
  'curves',
  'bindings',
  'Tr2CurveScalar',
  'keys',
  'TriValueBinding',
  'sourceObject',
  'scale',
  'Tr2CurveVector3',
  'x',
  'Unknown',
  'display',
  'translation',
  'colour',
  'lights',
  'Tr2PointLight',
  'radius',
  'objects',
  'EveChildParticleSystem',
  'particleEmitters',
  'particleSystems',
  'Tr2DynamicEmitter',
  'rate',
  'particleSystem',
  'generators',
  'Tr2SphereShapeAttributeGenerator',
  'maxRadius',
  'Tr2RandomUniformAttributeGenerator',
  'customName',
  'sizeDynamic',
  'maxRange',
  'Tr2ParticleSystem',
  'elements',
  'Tr2ParticleElementDeclaration',
  'elementType',
  'dimension',
  'forces',
  'Tr2ParticleDragForce',
  'drag',
  'maxParticleCount',
  'Tr2GpuUniqueEmitter',
  'sizes',
  'textureIndex',
  'fxAttributes',
  'EveCameraFxAttributes',
  'EveChildMesh',
  'reflectionMode',
];
const at = (text) => STRINGS.indexOf(text);

const u16 = (value) => {
  const out = Buffer.alloc(2);
  out.writeUInt16LE(value);
  return out;
};
const u32 = (value) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value);
  return out;
};
const f32 = (...values) => {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => out.writeFloatLE(value, i * 4));
  return out;
};
const text = (value) => u16(at(value));

function table(strings, encoding) {
  const body = Buffer.from(strings.join('\0') + '\0', encoding);
  const out = Buffer.alloc(6 + body.length);
  out.writeUInt32LE(2 + body.length, 0);
  body.copy(out, 6);
  return out;
}

const embedded = (className, ...members) => {
  const body = Buffer.concat([text(className), ...members]);
  return Buffer.concat([u32(body.length), body]);
};
const object = (id, className, ...members) =>
  Buffer.concat([u32(id), embedded(className, ...members)]);
const list = (...objects) => Buffer.concat([u32(objects.length), ...objects]);
const key = (time, value, interpolation) =>
  Buffer.concat([f32(time, value, 0.5, 0.25), u16(0), Buffer.from([interpolation, 0])]);
const keys = (...rows) => Buffer.concat([u32(rows.length), u16(20), ...rows]);

function file(...body) {
  return Buffer.concat([
    u32(0xb1acf11e),
    u32(1),
    table(STRINGS, 'latin1'),
    table([''], 'utf16le'),
    ...body,
  ]);
}

const curve = object(3, 'Tr2CurveScalar', text('keys'), keys(key(0, 1, 1), key(2, 3, 2)));
const binding = (id, source) =>
  object(id, 'TriValueBinding', text('sourceObject'), source, text('scale'), f32(0.5));
const tree = (...extra) =>
  object(
    1,
    'EveChildContainer',
    text('name'),
    text('root'),
    text('display'),
    Buffer.from([1]),
    text('translation'),
    f32(1, 2, 3),
    text('curveSets'),
    list(
      object(
        2,
        'TriCurveSet',
        text('curves'),
        list(curve, object(6, 'Tr2CurveVector3', text('x'), embedded('Tr2CurveScalar'))),
        text('bindings'),
        list(binding(4, u32(3)), binding(5, u32(3)), binding(7, u32(0)))
      )
    ),
    ...extra
  );

describe('parseEffectFile', () => {
  it('reads strings, numbers, lists, key rows and curves held inside curves', () => {
    const root = parseEffectFile(file(tree()));
    expect(root).toMatchObject({
      class: 'EveChildContainer',
      name: 'root',
      display: true,
      translation: [1, 2, 3],
    });
    const [set] = root.curveSets;
    expect(set.curves[0].keys).toEqual([
      { time: 0, value: 1, leftTangent: 0.5, rightTangent: 0.25, interpolation: 1 },
      { time: 2, value: 3, leftTangent: 0.5, rightTangent: 0.25, interpolation: 2 },
    ]);
    expect(set.curves[1].x).toEqual({ class: 'Tr2CurveScalar' });
  });

  it('gives the same object to everything that points at it, and nothing for nothing', () => {
    const [set] = parseEffectFile(file(tree())).curveSets;
    expect(set.bindings[0].sourceObject).toBe(set.curves[0]);
    expect(set.bindings[1].sourceObject).toBe(set.curves[0]);
    expect(set.bindings[2].sourceObject).toBeUndefined();
    expect(set.bindings[0].scale).toBe(0.5);
  });

  it('refuses a class or a member it does not know, and a file that is not .black', () => {
    expect(() => parseEffectFile(file(object(1, 'Unknown')))).toThrow('the class Unknown');
    expect(() => parseEffectFile(file(tree(text('colour'), f32(1))))).toThrow(
      'the member EveChildContainer.colour'
    );
    expect(() => parseEffectFile(Buffer.alloc(32))).toThrow('not a .black file');
  });
});

describe('a container with effect attributes', () => {
  it('is read whole by the effect build', () => {
    const root = parseEffectFile(
      file(
        tree(
          text('fxAttributes'),
          list(object(9, 'EveCameraFxAttributes')),
          text('objects'),
          list(object(10, 'EveChildMesh', text('reflectionMode'), u32(1)))
        )
      )
    );
    expect(root.fxAttributes).toEqual([{ class: 'EveCameraFxAttributes' }]);
    expect(root.objects).toEqual([{ class: 'EveChildMesh', reflectionMode: 1 }]);
  });
});

describe('parseEffectParts', () => {
  it('steps over a class it does not know and reads what follows', () => {
    const hidden = object(9, 'Unknown', f32(1, 2), object(42, 'Tr2CurveScalar'));
    const [first, unknown, last] = parseEffectParts(
      file(
        object(
          1,
          'EveChildContainer',
          text('curveSets'),
          list(
            object(2, 'TriCurveSet'),
            hidden,
            object(8, 'TriCurveSet', text('name'), text('root'))
          )
        )
      )
    ).curveSets;
    expect(first).toEqual({ class: 'TriCurveSet' });
    expect(unknown).toEqual({ class: 'Unknown', unread: true });
    expect(last).toEqual({ class: 'TriCurveSet', name: 'root' });
  });

  it('steps over an object with a member it does not know', () => {
    expect(parseEffectParts(file(tree(text('colour'), f32(1))))).toEqual({
      class: 'EveChildContainer',
      unread: true,
    });
  });

  it('takes a pointer into a part it stepped over as unread', () => {
    const hidden = object(9, 'Unknown', object(42, 'Tr2CurveScalar'));
    const root = parseEffectParts(
      file(
        object(
          1,
          'EveChildContainer',
          text('curveSets'),
          list(
            hidden,
            object(
              2,
              'TriCurveSet',
              text('bindings'),
              list(binding(4, u32(42)), binding(5, u32(42)))
            )
          )
        )
      )
    );
    const [, set] = root.curveSets;
    expect(set.bindings[0].sourceObject).toEqual({ unread: true });
    expect(set.bindings[1].sourceObject).toBe(set.bindings[0].sourceObject);
    expect(set.bindings.map((binding) => binding.scale)).toEqual([0.5, 0.5]);
  });
});

describe('parseEffectParts on bytes that are not an object', () => {
  const lamp = (id) => object(id, 'Tr2PointLight', text('radius'), f32(4));
  const holder = (...lights) =>
    object(1, 'EveChildContainer', text('lights'), list(...lights), text('name'), text('root'));

  it('takes a pointer whose target is not an object as unread, never as a light', () => {
    const root = parseEffectParts(
      file(
        object(
          1,
          'EveChildContainer',
          text('objects'),
          list(object(2, 'EveChildContainer', text('lights'), list(u32(77))))
        )
      )
    );
    expect(root.objects[0].lights).toEqual([{ unread: true }]);
  });

  it('takes an object that claims to run past the one that holds it as unread', () => {
    const long = Buffer.concat([u32(5), u32(4000), text('Tr2PointLight')]);
    const root = parseEffectParts(file(holder(long)));
    expect(root).toEqual({ class: 'EveChildContainer', unread: true });
  });

  it('reads what follows a part it stepped over inside a list', () => {
    const odd = object(5, 'Tr2PointLight', text('colour'), f32(1));
    const root = parseEffectParts(file(holder(odd, lamp(6))));
    expect(root.name).toBe('root');
    expect(root.lights).toEqual([
      { class: 'Tr2PointLight', unread: true },
      { class: 'Tr2PointLight', radius: 4 },
    ]);
  });

  it('keeps the bounds of the object it is in after a member inside it throws', () => {
    const bytes = file(holder(lamp(6)));
    const reader = new BlackReader(bytes, {
      membersOf: (name) => EFFECT_CLASSES[name],
      strict: true,
      lenient: true,
    });
    const whole = reader.limit;
    reader.value = () => {
      throw new Error('stop');
    };
    expect(() => reader.object()).toThrow('stop');
    expect(reader.limit).toBe(whole);
  });
});

describe('parseFirst', () => {
  it('finds the first object of a class among bytes it does not read', () => {
    const bytes = file(f32(7, 7, 7), Buffer.from([9]), curve, f32(7));
    expect(parseFirst(bytes, 'Tr2CurveScalar', EFFECT_CLASSES).keys).toHaveLength(2);
    expect(parseFirst(bytes, 'TriCurveSet', EFFECT_CLASSES)).toBeNull();
    expect(parseFirst(bytes, 'Absent', EFFECT_CLASSES)).toBeNull();
  });

  it('passes over bytes that only look like an empty object of the class', () => {
    const bytes = file(object(7, 'Tr2CurveScalar'), curve);
    expect(parseFirst(bytes, 'Tr2CurveScalar', EFFECT_CLASSES).keys).toHaveLength(2);
  });
});

describe('PARTICLE_CLASSES', () => {
  const smoke = () =>
    object(
      1,
      'EveChildParticleSystem',
      text('name'),
      text('root'),
      text('particleEmitters'),
      list(
        object(
          2,
          'Tr2DynamicEmitter',
          text('rate'),
          f32(4),
          text('particleSystem'),
          object(
            3,
            'Tr2ParticleSystem',
            text('elements'),
            list(
              object(4, 'Tr2ParticleElementDeclaration', text('elementType'), u32(0)),
              object(
                5,
                'Tr2ParticleElementDeclaration',
                text('customName'),
                text('sizeDynamic'),
                text('dimension'),
                u32(2)
              )
            ),
            text('forces'),
            list(object(6, 'Tr2ParticleDragForce', text('drag'), f32(0.5))),
            text('maxParticleCount'),
            u32(24)
          ),
          text('generators'),
          list(
            object(7, 'Tr2SphereShapeAttributeGenerator', text('maxRadius'), f32(75)),
            object(
              8,
              'Tr2RandomUniformAttributeGenerator',
              text('customName'),
              text('sizeDynamic'),
              text('maxRange'),
              f32(125, 150, 0, 0)
            )
          )
        ),
        object(9, 'Tr2GpuUniqueEmitter', text('sizes'), f32(5, 5, 15), text('textureIndex'), u32(4))
      ),
      text('particleSystems'),
      list(u32(3))
    );

  it('reads a particle system, its emitters, generators, element declarations and forces', () => {
    const root = parseEffectFile(file(smoke()), PARTICLE_CLASSES);
    const [cpu, gpu] = root.particleEmitters;
    expect(cpu.rate).toBe(4);
    expect(cpu.particleSystem).toBe(root.particleSystems[0]);
    expect(cpu.particleSystem.elements).toEqual([
      { class: 'Tr2ParticleElementDeclaration', elementType: 0 },
      { class: 'Tr2ParticleElementDeclaration', customName: 'sizeDynamic', dimension: 2 },
    ]);
    expect(cpu.particleSystem.forces).toEqual([{ class: 'Tr2ParticleDragForce', drag: 0.5 }]);
    expect(cpu.particleSystem.maxParticleCount).toBe(24);
    expect(cpu.generators[0]).toEqual({ class: 'Tr2SphereShapeAttributeGenerator', maxRadius: 75 });
    expect(cpu.generators[1].maxRange).toEqual([125, 150, 0, 0]);
    expect(gpu).toEqual({ class: 'Tr2GpuUniqueEmitter', sizes: [5, 5, 15], textureIndex: 4 });
  });

  it('leaves the effect build reading what it read before', () => {
    expect(() => parseEffectFile(file(smoke()))).toThrow('the class EveChildParticleSystem');
    expect(EFFECT_CLASSES.EveChildParticleSystem).toBeUndefined();
  });
});
