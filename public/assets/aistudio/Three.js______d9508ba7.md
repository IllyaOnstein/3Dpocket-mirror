# Three.js 优化清单

一份照着改代码用的可勾选清单。按优先级从 P0 到 P5 排列，先做收益高、改动小的，再做结构性的。

## 使用说明

- [ ] 按顺序做：先测量，再从 P0 开始，不要跳过测量直接改
- [ ] 每改完一项，重新测一次 `renderer.info` 和 FPS，确认真的有收益再继续
- [ ] 同一类问题只选一种方案，不要把 InstancedMesh、合并、BatchedMesh 叠在同一批物体上
- [ ] 静态场景和动态场景策略不同，先判断你的场景哪部分是静态的
- [ ] 本清单适用于原生 Three.js，React Three Fiber（R3F）单独标注了对应写法

---

## 先测量再优化

不要凭感觉优化。先量出到底是 draw call 高、三角形多，还是像素填充、灯光阴影拖慢的。

- [ ] 打印当前渲染信息，记录优化前的基线

```js
console.log(renderer.info.render)
// calls: draw call 数量
// triangles: 三角形总数
// points / lines: 点和线数量
console.log(renderer.info.memory)
// geometries / textures: 当前占用的几何体和纹理数量
```

- [ ] 用 Chrome Performance 面板录制 5-10 秒，确认瓶颈在 CPU 还是 GPU
- [ ] CPU 高：重点看 draw call、场景遍历、每帧分配对象
- [ ] GPU 高：重点看像素比、分辨率、灯光阴影、材质复杂度、三角形数量
- [ ] 用 `renderer.info.render.calls` 判断：几百以内通常没问题，上千就要合并或实例化

> 实测参照：有案例把 326 个物体从约 500 draw calls 降到 30，CPU 从 6-8ms 降到 2-3ms。先看你的数字离这个量级有多远，再决定投入多少时间优化。

- [ ] 记录优化前后的对比：FPS、draw calls、triangles、单帧 CPU 时间，四项一起记

---

## P0 一行见效

改动最小、收益最大的一组，先全部检查一遍。

### 限制像素比

- [ ] 限制 `pixelRatio`，不要直接用设备原始值

```js
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
```

Retina 屏幕 `devicePixelRatio` 可能是 3，不限制等于多渲染数倍像素，这是最常见的一行优化。移动端可考虑限制到 1.5。

### 按需渲染

- [ ] 静态场景改成按需渲染，没有变化时不要调用 `renderer.render()`
- [ ] 原生写法：只在相机移动、动画播放、数据变化时渲染
- [ ] R3F 写法：

```jsx
<Canvas frameloop="demand">
```

配合 `invalidate()` 在需要时触发一帧：

```js
import { useThree } from '@react-three/fiber'

const invalidate = useThree((state) => state.invalidate)
// 状态变化后调用
invalidate()
```

### 抗锯齿与渲染器设置

- [ ] 已限制像素比到 2 时，评估是否还需要 `antialias: true`，高像素比下关掉抗锯齿肉眼差别很小
- [ ] 不需要模板缓冲时关掉：`stencil: false`
- [ ] 不需要深度缓冲的简单场景评估 `depth: false`，大多数 3D 场景需要深度，不要乱关

```js
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  stencil: false,
  powerPreference: 'high-performance'
})
```

### 阴影只开必要的

- [ ] 默认关掉阴影，需要时再开，不要全场景开

```js
renderer.shadowMap.enabled = false
// 需要阴影时再打开，并选更便宜的类型
renderer.shadowMap.type = THREE.PCFShadowMap
```

### 正确处理 resize

- [ ] 窗口大小变化时同步更新相机和渲染器，并重新应用像素比限制

```js
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
})
```

---

## P1 减少 Draw Call

每个 mesh 默认就是一次 draw call。物体一多，CPU 就耗在提交 draw call 上。目标是几百以内，最好更低。

### 重复物体用 InstancedMesh

- [ ] 同一几何 + 同一材质、重复出现很多次的物体，改用 `InstancedMesh`
- [ ] 适合：树、石头、子弹、粒子状物体、建筑构件等完全相同的模型克隆

```js
const count = 1000
const mesh = new THREE.InstancedMesh(geometry, material, count)
const dummy = new THREE.Object3D()

for (let i = 0; i < count; i++) {
  dummy.position.set(Math.random() * 100 - 50, 0, Math.random() * 100 - 50)
  dummy.updateMatrix()
  mesh.setMatrixAt(i, dummy.matrix)
}
mesh.instanceMatrix.needsUpdate = true
scene.add(mesh)
```

10000 个相同物体用这种写法也只需要 1 次 draw call。

- [ ] 实例不需要单独被射线频繁拾取、或需要频繁单独改材质时，不适合用 InstancedMesh，改考虑 BatchedMesh

### 不同几何同材质用 BatchedMesh

- [ ] 几何不同、材质相同、数量较多时，用 `BatchedMesh`（r159+）
- [ ] 适合：种类多但共用一个材质的静态或半静态物体合批

```js
// r159+ 可用
const batched = new THREE.BatchedMesh(maxCount, maxVertexCount, maxIndexCount, material)
const geometryId = batched.addGeometry(geometry)
batched.setMatrixAt(geometryId, matrix)
scene.add(batched)
```

使用前确认你的 Three.js 版本在 r159 及以上，低版本没有这个类。

### 静态物体合并几何

- [ ] 完全静态、不再单独移动的物体，用 `mergeGeometries` 合并成一个 mesh
- [ ] 合并前确保几何属性一致（都有 position / normal / uv），不一致会合并失败

```js
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const merged = mergeGeometries([geo1, geo2, geo3])
const mesh = new THREE.Mesh(merged, material)
scene.add(mesh)
```

- [ ] 合并后注意：整个合并体共用一个包围盒，视锥剔除会变成整体剔除，大场景要分块合并，不要把全场合成一个

### 共享几何与材质

- [ ] 相同模型不要每个都 `new` 一份几何和材质，复用同一个实例

```js
const sharedGeometry = new THREE.BoxGeometry(1, 1, 1)
const sharedMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff })

for (let i = 0; i < 100; i++) {
  const mesh = new THREE.Mesh(sharedGeometry, sharedMaterial)
  scene.add(mesh)
}
```

- [ ] 检查是否有循环里新建材质、每个 mesh 克隆材质的情况，改成共享

### 纹理图集

- [ ] 多张小纹理合并成一张图集（texture atlas），减少纹理切换和材质数量
- [ ] 合并图集后用 uv 偏移区分不同区域，或使用图集工具打包后再加载
- [ ] 图集适合 UI 元素、道具图标、植被叶片等小纹理多的场景

---

## P2 几何与 LOD

### 远近用不同精度：THREE.LOD

- [ ] 远处看不清细节的物体，用 `THREE.LOD` 按距离切换高低模
- [ ] 适合：大场景、开放世界、远处建筑和植被

```js
const lod = new THREE.LOD()
lod.addLevel(highDetailMesh, 0)
lod.addLevel(mediumDetailMesh, 50)
lod.addLevel(lowDetailMesh, 100)
scene.add(lod)
// 渲染循环中，或相机移动后
lod.update(camera)
```

- [ ] R3F 中可用 drei 的 `<Detailed>` 组件实现同样的分级切换

### 视锥剔除不要被合并破坏

- [ ] 确认物体的 `frustumCulled` 没有被误关，默认开启是对的

```js
mesh.frustumCulled = true // 默认值，不要无故改成 false
```

- [ ] 合并几何时按区域分块合并，每块单独一个 mesh，镜头外的块才能被剔除
- [ ] 动态物体包围球不准导致误剔除时，再手动计算包围球

```js
geometry.computeBoundingSphere()
```

### 降低面数

- [ ] 检查 `renderer.info.render.triangles`，找出面数最高的几个模型优先处理
- [ ] 导出模型时就降面，不要指望运行时降面
- [ ] 圆柱、球体等程序化几何降低分段数，远处物体尤其要降

```js
// 分段数按实际需要给，不要用过高的默认值
const sphere = new THREE.SphereGeometry(1, 32, 16)
```

### 静态物体关掉矩阵自动更新

- [ ] 位置固定后不再移动的物体，关掉自动矩阵更新

```js
mesh.matrixAutoUpdate = false
mesh.updateMatrix() // 关掉后手动更新一次
```

物体很多时，这一关能省下每帧的矩阵重算开销。

---

## P3 纹理与资源

### 纹理压缩与格式

- [ ] 纹理优先用 KTX2（Basis）压缩格式，显存占用远低于 PNG / JPG 直接上传
- [ ] 不支持 KTX2 时，照片类纹理用 WebP 替代 PNG / JPG，体积更小
- [ ] 纹理尺寸用 2 的幂次（512、1024、2048），并按实际显示大小给，不要原图 4K 直接贴小物体
- [ ] 不需要 mipmap 的纹理关掉 `generateMipmaps`，需要时保留以减少远处闪烁

```js
texture.colorSpace = THREE.SRGBColorSpace
texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
```

`anisotropy` 按需设置，最大值更清晰但更耗性能，移动端给低值。

### 模型格式与压缩

- [ ] 模型统一用 GLB（glTF 二进制），不要用 OBJ / FBX 直接上线
- [ ] 用 glTF-Pipeline 或同类工具压缩，体积可减少 50% 以上
- [ ] 几何压缩二选一：Draco 或 meshopt，项目内统一一种，不要混用

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'

const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath('/draco/')
const loader = new GLTFLoader()
loader.setDRACOLoader(dracoLoader)
```

- [ ] meshopt 方案对应使用 `MeshoptDecoder`，与 Draco 不要同时接入

### 用完就释放：dispose

- [ ] 移除物体时同时释放几何、材质和纹理，只 `scene.remove()` 不释放显存
- [ ] 页面切换、关卡切换、弹窗关闭时检查是否有未释放的资源

```js
function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose()
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      materials.forEach((material) => {
        for (const key in material) {
          const value = material[key]
          if (value && value.isTexture) value.dispose()
        }
        material.dispose()
      })
    }
  })
}
```

详细成对写法见 P5。

---

## P4 灯光、阴影与材质

- [ ] 实时灯光数量控制在最少，每多一盏灯，所有受影响材质的着色成本都上升
- [ ] 静态场景用烘焙光照贴图（lightmap）或环境光贴图替代多盏实时灯
- [ ] 用一盏环境光 / 半球光打底，方向光只留 1 盏主力光

```js
const ambient = new THREE.AmbientLight(0xffffff, 0.6)
scene.add(ambient)

const directional = new THREE.DirectionalLight(0xffffff, 1.5)
directional.castShadow = true
scene.add(directional)
```

- [ ] 阴影只给需要投射的主力光开 `castShadow`，其他灯不开
- [ ] 缩小阴影相机范围到实际需要区域，范围越小阴影越清晰也越便宜
- [ ] 阴影贴图分辨率按需给：1024 够用就不要给 2048 或 4096

```js
directional.shadow.mapSize.set(1024, 1024)
directional.shadow.camera.left = -20
directional.shadow.camera.right = 20
directional.shadow.camera.top = 20
directional.shadow.camera.bottom = -20
```

- [ ] 物体按需设置 `castShadow` / `receiveShadow`，小道具、远处物体不投射阴影
- [ ] 材质能用便宜的就不用贵的：不需要光照反应用 `MeshBasicMaterial`，需要基础光照用 `MeshLambertMaterial`，`MeshStandardMaterial` / `MeshPhysicalMaterial` 只给主视觉物体
- [ ] 透明物体尽量少用，透明排序和混合成本高，能用不透明贴图镂空（`alphaTest`）就不用真透明

```js
const material = new THREE.MeshStandardMaterial({
  map: texture,
  transparent: false,
  alphaTest: 0.5
})
```

- [ ] 相同材质复用同一个实例，不要每个 mesh 克隆一份材质，克隆会增加程序切换和 uniform 上传

---

## P5 渲染循环与内存

### 循环里零分配

- [ ] 渲染循环里不要 `new THREE.Vector3()`、`new THREE.Object3D()` 等新建对象，提前在循环外创建临时变量复用
- [ ] 循环里不要新建数组、不要用产生新对象的写法，避免每帧触发 GC

```js
// 循环外创建一次
const tempVector = new THREE.Vector3()
const tempMatrix = new THREE.Matrix4()

function animate() {
  requestAnimationFrame(animate)
  // 循环内只复用，不新建
  tempVector.set(x, y, z)
  object.position.copy(tempVector)
  renderer.render(scene, camera)
}
```

### 对象池

- [ ] 频繁创建销毁的物体（子弹、粒子、特效、飘字）用对象池复用，不要反复创建和销毁
- [ ] 对象池里的物体隐藏时用 `visible = false`，不要从场景反复增删大对象

```js
const pool = []

function getFromPool() {
  const item = pool.find((obj) => !obj.visible)
  if (item) {
    item.visible = true
    return item
  }
  return null
}

function returnToPool(item) {
  item.visible = false
}
```

### 成对 dispose

- [ ] 创建和释放成对出现：加进场景时创建，移出场景时释放，不要只加不放

```js
// 创建
const geometry = new THREE.BoxGeometry(1, 1, 1)
const material = new THREE.MeshStandardMaterial({ color: 0xff0000 })
const mesh = new THREE.Mesh(geometry, material)
scene.add(mesh)

// 移除时成对释放
scene.remove(mesh)
geometry.dispose()
material.dispose()
// 材质带纹理时，纹理也要单独释放
if (material.map) material.map.dispose()
```

- [ ] 监听组件卸载 / 页面离开事件，在卸载时统一释放本页创建的所有几何、材质、纹理和渲染目标
- [ ] 用 `renderer.info.memory` 前后对比，确认反复进出页面后 geometries / textures 数量能回落，没有持续上涨

---

## 选型决策表

先看物体特征，再选方案，不要凭习惯全用一种。

| 方案 | 适合场景 | Draw Call | 注意事项 |
| --- | --- | ---: | --- |
| InstancedMesh | 大量相同几何 + 相同材质 | 1 次 | 单个实例不能换材质 |
| BatchedMesh | 不同几何 + 相同材质，r159+ | 1 次 | 需预估最大数量和顶点数 |
| mergeGeometries | 静态物体合并，不再单独动 | 合并为 1 个 | 合并后整体剔除，需分块 |
| THREE.LOD | 同一物体远近精度不同 | 按当前层级 | 需准备多套精度的模型 |

补充判断：

- [ ] 物体完全相同且数量大 → 优先 InstancedMesh
- [ ] 物体种类多但材质相同 → 优先 BatchedMesh
- [ ] 物体静态且永不单独移动 → 用 mergeGeometries 合并
- [ ] 物体远近变化大、面数高 → 加 THREE.LOD
- [ ] 物体需要单独拾取、单独动画、单独换材质 → 保留独立 mesh，不要强行合批

---

## 移动端简表

- [ ] `setPixelRatio` 限制到 1.5 以内，高端机型再评估放到 2
- [ ] 阴影贴图不超过 1024，非主力场景直接关阴影
- [ ] 单场景三角形总量控制更严，远处物体强制用低模或 LOD 最低层
- [ ] 纹理优先 KTX2，尺寸不超过 1024 的小纹理不要给 2048
- [ ] 实时灯光不超过 2-3 盏，能烘焙就烘焙
- [ ] 避免后处理全屏特效，必须用时降低后处理分辨率
- [ ] 在真机上测，不要只看桌面模拟器，真机 GPU 和散热差距很大

---

## FPS 低排查流程

按顺序排查，每一步确认完再走下一步。

- [ ] 第 1 步：看 `renderer.info.render.calls`，过高先做 P1 减少 Draw Call
- [ ] 第 2 步：看 `renderer.info.render.triangles`，过高做 P2 降面数和 LOD
- [ ] 第 3 步：把 `pixelRatio` 临时改成 1 测试，FPS 明显回升说明是像素填充瓶颈，回到 P0 处理
- [ ] 第 4 步：临时关掉所有阴影测试，FPS 明显回升说明阴影太贵，回到 P4 缩小阴影范围和分辨率
- [ ] 第 5 步：临时隐藏一半灯光测试，FPS 明显回升说明灯光太多，回到 P4 改烘焙或减灯
- [ ] 第 6 步：Chrome Performance 看单帧脚本时间，耗时在渲染循环里就查 P5 的循环分配和对象创建
- [ ] 第 7 步：反复进出页面看 `renderer.info.memory` 是否持续上涨，上涨就是没 dispose，回到 P3 / P5
- [ ] 第 8 步：以上都正常但仍卡，检查纹理尺寸、后处理、透明物体数量和过大的画布尺寸

---

## 交付前自检清单

- [ ] `setPixelRatio(Math.min(window.devicePixelRatio, 2))` 已设置，移动端另行限制
- [ ] 静态场景已改按需渲染，R3F 已用 `frameloop="demand"` 或确认需要持续渲染的理由
- [ ] `renderer.info.render.calls` 在目标范围内，没有无故上千
- [ ] 重复物体已用 InstancedMesh，不同几何同材质已评估 BatchedMesh
- [ ] 静态物体已合并或分块合并，视锥剔除没有被大合并体破坏
- [ ] 高面数模型已有 LOD 或降面版本
- [ ] 静态物体已设置 `matrixAutoUpdate = false` 并手动更新过一次
- [ ] 模型为 GLB，纹理为 KTX2 / WebP 或有明确不用压缩格式的理由
- [ ] 移除物体和页面卸载时已成对 dispose 几何、材质、纹理
- [ ] 实时灯光和阴影数量在预算内，阴影范围和分辨率没有过大
- [ ] 渲染循环内没有新建对象，频繁创建销毁的物体已用对象池
- [ ] resize 处理正确，真机和目标设备上实测过 FPS

---

## 参考来源

核心教程：

- [Three.js Performance Optimization: 7 Fixes for Low FPS](https://www.hontran.dev/blog/three-js-performance-optimization)
- [Optimizing Three.js: Draw Calls, Instancing & Batching](https://bersus.io/insights/creative-dev/threejs-optimizing-instancing-and-batching/)
- [100 Three.js Tips That Actually Improve Performance](https://www.utsubo.com/blog/threejs-best-practices-100-tips)
- [Three.js Performance: Instancing, LOD, and Draw Call Batching](https://aetumi.app/news/threejs-performance-instancing-lod/)
- [Scaling performance - React Three Fiber](https://r3f.docs.pmnd.rs/advanced/scaling-performance)

中文补充：

- [WebGL+Three.js 入门与实战 - 腾讯云](https://cloud.tencent.com/developer/article/2563310)
