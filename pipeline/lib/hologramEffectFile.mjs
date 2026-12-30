import { BlackReader, floatsAt } from './hologramBlack.mjs';

const CHILD = {
  name: 'string',
  display: 'bool',
  translation: 3,
  rotation: 4,
  scaling: 3,
  localTransform: 16,
  useSRT: 'bool',
  staticTransform: 'bool',
  minScreenSize: 'float',
  transformModifiers: 'list',
  lights: 'list',
};

export const MESH_AREAS = [
  'opaqueAreas',
  'decalAreas',
  'depthAreas',
  'transparentAreas',
  'additiveAreas',
  'pickableAreas',
  'mirrorAreas',
  'decalNormalAreas',
  'depthNormalAreas',
  'opaquePrepassAreas',
  'decalPrepassAreas',
  'geometryEraserAreas',
  'distortionAreas',
  'flareAreas',
];
const AREAS = Object.fromEntries(MESH_AREAS.map((name) => [name, 'list']));

const LIGHT_GROUP = {
  name: 'string',
  display: 'bool',
  factionColor: 'uint',
  useFactionColor: 'bool',
  customColor: 4,
  attributeModifiers: 'list',
};
const POINT_GROUP = {
  ...LIGHT_GROUP,
  radius: 'float',
  innerRadius: 'float',
  brightness: 'float',
  lightProfilePath: 'wstring',
  staticOffsetTranslation: 3,
  staticOffsetRotation: 4,
};
const MODIFIER = {
  name: 'string',
  lifeTimeFormula: 'uint',
  activationOverLifetime: 'object',
  crossFadeDuration: 'float',
  crossFadeIntensity: 'float',
  crossFadeCurve: 'uint',
  perInstanceOffset: 'float',
  attributeMultiplier: 'float',
  startsActive: 'bool',
  restartPlayTimeWhenInactive: 'bool',
  active: 'bool',
  delayedActivation: 'float',
};
const BUCKET = { ...MODIFIER, attributeModifiers: 'list' };

const CHANNEL = {
  name: 'string',
  keys: 'keys',
  timeOffset: 'float',
  timeScale: 'float',
};
const ENDS = { extrapolationBefore: 'uint', extrapolationAfter: 'uint' };

const stringAt = (row, at, strings) => strings[row.readUInt16LE(at)];

const STRUCTS = {
  options: {
    size: 16,
    read: (row, strings) => [stringAt(row, 0, strings), stringAt(row, 8, strings)],
  },
  constants: {
    size: 24,
    read: (row, strings) => ({
      name: stringAt(row, 0, strings),
      value: floatsAt(row, 8, 4),
    }),
  },
  samplers: {
    size: 56,
    read: (row, strings) => ({
      name: stringAt(row, 0, strings),
      across: row.readUInt32LE(8),
      up: row.readUInt32LE(12),
    }),
  },
  locators: {
    size: 48,
    read: (row) => ({
      position: floatsAt(row, 0, 3),
      rotation: floatsAt(row, 12, 4),
      scaling: floatsAt(row, 28, 3),
      boneIndex: row.readUInt32LE(40),
    }),
  },
  keys: {
    size: 20,
    read: (row) => ({
      time: row.readFloatLE(0),
      value: row.readFloatLE(4),
      leftTangent: row.readFloatLE(8),
      rightTangent: row.readFloatLE(12),
      interpolation: row[18],
    }),
  },
};

const EXPRESSION_INPUTS = {
  inputs: 'list',
  input1: 'float',
  input2: 'float',
  input3: 'float',
  input4: 'float',
};
const LIGHT = {
  name: 'string',
  position: 3,
  rotation: 4,
  lightProfilePath: 'wstring',
  radius: 'float',
  innerRadius: 'float',
  brightness: 'float',
  noiseAmplitude: 'float',
  noiseFrequency: 'float',
  noiseOctaves: 'uint',
  boneIndex: 'uint',
  scaleBrightness: 'bool',
  flags: 'ushort',
  castsShadows: 'uint',
  isVolumetric: 'bool',
};
const CONE = { innerAngle: 'float', outerAngle: 'float' };

const LINE_PATH = {
  name: 'string',
  display: 'bool',
  translation: 3,
  rotation: 4,
  scaling: 3,
  completeness: 'float',
  lineWidth: 'float',
  scaleSegmentsByCompleteness: 'bool',
  scaleEndpoints: 'bool',
  billboardObjects: 'bool',
  objectScale: 3,
  movementSpeed: 'float',
  animValue: 'float',
};

export const EFFECT_CLASSES = {
  EveChildLineSet: {
    name: 'string',
    display: 'bool',
    alwaysOn: 'bool',
    translation: 3,
    rotation: 4,
    renderType: 'uint',
    minScreenSize: 'float',
    additiveBatches: 'bool',
    scrollSpeed: 'float',
    brightness: 'float',
    baseColor: 4,
    animColor: 4,
    lines: 'list',
    lineSet: 'object',
    mesh: 'object',
  },
  EveCircle: {
    ...LINE_PATH,
    reflectionMode: 'uint',
    circleRadius: 'float',
    circleDistort: 4,
    circleTransform: 16,
    numSegments: 'float',
    startPoint: 'float',
  },
  EveBezierCurve: {
    ...LINE_PATH,
    point1: 3,
    point2: 3,
    bezierPoint: 3,
    segments: 'float',
    segmentOffset: 'float',
  },
  EveLineChildContainer: { ...LINE_PATH, lines: 'list' },
  EveCurveLineSet: {
    name: 'string',
    display: 'bool',
    lineEffect: 'object',
    pickEffect: 'object',
    additive: 'bool',
    lineWidthFactor: 'float',
    translation: 3,
    rotation: 4,
    scaling: 3,
    depthOffset: 'float',
    minScreenSize: 'float',
    pickBufferID: 'uint',
    pickable: 'bool',
  },
  EveCameraFxAttributes: { name: 'string' },
  EveSpaceObjectFxAttributes: { name: 'string' },
  EveChildContainer: {
    ...CHILD,
    objects: 'list',
    curveSets: 'list',
    controllers: 'list',
    inheritProperties: 'object',
    displayFilter: 'uint',
    alwaysOn: 'bool',
    observers: 'list',
    fxAttributes: 'list',
    updateOnDisplay: 'bool',
  },
  EveChildEffectPropagator: {
    ...CHILD,
    effect: 'object',
    localLocators: 'object',
    locatorSetName: 'string',
    triggerMethood: 'uint',
    triggerSphereRadiusCurve: 'object',
    triggerSphereOffset: 3,
    propagationType: 'uint',
    completeness: 'float',
    frequency: 'float',
    range: 'float',
    minRangeThreshold: 'float',
    durationPerEffect: 'float',
    effectScaling: 3,
    randScaleMin: 'float',
    randScaleMax: 'float',
    replayAfterDelay: 'bool',
    stopAfterNumTriggers: 'float',
    stopToClearDelay: 'float',
    skipCleanup: 'bool',
  },
  EveChildSmartLightSet: {
    ...CHILD,
    distribution: 'object',
    lightGroups: 'list',
  },
  EveBaseDistributionMethod: {
    placementGenerators: 'list',
    spawnTriggers: 'list',
    spawnModifiers: 'list',
    lifetimeModifiers: 'list',
    locationsCanReTrigger: 'bool',
    timeOutOnTriggering: 'float',
    playtimeMultiplier: 'float',
  },
  EveDistributionPlacementGeneratorParentLocators: { locatorSetName: 'string' },
  EveDistributionPlacementGeneratorLocators: { locators: 'locators' },
  EveDistributionSpawnerBurst: {
    completeness: 'float',
    additionalTriggersPerBurst: 'uint',
    delayBeforeInitialBurst: 'float',
  },
  EveSmartLightColorShareGroup: { ...LIGHT_GROUP, lightGroups: 'list' },
  EveSmartLightQuad: {
    ...LIGHT_GROUP,
    effect: 'object',
    brightness: 'float',
    softQuad: 'bool',
    staticOffsetTranslation: 3,
    staticQuadScale: 3,
  },
  EveSmartLightPointLight: POINT_GROUP,
  EveSmartLightSpotLight: {
    ...POINT_GROUP,
    innerAngle: 'float',
    outerAngle: 'float',
  },
  EveSmartLightMesh: {
    ...LIGHT_GROUP,
    mesh: 'object',
    minScreenSize: 'float',
    castShadows: 'bool',
    rotationConstraint: 'uint',
    staticOffsetRotation: 4,
    staticOffsetTranslation: 3,
    staticOffsetScale: 3,
    shaderParamColorName: 'string',
  },
  EveSmartLightAttributeModifierColor: {
    ...MODIFIER,
    factionColor: 'uint',
    useFactionColor: 'bool',
    blendColor: 4,
    blendValue: 'float',
    brightnessMultiplier: 'float',
    saturationMultiplier: 'float',
  },
  EveSmartLightAttributeModifierNoise: {
    ...MODIFIER,
    noiseAmplitude: 'float',
    noiseFrequency: 'float',
    noiseOctaves: 'uint',
  },
  EveSmartLightAttributeModifierControllerVariableListener: {
    ...BUCKET,
    variableName: 'string',
    value: 'float',
    defaultValue: 'float',
    invertReceivedValue: 'bool',
  },
  EveSmartLightAttributeModifierExpressionBucket: {
    ...BUCKET,
    expression: 'string',
    expressionInputs: 'list',
  },
  EveSmartLightAttributeModifierCameraDependency: {
    ...BUCKET,
    minimumActivation: 'float',
    maximumActivation: 'float',
    useCameraDistance: 'bool',
    inverseDistanceFormula: 'bool',
    minimumDistance: 'float',
    maximumDistance: 'float',
    useCameraLookAt: 'bool',
    inverselookAtFormula: 'bool',
    lookAtIntensity: 'float',
    lookAtVisionCone: 'float',
    useCameraPlacement: 'bool',
    inversePlacementFormula: 'bool',
    placementIntensity: 'float',
    overwritePosition: 'bool',
    overwriteObjectDirection: 'bool',
    positionOverwrite: 3,
    angleOverwrite: 3,
  },
  Tr2InstancedMesh: {
    name: 'string',
    display: 'bool',
    geometryResPath: 'string',
    instanceGeometryResPath: 'string',
    instanceGeometryResource: 'object',
    instanceMeshIndex: 'uint',
    boundsMethod: 'uint',
    maxInstanceSize: 'float',
    minBounds: 3,
    maxBounds: 3,
    ...AREAS,
  },
  Tr2DirectInstanceData: { aabbMin: 3, aabbMax: 3, count: 'uint' },
  EveChildMesh: {
    ...CHILD,
    mesh: 'object',
    sortValueOffset: 'float',
    sortValueScale: 'float',
    reflectionMode: 'uint',
    castShadow: 'bool',
    updateAnimation: 'bool',
    lowestLodVisible: 'uint',
  },
  EveChildQuad: { ...CHILD, effect: 'object', color: 4, brightness: 'float', viewRotation: 'float' },
  EveChildInheritProperties: {},
  Tr2CurveColorMixer: {
    name: 'string',
    color1: 4,
    color2: 4,
    lerpValue: 'float',
    saturation: 'float',
    brightness: 'float',
    currentValue: 4,
  },
  EveChildModifierCameraOrientedRotationConstrained: {},
  EveChildModifierHalo: {},
  EveChildModifierBillboard3D: {},
  EveChildModifierSRT: { scaling: 3, rotation: 4, translation: 3 },
  EveChildModifierAttachToBone: { boneIndex: 'uint' },
  Tr2Mesh: {
    name: 'string',
    display: 'bool',
    geometryResPath: 'string',
    ...AREAS,
  },
  Tr2MeshArea: {
    name: 'string',
    display: 'bool',
    index: 'uint',
    count: 'uint',
    reversed: 'bool',
    effect: 'object',
  },
  Tr2Effect: {
    name: 'string',
    effectFilePath: 'string',
    options: 'options',
    constParameters: 'constants',
    parameters: 'list',
    resources: 'list',
  },
  Tr2Vector4Parameter: { name: 'string', value: 4 },
  Tr2FloatParameter: { name: 'string', value: 'float' },
  TriTextureParameter: { name: 'string', resourcePath: 'string' },
  Tr2PointLight: { ...LIGHT, color: 4 },
  Tr2SpotLight: { ...LIGHT, ...CONE, color: 4 },
  Tr2FactionLight: {
    ...LIGHT,
    ...CONE,
    factionColor: 'uint',
    saturation: 'float',
    isSpotlight: 'bool',
  },
  TriCurveSet: {
    name: 'string',
    curves: 'list',
    bindings: 'list',
    ranges: 'list',
    scale: 'float',
    playOnLoad: 'bool',
    useSimTimeRebase: 'bool',
  },
  Tr2CurveSetRange: {
    name: 'string',
    startTime: 'float',
    endTime: 'float',
    looped: 'bool',
  },
  Tr2CurveScalar: { ...CHANNEL, ...ENDS },
  Tr2CurveScalarExpression: {
    name: 'string',
    expression: 'string',
    ...EXPRESSION_INPUTS,
  },
  Tr2CurveVector3Expression: {
    name: 'string',
    expressionX: 'string',
    expressionY: 'string',
    expressionZ: 'string',
    ...EXPRESSION_INPUTS,
  },
  Tr2CurveEulerRotationExpression: {
    name: 'string',
    expressionYaw: 'string',
    expressionPitch: 'string',
    expressionRoll: 'string',
    ...EXPRESSION_INPUTS,
  },
  Tr2CurveEulerRotation: { name: 'string', yaw: 'embed', pitch: 'embed', roll: 'embed' },
  Tr2ControllerReference: { path: 'string' },
  Tr2CurveVector3: { name: 'string', x: 'embed', y: 'embed', z: 'embed' },
  Tr2CurveColor: {
    name: 'string',
    srgbOutput: 'bool',
    r: 'embed',
    g: 'embed',
    b: 'embed',
    a: 'embed',
    timeOffset: 'float',
  },
  TriPerlinCurve: {
    name: 'wstring',
    value: 'float',
    offset: 'float',
    scale: 'float',
    alpha: 'float',
    speed: 'float',
    beta: 'float',
    n: 'uint',
    N: 'uint',
  },
  TriValueBinding: {
    name: 'string',
    sourceObject: 'object',
    sourceAttribute: 'string',
    destinationObject: 'object',
    destinationAttribute: 'string',
    scale: 'float',
    offset: 4,
  },
  Tr2Controller: {
    name: 'string',
    isShared: 'bool',
    stateMachines: 'list',
    variables: 'list',
    eventHandlers: 'list',
    updateThrottle: 'bool',
  },
  Tr2ControllerEventHandler: { name: 'string', actions: 'list' },
  Tr2StateMachine: { name: 'string', states: 'list', startState: 'object' },
  Tr2StateMachineState: {
    name: 'string',
    actions: 'list',
    transitions: 'list',
    finalizer: 'object',
  },
  Tr2StateMachineTransition: { name: 'string', condition: 'string' },
  Tr2ControllerFloatVariable: {
    name: 'string',
    variableType: 'uint',
    defaultValue: 'float',
    enumValues: 'string',
  },
  Tr2ActionAnimateCurveSet: { value: 'string', curveSet: 'object' },
  Tr2ActionPlayCurveSet: {
    curveSetName: 'string',
    rangeName: 'string',
    syncToRange: 'bool',
  },
  Tr2ActionPlayMeshAnimation: {
    animation: 'string',
    mask: 'string',
    playAction: 'uint',
    stopAction: 'uint',
    loops: 'uint',
    delay: 'float',
    speed: 'float',
    destinationType: 'uint',
    path: 'string',
  },
  Tr2ActionOverlay: {
    path: 'string',
    overlayName: 'string',
    targetAnotherOwner: 'string',
    addOnStart: 'bool',
    removeOnStop: 'bool',
  },
  Tr2ActionPlaySound: {
    emitter: 'string',
    event: 'string',
    target: 'string',
    bypassPrefix: 'bool',
  },
  Tr2ActionSetExternalControllerVariable: {
    destinationOwner: 'string',
    variable: 'string',
    value: 'float',
    sourceVariable: 'string',
    startControllers: 'bool',
  },
  Tr2ActionSetValue: {
    path: 'string',
    destination: 'object',
    attribute: 'string',
    value: 'string',
    delayBinding: 'bool',
  },
  Tr2SyncToAnimation: { mask: 'string' },
};

const GPU_EMITTER = {
  name: 'string',
  rate: 'float',
  continuousEmitter: 'bool',
  position: 3,
  radius: 'float',
  direction: 3,
  angle: 'float',
  innerAngle: 'float',
  minSpeed: 'float',
  maxSpeed: 'float',
  inheritVelocity: 'float',
  scaledByParent: 'bool',
  minLifeTime: 'float',
  maxLifeTime: 'float',
  sizes: 3,
  sizeVariance: 'float',
  color0: 4,
  color1: 4,
  color2: 4,
  color3: 4,
  colorMidpoint: 'float',
  textureIndex: 'uint',
  velocityStretchRotation: 'float',
  drag: 'float',
  gravity: 'float',
  turbulenceAmplitude: 'float',
  turbulenceFrequency: 'uint',
  attractorPosition: 3,
  attractorStrength: 'float',
  emissionDensity: 'float',
  maxEmissionDensity: 'float',
  maxDisplacement: 'float',
};
const ATTRIBUTE_RANGE = {
  elementType: 'uint',
  customName: 'string',
  minRange: 4,
  maxRange: 4,
};

export const PARTICLE_CLASSES = {
  ...EFFECT_CLASSES,
  EveChildInstanceContainer: { ...CHILD, source: 'object' },
  Tr2ActionSpawnParticles: { emitter: 'object' },
  EveLocatorSets: { name: 'string', locators: 'locators' },
  EveChildParticleSystem: {
    ...CHILD,
    mesh: 'object',
    particleEmitters: 'list',
    particleSystems: 'list',
    lodSphereRadius: 'float',
    useDynamicLod: 'bool',
    reflectionMode: 'uint',
  },
  Tr2ParticleSystem: {
    name: 'string',
    elements: 'list',
    forces: 'list',
    requiresSorting: 'bool',
    maxParticleCount: 'uint',
    emitParticleOnDeathEmitter: 'object',
    emitParticleDuringLifeEmitter: 'object',
  },
  Tr2ParticleElementDeclaration: {
    elementType: 'uint',
    customName: 'string',
    dimension: 'uint',
    usageIndex: 'uint',
    usedByGPU: 'bool',
  },
  Tr2DynamicEmitter: {
    name: 'string',
    rate: 'float',
    particleSystem: 'object',
    generators: 'list',
  },
  Tr2GpuUniqueEmitter: GPU_EMITTER,
  Tr2GpuSharedEmitter: GPU_EMITTER,
  Tr2SphereShapeAttributeGenerator: {
    position: 3,
    rotation: 4,
    minRadius: 'float',
    maxRadius: 'float',
    minPhi: 'float',
    maxPhi: 'float',
    minTheta: 'float',
    maxTheta: 'float',
    distributionExponent: 'float',
    minSpeed: 'float',
    maxSpeed: 'float',
    parentVelocityFactor: 'float',
  },
  Tr2RandomUniformAttributeGenerator: ATTRIBUTE_RANGE,
  Tr2RandomIntegerAttributeGenerator: ATTRIBUTE_RANGE,
  Tr2ParticleDragForce: { drag: 'float' },
  Tr2ParticleFluidDragForce: { drag: 'float' },
  Tr2ParticleAttractorForce: { magnitude: 'float', position: 3 },
  Tr2ParticleDirectForce: { force: 3 },
  Tr2ParticleVortexForce: { axis: 3, magnitude: 'float' },
  Tr2ParticleTurbulenceForce: {
    noiseLevel: 'uint',
    noiseRatio: 'float',
    amplitude: 3,
    frequency: 4,
  },
  EveParticleDragForce: { drag: 'float' },
  EveParticleDirectForce: { force: 3 },
};

const strictReader = (bytes, classes, lenient = false) =>
  new BlackReader(bytes, {
    membersOf: (name) => classes[name],
    strict: true,
    structs: STRUCTS,
    lenient,
  });

function assertBlack(bytes) {
  if (bytes.length < 16 || bytes.readUInt32LE(0) !== 0xb1acf11e)
    throw new Error('not a .black file');
}

export function parseEffectFile(bytes, classes = EFFECT_CLASSES) {
  assertBlack(bytes);
  return strictReader(bytes, classes).object();
}

export function parseEffectParts(bytes, classes = EFFECT_CLASSES) {
  assertBlack(bytes);
  return strictReader(bytes, classes, true).object();
}

const CLASS_ID_BYTES = 2;

export function parseFirst(bytes, className, classes) {
  const reader = strictReader(bytes, classes);
  const classId = reader.strings.indexOf(className);
  if (classId < 0) return null;
  for (let at = reader.offset; at + 10 <= bytes.length; at++) {
    if (bytes.readUInt32LE(at) === 0 || bytes.readUInt16LE(at + 8) !== classId) continue;
    if (bytes.readUInt32LE(at + 4) <= CLASS_ID_BYTES) continue;
    try {
      reader.offset = at;
      reader.seen.clear();
      return reader.object();
    } catch {
      continue;
    }
  }
  return null;
}
