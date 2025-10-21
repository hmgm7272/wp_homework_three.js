import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';
import { MarchingCubes } from 'https://cdn.jsdelivr.net/npm/three@0.165.0/examples/jsm/objects/MarchingCubes.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.165.0/examples/jsm/controls/OrbitControls.js';
import { createNoise2D } from 'https://esm.sh/simplex-noise@4.0.1';

const noise2D = createNoise2D();

// tweakPaneインポート
import { Pane } from 'https://cdn.jsdelivr.net/npm/tweakpane@4.0.5/dist/tweakpane.min.js';

// GLSL
const Vertex = `
uniform vec3 viewVector;
uniform vec2 uResolution;
varying vec2 vUv;
varying float opacity;

void main() {
    vUv = uv;
    vec4 modelPosition = modelMatrix * vec4(position, 1.0);
    vec4 viewPosition = viewMatrix * modelPosition;
    vec4 projectionPosition = projectionMatrix * viewPosition;
    gl_Position = projectionPosition;

    vec3 nNomal = normalize(normal);
    vec3 nViewvec = normalize(viewVector);
    opacity = dot(nNomal, nViewvec);
    opacity = 1.0 - abs(opacity * 1.3);
}`

// GLSL
const Fragment = `
uniform vec3 uColor;
uniform vec2 uResolution;
uniform float uPos;
uniform bool uColorEnable;

varying vec2 vUv;
varying float opacity;

void main() {
    vec2 uv = vUv;

    vec2 dist = gl_FragCoord.xy / uResolution;
    vec3 cc = vec3(0.0, dist.x, dist.y);
    if (uColorEnable) cc = uColor;
    vec3 black = vec3(0.0, 0.0, 0.0);
    vec3 color = mix(black, cc, opacity);
    gl_FragColor = vec4(color, 1.0);
}`

const marchingCubePARAMS = {
    speed: 3.0,
    numBlobs: 5,
    resolution: 40,
    isolation: 100,
    substract: 12,
    strength: 3,
    mouseFollow: true
};

const shaderPARAMS = {
    wireframe: false,
    colorEnable: false,
    color: '#ff0055'
};

// 環境設定
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 1000);
camera.position.z = 10;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('myCanvas') });
renderer.setSize(window.innerWidth, window.innerHeight);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableRotate = false;
controls.enablePan = false;
controls.enableZoom = true;

controls.minDistance = 5;
controls.maxDistance = 50;

const mouseUV = new THREE.Vector2(0.5, 0.5);
const mouseUVSmoothed = new THREE.Vector2(0.5, 0.5);

window.addEventListener('pointermove', (event) => {
    mouseUV.set(event.clientX / window.innerWidth, 1.0 - event.clientY / window.innerHeight);
});

let substract = 10; // 粘度？
let strngthController = 3; // 密度設定用

const materials = generateMaterials();
let currentMaterial = 'shader';

let resolution = 50;

// MarchingCubes初期設定
const effect = new MarchingCubes(resolution, materials[currentMaterial], true, true, 10000);
effect.position.set(0, 0, 0);
effect.scale.set(4, 4, 4);
effect.enableUvs = true;
effect.enableColors = false;

scene.add(effect);

// MarchingCubesの動作設定
const effectController = {
    material: currentMaterial,
    speed: 3.0, // 速さ
    numBlobs: 5, // 数
    resolution: 50, // 球の解像度
    isolation: 200, // どの値で切り取るか

    floor: false,
    wallx: false,
    wallz: false,

    dummy: function () { }
};

// マテリアル生成
function generateMaterials() {
    const materials = {
        'basic': new THREE.MeshBasicMaterial({
            color: 0x6699FF,
            wireframe: true
        }),

        // シェーダー設定
        'shader': new THREE.ShaderMaterial({
            // ここでGLSLに値を渡す
            uniforms: {
                uPixelRatio: { value: window.devicePixelRatio },
                uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
                uTime: { value: 1.0 },
                uColor: { value: new THREE.Color(shaderPARAMS.color) },
                viewVector: { value: new THREE.Vector3(0, 0, 20) },
                uColorEnable: { value: shaderPARAMS.colorEnable }
            },
            vertexShader: Vertex,
            fragmentShader: Fragment,
            side: THREE.DoubleSide,
            transparent: true, // 透明描画を有効化
            wireframe: false, // ワイヤーフレームの描画
        })
    };
    return materials;
}

// タイマー起動
const clock = new THREE.Clock();
let time = 0.0;

// アニメーション描画
function rendeLoop() {
    const delta = clock.getDelta();

    time += delta * effectController.speed * 0.5;

    //マウススムージング
    mouseUVSmoothed.lerp(mouseUV, 0.15);

    if (effectController.resolution !== resolution) {
        resolution = effectController.resolution;
        effect.init(Math.floor(resolution));
    }

    if (effectController.isolation !== effect.isolation) {
        effect.isolation = effectController.isolation;
    }

    updateCubes(effect, time, effectController.numBlobs, effectController.floor, effectController.wallx, effectController.wallz, mouseUVSmoothed);
    renderer.render(scene, camera);
    requestAnimationFrame(rendeLoop);
}

rendeLoop();

// MarchingCubesの位置、形を更新
function updateCubes(object, time, numblobs, floor, wallx, wallz, mouseUV) {
    object.reset();

    // 密度計算
    const strength = 1.2 / ((Math.sqrt(numblobs) - 1) / 4 + 1) * strngthController;

    // uniform更新
    object.material.uniforms.viewVector.value = camera.position;
    object.material.uniformsNeedUpdate = true;

    for (let i = 0; i < numblobs; i++) {
        let cx, cy, cz;

        const nx = 0.5 + noise2D(i * 1.85 + time * 0.25, i * 1.85 + time * 0.25) * 0.25;
        const ny = 0.5 + noise2D(i * 1.9 + time * 0.25, i * 1.9 + time * 0.25) * 0.25;
        const nz = 0.5 + noise2D(i * 1.8 + time * 0.25, i * 1.8 + time * 0.25) * 0.25;

        if (i === 0 && marchingCubePARAMS.mouseFollow) {
            cx = mouseUV.x;
            cy = mouseUV.y;
            cz = nz;
        } else {
            cx = nx;
            cy = ny;
            cz = nz;
        }
        object.addBall(cx, cy, cz, strength, substract);
    }

    if (floor) object.addPlaneY(2, 12);
    if (wallz) object.addPlaneZ(2, 12);
    if (wallx) object.addPlaneX(2, 12);

    object.update();
}

function resizingUpdate() {
    const canvas = renderer.domElement;
    const width = canvas.parentElement ? canvas.parentElement.clientWidth : innerWidth;
    const height = canvas.parentElement ? canvas.parentElement.clientHeight : innerHeight;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const mat = materials[currentMaterial];
    if (mat && mat.uniforms) {
        mat.uniforms.uResolution.value.set(width, height);
        mat.uniforms.uPixelRatio.value = dpr;
    }
}

resizingUpdate();

window.addEventListener('resize', resizingUpdate);

// GUI
const pane = new Pane();
pane.element.style.fontFamily = "'Inter', 'Noto Sans JP', sans-serif";

// marchingCubeTabの作成
const marchingCubeTab = pane.addFolder({
    title: 'marchingCube'
});
// marchingCubeTabの設定
const cSpeed = marchingCubeTab.addBinding(marchingCubePARAMS, 'speed', {
    step: 0.1,
    min: 0,
    max: 10
});
const cNumBlobs = marchingCubeTab.addBinding(marchingCubePARAMS, 'numBlobs', {
    step: 1,
    min: 1,
    max: 10
});
const cResolution = marchingCubeTab.addBinding(marchingCubePARAMS, 'resolution', {
    step: 1,
    min: 5,
    max: 80
});
const cIsolation = marchingCubeTab.addBinding(marchingCubePARAMS, 'isolation', {
    step: 1,
    min: 10,
    max: 200
});
const cSubstract = marchingCubeTab.addBinding(marchingCubePARAMS, 'substract', {
    step: 1,
    min: 1,
    max: 200
});
const cStrength = marchingCubeTab.addBinding(marchingCubePARAMS, 'strength', {
    step: 0.1,
    min: 0.1,
    max: 5
});
marchingCubeTab.addBinding(marchingCubePARAMS, 'mouseFollow');

// marchingCube設定を適用
cSpeed.on('change', (event) => {
    effectController.speed = event.value;
});
cNumBlobs.on('change', (event) => {
    effectController.numBlobs = event.value;
});
cResolution.on('change', (event) => {
    effectController.resolution = event.value;
});
cIsolation.on('change', (event) => {
    effectController.isolation = event.value;
});
cSubstract.on('change', (event) => {
    substract = event.value;
});
cStrength.on('change', (event) => {
    strngthController = event.value;
});

// shaderTabの作成
const shaderTab = pane.addFolder({
    title: 'shader'
});

// shaderTab設定
const cWireFrame = shaderTab.addBinding(shaderPARAMS, 'wireframe');
const cColorEnable = shaderTab.addBinding(shaderPARAMS, 'colorEnable');

// shader適用
cWireFrame.on('change', (event) => {
    effect.material.wireframe = event.value;
});
cColorEnable.on('change', (event) => {
    effect.material.uniforms.uColorEnable.value = event.value;
})

// colorTab作成
const colorTab = shaderTab.addFolder({
    title: 'color'
});

// colorTab設定
const cColor = colorTab.addBinding(shaderPARAMS, 'color', {
    picker: 'inline',
    expanded: true
});

cColor.on('change', (event) => {
    effect.material.uniforms.uColor.value.set(event.value);
});


