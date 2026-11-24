// Godot 版（本編）のモデルを栽培デモで使う：サポートロボット・栽培ポッド・レタス。
// 見た目は今の本編にそろえる（2026-11-24 オーナー「トップの栽培デモ（ロボット・ポッド・レタス）を、今のゲームの見た目
// （セル調・輪郭線なし・新しいポッド）にそろえる」）。
// - ポッドとロボット：本編 pod_toon.gdshaderinc のセル調（光と影の2段・環境光なし・影の色 fill を自前で足す）。
//   ロボットは線なし・両面（本編は取り込み時に AnimeLook で線を付けない）。ポッドだけ本編と同じ細い線を付ける
//   （本編 pod_model.gd の anime_tv は今も線を描く）。
// - レタス：本編の作物はセル調でなく、色・法線・粗さの画像で照らす写実の塗り（lettuce_growth.gdshader）。
// アニメーションも本編のクリップを使う。読み込みが終わるまでは models3d.js の仮モデルのまま動く（ready() が false の間）。
import * as THREE from "./three.module.min.js";
import { GLTFLoader } from "./site/vendor/GLTFLoader.js";
import { clone as cloneSkinned } from "./site/vendor/SkeletonUtils.js";

const MODEL_DIR = "site/models/";
// 本編の pod.glb はメートル。デモのマス（1）に合わせて少し大きくする
export const POD_SCALE = 1.12;
// 作物の位置：本編 grow_pod.tscn の 0.62（ポッドの原点は床から 0.09 上・モデルは 0.09 下げてある）
export const POD_DECK = 0.03 + 0.71 * POD_SCALE;
// 本編 lettuce.tscn の ModelMount の倍率
const LETTUCE_SCALE = 2.4 * POD_SCALE;
// 本編 crop_model_3d.gd の stage_days（Day69 は基本形＝収穫期）
const STAGE_DAYS = [0, 2, 3, 4, 6, 8, 10, 13, 16, 20, 24, 28, 33, 38, 44, 50, 56, 62, 69];
const ROBOT_HEIGHT = 0.8;
const ROBOT_CLIPS = { idle: "SR_Idle", move: "SR_Walk", work: "SR_Work", joy: "SR_Celebrate" };

// 本編の色の値は sRGB で書いてある。three.js の材質・光に渡すものは線形に直して使う
const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
// 本編 pod_model.gd の STYLES.anime_tv.toon（pod_toon.gdshaderinc に入る値）。ロボットも取り込み時に同じ値を使う。
// 色はシェーダーの中で sRGB の値のまま足すので、ここでは sRGB のまま持つ（下の TOON_LIGHTS の説明）
const TOON = {
  threshold: -0.05,
  edgeSoftness: 0.01,
  fill: [0.5, 0.55, 0.68],
  lightGain: 0.75,
  litTint: [1.08, 1.0, 0.88],
  secondaryCutoff: 0.45,
  secondaryThreshold: 0.5,
  secondaryGain: 0.35
};
// デモの光（farm3d.js の key 2.1・rim 0.85）は、本編 farm_world.tscn の光（KeyLight 0.7・RimLight 0.28）の3倍で
// 置いてある。3で割って本編の強さに戻し、弱い光（rim）を本編と同じく「正面を向いた面にだけ少し足す光」として扱う。
const DEMO_LIGHT_SCALE = 3;
// 本編の部屋の天井の明かり（farm_rooms.gd の room_light：青緑 0.3,1,0.85・強さ 1.2）。本編の画面では主光と同じ面に
// 当たり、白いポッドの光の面は白に飛び（PV の撮影で 251〜255）、アイボリーのロボットも青みの白（236,255,249）に
// 見える。デモの区画にこの明かりは無いので、主光の当たる面へ同じ分を足す。reach は明かりまでの距離での弱まり
// （ロボットの光の面の色が合う値）
const ROOM_LIGHT = { color: [0.3, 1.0, 0.85], energy: 1.2, reach: 0.8 };
// 本編 pod_model.gd の anime_tv の線（pod_outline.gdshader）：1 m 先で 0.0013 m。カメラから遠いほど太くして、
// 画面の上の太さをそろえる（上限 0.03 m）。色は紺
const OUTLINE = { width: 0.0013, maxWidth: 0.03, color: srgb(0.11, 0.13, 0.2) };
// 本編 pod_model.gd：電源の入っていないポッドは本体の発光（LED）を待機灯の明るさに落とし、浮くライトの面は灰色にする
const STANDBY_GLOW = 0.08;
const LAMP_OFF = srgb(0.32, 0.36, 0.38);
// 本編 pod_model.gd の FLICKER：起動クリップの中で、ライトが点くまでのちらつき（秒, 明るさ）
const FLICKER = [[0, 0], [1, 0], [1.02, 0.7], [1.08, 0.1], [1.13, 0.9], [1.19, 0.25], [1.26, 0.6], [1.45, 1]];
// 本編 pod_model.gd の METERS（水・養液のメーターの液の色：液面・底）と、pod_meter.gdshader の光り方（glow 1.6）と空の所のガラス
const METERS = {
  water: { top: srgb(0.35, 0.82, 1.0), deep: srgb(0.03, 0.28, 0.78) },
  nutrient: { top: srgb(0.72, 1.0, 0.3), deep: srgb(0.16, 0.5, 0.05) }
};
const METER_GLOW = 1.6;
const METER_GLASS = srgb(0.025, 0.035, 0.04);
// shortcut: デモはポッドごとの水・養液を持たないので、液面は 0.9 で止めたまま。ポッドごとの量を持つようになったら、その量を渡す
const METER_LEVEL = 0.9;
// 本編 robot_avatar.gd の liquid_material：背中のボトルの水（シアン）と養液（黄緑）。セル調にせず、透ける写実の塗り
const ROBOT_LIQUIDS = {
  SR_CyanLiquid: { color: 0x62dff4, opacity: 0.64, emissive: 0x0a4f61, emissiveIntensity: 0.34, roughness: 0.08 },
  SR_CyanNutrient: { color: 0xa8ef52, opacity: 0.72, emissive: 0x365f12, emissiveIntensity: 0.42, roughness: 0.12 }
};
// 本編 crop_model_3d.gd の WITHERED_TINT：枯れた株は葉の色に掛けて茶色へ寄せる（赤を残して緑と青を強く落とす）
const WITHERED_TINT = srgb(1.0, 0.42, 0.28);

const templates = {};
const live = new Set();
const podStates = new Map();
const plants = new Map();
const pods = new Map();
// デモは状態が変わるたびに世界を作り直す。モデルは作り直さず使い回し、動きを途切れさせない
const robots = new Map();
const KEEP_DETACHED_SECONDS = 1.5;
const lightWorld = new THREE.Vector3();
const parentScale = new THREE.Vector3();
const rootWorld = new THREE.Vector3();
let loading = null;
let isReady = false;

export const ready = () => isReady;
export const stats = { created: 0 };

const glsl = (value) => Number(value).toFixed(4);
const vec3 = (color) => `vec3( ${glsl(color.r)}, ${glsl(color.g)}, ${glsl(color.b)} )`;
const rgb = (values) => `vec3( ${values.map(glsl).join(", ")} )`;
// three.js のトゥーン材質の光の計算（lights_toon_pars_fragment）を、本編 pod_toon.gdshaderinc の light() に置き換える。
// 本編の画面の色（PV の撮影：ポッドの影の面 110,128,152・光の面 251〜255、ロボットの影 111,97,114・光 236,255,249）は、
// 影の色 fill と光（主光＋部屋の明かり）を sRGB の値のまま足して色に掛けたときに合う。線形で足すと光の面が暗く黄ばむ。
// そこで光は sRGB の値（色×強さ）で reflectedLight.directDiffuse に集め、最後に線形へ戻して色に掛ける（TOON_OUTPUT）。
// RE_IndirectDiffuse を定めないので、半球光（環境光）は当たらない（本編の ambient_light_disabled と同じ）。
const TOON_LIGHTS = `varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
// 部屋の明かりを足す量（主光が当たっている割合）。光が何本あっても1回だけ足す
float ugRoomLit = 0.0;
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 lightColor = directLight.color / ${glsl(DEMO_LIGHT_SCALE)};
	float strength = max( lightColor.r, max( lightColor.g, lightColor.b ) );
	if ( strength <= 0.0 ) return;
	// 線形の色×強さを、sRGB の色×強さに直す（いちばん強い色の成分を強さとみなす）
	vec3 light = pow( lightColor / strength, vec3( 1.0 / 2.2 ) ) * strength;
	float ndl = dot( geometryNormal, directLight.direction );
	float lit;
	vec3 warm = vec3( 1.0 );
	if ( strength < ${glsl(TOON.secondaryCutoff)} ) {
		lit = smoothstep( ${glsl(TOON.secondaryThreshold - TOON.edgeSoftness)}, ${glsl(TOON.secondaryThreshold + TOON.edgeSoftness)}, ndl ) * ${glsl(TOON.secondaryGain)};
	} else {
		lit = smoothstep( ${glsl(TOON.threshold - TOON.edgeSoftness)}, ${glsl(TOON.threshold + TOON.edgeSoftness)}, ndl );
		warm = ${rgb(TOON.litTint)};
		ugRoomLit = max( ugRoomLit, lit );
	}
	reflectedLight.directDiffuse += lit * light * warm * ${glsl(TOON.lightGain)};
}
#define RE_Direct RE_Direct_Toon`;
// 集めた光に影の色 fill と部屋の明かりを足し、線形へ戻して色に掛ける。発光（LED・目）はそのまま足す
const TOON_OUTPUT = `vec3 ugRoom = ${rgb(ROOM_LIGHT.color.map((value, index) => value * ROOM_LIGHT.energy * ROOM_LIGHT.reach * TOON.lightGain * TOON.litTint[index]))};
	vec3 ugLight = ${rgb(TOON.fill)} + reflectedLight.directDiffuse + ugRoom * ugRoomLit;
	vec3 outgoingLight = diffuseColor.rgb * pow( ugLight, vec3( 2.2 ) ) + totalEmissiveRadiance;`;

/** 本編のセル調の塗りにする。clone() では onBeforeCompile が写らないので、複製したあとにも呼ぶ */
function withToon(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_toon_pars_fragment>", TOON_LIGHTS)
      .replace("vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;", TOON_OUTPUT);
  };
  material.customProgramCacheKey = () => "ug-pod-toon";
  return material;
}

/** glTF の材質（色・発光）から、本編のセル調の材質を作る（本編 anime_look.gd の toon_material と同じ写し方） */
function toonFrom(source) {
  return withToon(new THREE.MeshToonMaterial({
    name: source.name,
    color: source.color ? source.color.clone() : new THREE.Color(1, 1, 1),
    map: source.map || null,
    emissive: source.emissive ? source.emissive.clone() : new THREE.Color(0, 0, 0),
    emissiveMap: source.emissiveMap || null,
    emissiveIntensity: source.emissiveIntensity ?? 1,
    transparent: Boolean(source.transparent),
    opacity: source.opacity ?? 1,
    side: source.side ?? THREE.FrontSide,
    alphaTest: source.alphaTest || 0
  }));
}

/** ロボットの背中のボトル（本編 robot_avatar.gd の liquid_material） */
function liquidMaterial(source) {
  const look = ROBOT_LIQUIDS[source.name];
  return new THREE.MeshPhysicalMaterial({
    name: source.name,
    color: look.color,
    transparent: true,
    opacity: look.opacity,
    emissive: look.emissive,
    emissiveIntensity: look.emissiveIntensity,
    metalness: 0,
    roughness: look.roughness,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide
  });
}

// レタスは写実の塗りなので、部屋の明かりは本物の光として主光と同じ向きから足す（three.js の光の強さの単位で）
const LEAF_ROOM = srgb(...ROOM_LIGHT.color).multiplyScalar(ROOM_LIGHT.energy * ROOM_LIGHT.reach * DEMO_LIGHT_SCALE);
// 本編 lettuce_growth.gdshader の葉を透ける光（backlight_color × backlight_amount 0.35）。光の裏側の面ほど足す。
// 枯れた株は切る（本編 crop_model_3d.gd：緑の光が残ると枯れた株が生きた株の影のように見える）
const LEAF_BACKLIGHT = srgb(0.55, 0.85, 0.3).multiplyScalar(0.35);
// 本編 farm_world.tscn の環境光（色 0.812,1,0.91・強さ 0.55）。どの向きの面にも同じだけ当たる（デモの半球光は
// 下向きの面がほぼ暗く、葉の裏が黒く沈むので、葉だけこれに置き換える）。three.js の単位にするため π を掛ける
const LEAF_AMBIENT = srgb(0.812, 1.0, 0.91).multiplyScalar(0.55 * Math.PI);
const LEAF_LIGHTS = `#include <lights_physical_pars_fragment>
// 葉を透ける光の強さ（生きた株 1・枯れた株 0）。材質ごとの値にして、枯れた株でも同じプログラムを使う
// （別のプログラムにすると、株が初めて枯れたときに組み立てが走ってかくつく）
uniform float ugBacklight;
void ugLeafLight( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	float ndl = saturate( dot( geometryNormal, directLight.direction ) );
	reflectedLight.directDiffuse += directLight.color / ${glsl(DEMO_LIGHT_SCALE)} * ( 1.0 - ndl ) * ${vec3(LEAF_BACKLIGHT)} * ugBacklight * material.diffuseColor;
}
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	ugLeafLight( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	vec3 lightColor = directLight.color / ${glsl(DEMO_LIGHT_SCALE)};
	if ( max( lightColor.r, max( lightColor.g, lightColor.b ) ) < ${glsl(TOON.secondaryCutoff)} ) return;
	IncidentLight room = directLight;
	room.color = ${vec3(LEAF_ROOM)};
	ugLeafLight( room, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
void RE_IndirectDiffuse_Leaf( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += ${vec3(LEAF_AMBIENT)} * BRDF_Lambert( material.diffuseColor );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Leaf`;

/** 葉の光（部屋の明かり・葉を透ける光・どの向きにも同じ環境光）にする。clone() では onBeforeCompile が写らないので、
 *  複製したあとにも呼ぶ。withered なら葉を透ける光を切る */
function withLeafLight(material, withered = false) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.ugBacklight = { value: withered ? 0 : 1 };
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_physical_pars_fragment>", LEAF_LIGHTS);
  };
  material.customProgramCacheKey = () => "ug-leaf";
  return material;
}

/** レタスの葉：本編 lettuce_growth.gdshader の写実の塗り（色×頂点色・法線・粗さの画像、金属なし、葉の両面、α 0.5 で抜く） */
function leafMaterial(source) {
  return withLeafLight(new THREE.MeshStandardMaterial({
    name: source.name,
    map: source.map || null,
    normalMap: source.normalMap || null,
    normalScale: source.normalScale ? source.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: source.roughnessMap || null,
    roughness: 1,
    metalness: 0,
    vertexColors: Boolean(source.vertexColors),
    side: THREE.DoubleSide,
    alphaTest: 0.5
  }));
}

/** メーターの面（デモの pod.glb は UV が無いので高さで塗る）：底から液面まで本編の液の色、その上は暗いガラス */
function meterMaterial(geometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  // 本編 pod.glb の M_Water は +Z 側、M_youeki は -Z 側の面（デモの GLB では2つとも M_Water の名前になっている）
  const kind = box.min.z + box.max.z > 0 ? "water" : "nutrient";
  const meter = METERS[kind];
  const material = new THREE.MeshBasicMaterial({ name: "M_Meter_" + kind });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vUgLevel;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
	vUgLevel = ( position.y - ${glsl(box.min.y)} ) / ${glsl(Math.max(1e-4, box.max.y - box.min.y))};`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vUgLevel;")
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", `vec3 ugLiquid = mix( ${vec3(meter.deep)}, ${vec3(meter.top)}, clamp( vUgLevel / ${glsl(METER_LEVEL)}, 0.0, 1.0 ) ) * ${glsl(METER_GLOW)};
	vec4 diffuseColor = vec4( vUgLevel <= ${glsl(METER_LEVEL)} ? ugLiquid : ${vec3(METER_GLASS)}, opacity );`);
  };
  material.customProgramCacheKey = () => "ug-meter-" + kind;
  return material;
}

/** 輪郭線：同じ形を裏返して法線方向へ少し太らせる（本編 pod_outline.gdshader と同じ。太さはカメラからの距離に比例） */
function addOutlines(root) {
  const material = new THREE.MeshBasicMaterial({ color: OUTLINE.color, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
	float ugDistance = max( -( modelViewMatrix * vec4( transformed, 1.0 ) ).z, 0.1 );
	transformed += normalize( normal ) * min( ${glsl(OUTLINE.width)} * ugDistance, ${glsl(OUTLINE.maxWidth)} ) / max( length( modelMatrix[ 0 ].xyz ), 0.0001 );`);
  };
  material.customProgramCacheKey = () => "ug-outline";
  const meshes = [];
  root.traverse((node) => { if (node.isMesh) meshes.push(node); });
  meshes.forEach((mesh) => {
    const outline = new THREE.Mesh(mesh.geometry, material);
    outline.userData.isOutline = true;
    outline.userData.sharedAsset = true;
    outline.raycast = () => {};
    mesh.add(outline);
  });
}

function markShared(root) {
  root.traverse((node) => {
    if (node.isMesh) {
      node.userData.sharedAsset = true;
      node.castShadow = false;
      node.receiveShadow = false;
    }
  });
}

/** 材質を convert で作り替える（同じ元の材質は同じ作り替え先を使い回す） */
function convertMaterials(root, convert) {
  const cache = new Map();
  root.traverse((node) => {
    if (!node.isMesh) return;
    const swap = (material) => {
      if (!material) return material;
      if (!cache.has(material)) cache.set(material, convert(material));
      return cache.get(material);
    };
    node.material = Array.isArray(node.material) ? node.material.map(swap) : swap(node.material);
  });
}

/** 足元を原点・高さ height にそろえる（スキンのあるモデルはポーズを付けてから測る） */
function normalize(scene, height, clips = [], poseClip = "") {
  const wrapper = new THREE.Group();
  wrapper.add(scene);
  const pose = clips.find((clip) => clip.name === poseClip);
  if (pose) {
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(pose).play();
    mixer.update(0.01);
  }
  scene.updateMatrixWorld(true);
  scene.traverse((node) => { if (node.isSkinnedMesh) node.computeBoundingBox(); });
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const factor = height ? height / Math.max(1e-4, size.y) : 1;
  scene.scale.multiplyScalar(factor);
  scene.updateMatrixWorld(true);
  scene.traverse((node) => { if (node.isSkinnedMesh) node.computeBoundingBox(); });
  box.setFromObject(scene);
  const center = box.getCenter(new THREE.Vector3());
  scene.position.x -= center.x;
  scene.position.z -= center.z;
  scene.position.y -= box.min.y;
  return wrapper;
}

async function loadTextures(names) {
  const loader = new THREE.TextureLoader();
  const entries = await Promise.all(names.map((name) => loader.loadAsync(MODEL_DIR + name).then((texture) => {
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    return [name, texture];
  })));
  return Object.fromEntries(entries);
}

export function load() {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loading = Promise.all([
    loader.loadAsync(MODEL_DIR + "pod.glb"),
    loader.loadAsync(MODEL_DIR + "lettuce.glb"),
    loader.loadAsync(MODEL_DIR + "support-robot.glb"),
    loadTextures(["pod_anime_albedo.webp", "pod_anime_emission.webp"]).catch(() => ({}))
  ]).then(([pod, lettuce, robot, anime]) => {
    // ポッド：アトラスを使う材質（本体・スポンジ）は本編のアニメ風の画像でセル調（本編 pod_model.gd の ATLAS_MATERIALS。
    // 裏面は描かない）。浮くライトの面は照らさない色（本編はアニメ風のとき unshaded）。本体の発光とライトの面は電源で
    // 変わるので、pod() でポッドごとに複製する
    convertMaterials(pod.scene, (source) => {
      if (source.map) {
        templates.podGlow = source.emissiveIntensity ?? 1;
        templates.podAtlas = withToon(new THREE.MeshToonMaterial({
          name: "M_Pod_Atlas",
          map: anime["pod_anime_albedo.webp"] || source.map,
          emissive: new THREE.Color(1, 1, 1),
          emissiveMap: anime["pod_anime_emission.webp"] || source.emissiveMap || null,
          emissiveIntensity: templates.podGlow
        }));
        return templates.podAtlas;
      }
      if (source.name === "M_Pod_light") {
        templates.lampOn = source.color.clone();
        templates.podLamp = new THREE.MeshBasicMaterial({ name: source.name, color: LAMP_OFF.clone(), side: source.side });
        return templates.podLamp;
      }
      return source;
    });
    // メーターは水と養液で色が違うので、面ごとに作る
    pod.scene.traverse((node) => {
      if (node.isMesh && node.material.name === "M_Water") node.material = meterMaterial(node.geometry);
    });
    templates.pod = normalize(pod.scene, 0);
    templates.pod.scale.setScalar(POD_SCALE);
    addOutlines(templates.pod);
    markShared(templates.pod);
    templates.podClips = new Map(pod.animations.map((clip) => [clip.name, clip]));

    convertMaterials(lettuce.scene, leafMaterial);
    // 原点はもともと株元。形のキー（種の形は地中にある）で箱が広がるので、そろえ直さない
    templates.lettuce = new THREE.Group();
    templates.lettuce.add(lettuce.scene);
    templates.lettuce.scale.setScalar(LETTUCE_SCALE);
    markShared(templates.lettuce);

    // ロボット：全部の材質がセル調の両面（glTF で両面）、線なし。半透明のボトルだけ本編の液体の材質にする
    convertMaterials(robot.scene, (source) => (ROBOT_LIQUIDS[source.name] ? liquidMaterial(source) : toonFrom(source)));
    templates.robot = normalize(robot.scene, ROBOT_HEIGHT, robot.animations, "SR_Idle");
    markShared(templates.robot);
    templates.robotClips = new Map(robot.animations.map((clip) => [clip.name, clip]));
    isReady = true;
    return true;
  }).catch((error) => {
    console.warn("Godot models unavailable; keeping placeholder models", error);
    return false;
  });
  return loading;
}

/** 葉の材質のプログラムを先に組み立てておく（デモは最初は何も植わっていないので、初めて植えた瞬間に組み立てが走って
 *  かくつかないように）。ポッドとロボットは最初から映るので要らない */
export function warmUp(renderer, camera, scene) {
  if (isReady) renderer.compileAsync(templates.lettuce, camera, scene).catch(() => {});
}

function attached(object) {
  let node = object;
  while (node.parent) node = node.parent;
  return node.isScene === true;
}

/** 毎フレーム：ミキサーを進め、世界の作り直しで外れたものは忘れる */
export function update(delta) {
  live.forEach((instance) => {
    if (!attached(instance.root)) {
      instance.detachedFor = (instance.detachedFor || 0) + delta;
      if (instance.detachedFor < KEEP_DETACHED_SECONDS) return;
      live.delete(instance);
      instance.dispose?.();
      if (instance.plantKey && plants.get(instance.plantKey) === instance) plants.delete(instance.plantKey);
      pods.forEach((value, key) => { if (value === instance) pods.delete(key); });
      robots.forEach((value, key) => { if (value === instance) robots.delete(key); });
      return;
    }
    instance.detachedFor = 0;
    instance.mixer?.update(delta);
    instance.tick?.(delta);
  });
}

function resetTransform(object, scale) {
  object.position.set(0, 0, 0);
  object.rotation.set(0, 0, 0);
  object.scale.setScalar(scale);
}

/* ---------------- 栽培ポッド ---------------- */
/** 本編 pod_model.gd の _flicker：起動クリップの中のちらつき（最後の区間だけ滑らかに明るくする） */
function flicker(at) {
  for (let index = FLICKER.length - 1; index >= 0; index -= 1) {
    if (at < FLICKER[index][0]) continue;
    if (index === FLICKER.length - 1) return 1;
    if (index < FLICKER.length - 2) return FLICKER[index][1];
    const next = FLICKER[index + 1];
    return THREE.MathUtils.lerp(FLICKER[index][1], next[1], (at - FLICKER[index][0]) / (next[0] - FLICKER[index][0]));
  }
  return 0;
}

/** 本編 pod_model.gd の _power_state：[ライトの明るさ, LED の明るさ]（どちらも 0〜1）を、今のクリップと位置から決める */
function podPower(action) {
  if (!action) return [0, 0];
  const at = action.time;
  switch (action.getClip().name) {
    case "Pod_Startup": return [flicker(at), THREE.MathUtils.smoothstep(at, 0.05, 0.4)];
    case "Pod_Hover": return [1, 1];
    case "Pod_Shutdown": return [1 - THREE.MathUtils.smoothstep(at, 0, 0.3), 1 - THREE.MathUtils.smoothstep(at, 0.9, 1.4)];
    default: return [0, 0];
  }
}

export function pod({ key, running }) {
  const existing = pods.get(key);
  if (existing) {
    resetTransform(existing.root, POD_SCALE);
    existing.setRunning(running);
    return existing.root;
  }
  stats.created += 1;
  const root = templates.pod.clone(true);
  // 本体の発光とライトの面の色は電源でポッドごとに変わるので、このポッドの材質にする（作るのは最初の1回だけ）
  const atlas = withToon(templates.podAtlas.clone());
  const lamp = templates.podLamp.clone();
  root.traverse((node) => {
    if (node.material === templates.podAtlas) node.material = atlas;
    else if (node.material === templates.podLamp) node.material = lamp;
  });
  const mixer = new THREE.AnimationMixer(root);
  const clip = (name) => {
    const source = templates.podClips.get(name);
    return source ? mixer.clipAction(source) : null;
  };
  // 今流しているクリップ（電源の明るさはこれの位置から読む）
  let current = null;
  const steady = (name, loop) => {
    const action = clip(name);
    current = action;
    if (!action) return;
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    if (loop) action.time = Math.random() * action.getClip().duration;
    else action.time = action.getClip().duration;
    action.play();
  };
  let pending = null;
  mixer.addEventListener("finished", (event) => {
    if (!pending || event.action !== pending.action) return;
    const { next } = pending;
    pending = null;
    mixer.stopAllAction();
    steady(next ? "Pod_Hover" : "Pod_Off", next);
  });
  const transitionTo = (next) => {
    const transition = clip(next ? "Pod_Startup" : "Pod_Shutdown");
    if (!transition) {
      mixer.stopAllAction();
      steady(next ? "Pod_Hover" : "Pod_Off", next);
      return;
    }
    mixer.stopAllAction();
    transition.reset();
    transition.setLoop(THREE.LoopOnce, 1);
    transition.clampWhenFinished = true;
    transition.play();
    current = transition;
    pending = { action: transition, next };
  };
  const previous = podStates.get(key);
  podStates.set(key, running);
  if (previous === undefined || previous === running) steady(running ? "Pod_Hover" : "Pod_Off", running);
  else transitionTo(running);
  const light = root.getObjectByName("hoverLight");
  // 最後に材質へ書いた明るさ。変わったときだけ書く（止まっているポッドは何もしない。本編の last_power と同じ）
  let shownGlow = -1;
  let shownLed = -1;
  const instance = {
    root,
    mixer,
    running,
    cropHeight: 0,
    setRunning(next) {
      podStates.set(key, next);
      if (next === instance.running) return;
      instance.running = next;
      transitionTo(next);
    },
    tick() {
      const [glow, led] = podPower(current);
      if (glow !== shownGlow) {
        shownGlow = glow;
        lamp.color.lerpColors(LAMP_OFF, templates.lampOn, glow);
      }
      if (led !== shownLed) {
        shownLed = led;
        atlas.emissiveIntensity = templates.podGlow * THREE.MathUtils.lerp(STANDBY_GLOW, 1, led);
      }
      // 本編 pod_model.gd：浮いている間、ライトは作物のてっぺん＋8 cm まで持ち上がる
      if (!light || !instance.running || instance.cropHeight <= 0) return;
      root.getWorldPosition(rootWorld);
      const minimum = rootWorld.y + (POD_DECK - 0.03) + instance.cropHeight + 0.08;
      light.getWorldPosition(lightWorld);
      const deficit = minimum - lightWorld.y;
      if (deficit > 0) {
        light.parent.getWorldScale(parentScale);
        light.position.y += deficit / Math.max(1e-4, parentScale.y);
      }
    },
    dispose() {
      atlas.dispose();
      lamp.dispose();
    }
  };
  // 最初の絵から電源に合った明るさにする（作った直後は複製元の全点灯のまま）
  instance.tick();
  live.add(instance);
  pods.set(key, instance);
  root.userData.godotModel = "pod";
  return root;
}

/* ---------------- レタス ---------------- */
function applyGrowth(meshes, growth) {
  const day = THREE.MathUtils.clamp(growth, 0, 1) * STAGE_DAYS[STAGE_DAYS.length - 1];
  let segment = STAGE_DAYS.length - 2;
  for (let index = 0; index < STAGE_DAYS.length - 1; index += 1) {
    if (day >= STAGE_DAYS[index] && day <= STAGE_DAYS[index + 1]) {
      segment = index;
      break;
    }
  }
  const weight = (day - STAGE_DAYS[segment]) / Math.max(1e-4, STAGE_DAYS[segment + 1] - STAGE_DAYS[segment]);
  meshes.forEach((mesh) => {
    const influences = mesh.morphTargetInfluences;
    const dictionary = mesh.morphTargetDictionary;
    if (!influences || !dictionary) return;
    influences.fill(0);
    const from = dictionary[`Day${String(STAGE_DAYS[segment]).padStart(2, "0")}`];
    const to = dictionary[`Day${String(STAGE_DAYS[segment + 1]).padStart(2, "0")}`];
    if (from !== undefined) influences[from] = 1 - weight;
    if (to !== undefined) influences[to] = weight;
  });
}

export function lettuce({ key, plantId = "", podKey = null, growth = 0, dead = false }) {
  const existing = key ? plants.get(key) : null;
  if (existing && existing.plantId === plantId && existing.dead === dead) {
    resetTransform(existing.root, LETTUCE_SCALE);
    existing.setGrowth(growth);
    return existing.root;
  }
  stats.created += 1;
  const root = templates.lettuce.clone(true);
  const meshes = [];
  root.traverse((node) => {
    if (node.isMesh && !node.userData.isOutline && node.morphTargetInfluences) meshes.push(node);
  });
  root.traverse((node) => {
    if (node.userData.isOutline && node.parent?.morphTargetInfluences) node.morphTargetInfluences = node.parent.morphTargetInfluences;
  });
  if (dead) {
    meshes.forEach((mesh) => {
      mesh.material = withLeafLight(mesh.material.clone(), true);
      mesh.material.color.copy(WITHERED_TINT);
    });
  }
  const instance = {
    root,
    plantKey: key,
    plantId,
    dead,
    growth: -1,
    target: growth,
    setGrowth(value) { instance.target = value; },
    tick(delta) {
      // 成長は滑らかに追いかける（スナップショットは 0.18 秒ごと）
      const next = instance.growth < 0 ? instance.target : instance.growth + (instance.target - instance.growth) * Math.min(1, delta * 6);
      if (Math.abs(next - instance.growth) > 1e-4) {
        instance.growth = next;
        applyGrowth(meshes, next);
      }
      const pod = podKey !== null ? pods.get(podKey) : null;
      if (pod) pod.cropHeight = lettuceHeight(instance.growth);
    },
    dispose() {
      // 枯れた株だけ材質を複製している
      if (dead) meshes.forEach((mesh) => mesh.material.dispose());
    }
  };
  instance.tick(1);
  live.add(instance);
  if (key) plants.set(key, instance);
  root.userData.godotModel = "lettuce";
  return root;
}

export const lettuceHeight = (growth) => 0.03 + Math.pow(THREE.MathUtils.clamp(growth, 0, 1), 0.9) * 0.13 * LETTUCE_SCALE;

/** スナップショットの成長を、今あるレタスへ渡す */
export function syncPlants(next, keyFor) {
  if (!isReady || !plants.size) return;
  next?.bases?.forEach((base) => base.shelves.forEach((unit) => unit.slots.forEach((plant, slotIndex) => {
    if (!plant) return;
    const instance = plants.get(keyFor(base.id, unit.id, slotIndex));
    if (instance) instance.setGrowth(plant.ready ? 1 : Number(plant.growth) || 0);
  })));
}

/* ---------------- サポートロボット ---------------- */
export function robot({ key = "" } = {}) {
  const existing = key ? robots.get(key) : null;
  if (existing) {
    resetTransform(existing.root, 1);
    return existing.root;
  }
  stats.created += 1;
  const root = cloneSkinned(templates.robot);
  const mixer = new THREE.AnimationMixer(root);
  let current = null;
  let currentMotion = "";
  const setMotion = (motion) => {
    if (motion === currentMotion) return;
    currentMotion = motion;
    const source = templates.robotClips.get(ROBOT_CLIPS[motion] || ROBOT_CLIPS.idle);
    if (!source) return;
    const action = mixer.clipAction(source);
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    // 複数のロボットが同じ動きにそろわないよう、開始位置をずらす
    action.time = Math.random() * source.duration;
    action.enabled = true;
    action.play();
    if (current && current !== action) current.crossFadeTo(action, 0.3, false);
    current = action;
  };
  setMotion("idle");
  const instance = { root, mixer };
  live.add(instance);
  if (key) robots.set(key, instance);
  root.userData.godot = { setMotion };
  root.userData.godotModel = "robot";
  return root;
}
