import { createPlainTexture, createTexture } from "./gl.js";
import { MAX_TURRET_BONES, stillPose } from "./pose.js";
import { INSTANCE_FLOATS, turretPoser } from "./turrets.js";
const STRIDE = INSTANCE_FLOATS * 4;
const FLAT_NORMAL = [128, 128, 255, 255];
const PLAIN_SURFACE = [200, 0, 0, 0];
const STILL = stillPose(MAX_TURRET_BONES);
const TURN_LENGTH = (MAX_TURRET_BONES + 1) * 4;
const SHIFT_LENGTH = (MAX_TURRET_BONES + 1) * 3;
export function createTurretLayer(gl, skin, shadow) {
    const flatNormal = createPlainTexture(gl, FLAT_NORMAL);
    const plainSurface = createPlainTexture(gl, PLAIN_SURFACE);
    const skinUniforms = {
        mounted: skin.uniform('mounted'),
        clip: skin.uniform('baseClip'),
        decals: skin.uniform('decalCount'),
    };
    const shadowMounted = shadow.uniform('mounted');
    const poseUniforms = (program) => ({
        turns: program.uniform('turretTurns'),
        shifts: program.uniform('turretShifts'),
    });
    const skinPose = poseUniforms(skin);
    const shadowPose = poseUniforms(shadow);
    const posed = ({ turns, shifts }, { poser }) => {
        const { turns: turned, shifts: shifted } = poser ?? STILL;
        gl.uniform4fv(turns, turned, 0, TURN_LENGTH);
        gl.uniform3fv(shifts, shifted, 0, SHIFT_LENGTH);
    };
    let warp = 'rest';
    const paintTurret = ({ model }) => {
        posed(skinPose, model);
        gl.uniform1f(skinUniforms.clip, model.clip);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, model.maps[1]);
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D, model.maps[2]);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, model.maps[0]);
    };
    const shadowTurret = ({ model }) => posed(shadowPose, model);
    const models = new Map();
    const buffers = [];
    let draws = [];
    const upload = (turret) => {
        const vertices = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
        gl.bufferData(gl.ARRAY_BUFFER, turret.mesh.vertexData, gl.STATIC_DRAW);
        const indices = gl.createBuffer();
        const holder = gl.createVertexArray();
        gl.bindVertexArray(holder);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, turret.mesh.indices, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        gl.deleteVertexArray(holder);
        const [skinMap, surface, normal] = turret.maps;
        const maps = [
            normal ? createTexture(gl, [normal]) : flatNormal,
            createTexture(gl, [skinMap]),
            surface ? createTexture(gl, [surface]) : plainSurface,
        ];
        for (const map of turret.maps)
            map?.close();
        const poser = turretPoser(turret.pose, turret.mesh.vertices, warp);
        let bones = null;
        if (poser) {
            bones = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, bones);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(poser.bones), gl.STATIC_DRAW);
        }
        return {
            vertices,
            indices,
            count: turret.mesh.indices.length,
            maps,
            clip: turret.clip,
            poser,
            bones,
        };
    };
    const vertexArray = (model, instances, first) => {
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, model.vertices);
        [3, 3, 2].forEach((size, i) => {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
        });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.indices);
        if (model.bones) {
            gl.bindBuffer(gl.ARRAY_BUFFER, model.bones);
            gl.enableVertexAttribArray(11);
            gl.vertexAttribPointer(11, 1, gl.FLOAT, false, 4, 0);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, instances);
        const instanced = (location, size, offset) => {
            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE, first * STRIDE + offset);
            gl.vertexAttribDivisor(location, 1);
        };
        for (let column = 0; column < 4; column++)
            instanced(4 + column, 4, column * 16);
        for (let column = 0; column < 3; column++)
            instanced(8 + column, 3, 64 + column * 12);
        instanced(3, 1, 100);
        gl.bindVertexArray(null);
        return array;
    };
    const each = (mounted, draw) => {
        gl.uniform1i(mounted, 1);
        for (let i = 0; i < draws.length; i++) {
            const turret = draws[i];
            gl.frontFace(turret.mirrored ? gl.CW : gl.CCW);
            gl.bindVertexArray(turret.vertexArray);
            draw(turret);
            gl.drawElementsInstanced(gl.TRIANGLES, turret.model.count, gl.UNSIGNED_INT, 0, turret.instances);
        }
        gl.bindVertexArray(null);
        gl.frontFace(gl.CCW);
        gl.uniform1i(mounted, 0);
    };
    return {
        set(placed) {
            for (const { vertexArray } of draws)
                gl.deleteVertexArray(vertexArray);
            for (const buffer of buffers.splice(0))
                gl.deleteBuffer(buffer);
            draws = placed.flatMap(({ turret, mounts }) => {
                let model = models.get(turret);
                if (!model) {
                    model = upload(turret);
                    models.set(turret, model);
                }
                const instances = gl.createBuffer();
                buffers.push(instances);
                gl.bindBuffer(gl.ARRAY_BUFFER, instances);
                gl.bufferData(gl.ARRAY_BUFFER, mounts.data, gl.STATIC_DRAW);
                const plain = mounts.count - mounts.mirrored;
                return [
                    ...(plain > 0
                        ? [{ model, vertexArray: vertexArray(model, instances, 0), instances: plain, mirrored: false }]
                        : []),
                    ...(mounts.mirrored > 0
                        ? [
                            {
                                model,
                                vertexArray: vertexArray(model, instances, plain),
                                instances: mounts.mirrored,
                                mirrored: true,
                            },
                        ]
                        : []),
                ];
            });
        },
        draw() {
            if (draws.length === 0)
                return;
            gl.uniform1i(skinUniforms.decals, 0);
            each(skinUniforms.mounted, paintTurret);
        },
        shadow() {
            if (draws.length > 0)
                each(shadowMounted, shadowTurret);
        },
        get count() {
            return draws.length;
        },
        setWarp(kind, animate, starts, now) {
            warp = kind;
            for (const { poser } of models.values())
                poser?.request(kind, animate, starts, now);
        },
        moving(seconds) {
            let moving = false;
            for (const { poser } of models.values())
                moving = (poser?.moving(seconds) ?? false) || moving;
            return moving;
        },
        pose(now, loop) {
            for (const { poser } of models.values())
                poser?.pose(now, loop);
        },
    };
}
