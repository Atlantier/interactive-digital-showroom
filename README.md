<div align="center">

# NODE/01

**3D & PHYSICS INTERACTIVE DIGITAL SHOWROOM**

一个融合 Apple 发布会级空间叙事、NVIDIA 工程可视化语汇与实时程序化物理的个人数字展厅。项目将 WebGL 粒子、三层架构演出、Bento 数据界面、Verlet 工牌与 FABRIK 机械生物压缩进同一个沉浸式运行时。

[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=030507)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js + R3F](https://img.shields.io/badge/Three.js-R186%20%2B%20R3F-black?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![Framer Motion](https://img.shields.io/badge/Framer_Motion-14-e64cf4?style=flat-square&logo=framer&logoColor=white)](https://motion.dev/)
[![Web Audio API](https://img.shields.io/badge/Web_Audio-API-f2b35e?style=flat-square&logo=web-audio-api&logoColor=030507)](https://developer.mozilla.org/docs/Web/API/Web_Audio_API)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)

```text
SYSTEM STATUS  // ONLINE
RENDER PIPELINE // R3F + WEBGL
INPUT CHANNELS  // POINTER + TOUCH + KEYBOARD
DEPLOY TARGET   // GITHUB PAGES
```

</div>

---

## 系统拓扑

```mermaid
flowchart TB
    INPUT["Pointer / Touch / Keyboard / Device Viewport"]
    STORE["Zustand Store<br/>Reactive UI State + Mutable Transient State"]
    LENIS["Lenis RAF<br/>Inertial Scroll"]
    PALETTE["Command Palette<br/>Cmd/Ctrl + K"]
    TELEMETRY["Performance Telemetry<br/>FPS / Particles / Passes / Heap"]
    SOUND["SoundEngine<br/>Web Audio Synthesis"]

    subgraph DOM [DOM Runtime]
        NAV["Navigation + HUD"]
        BENTO["Bento Grid + Terminal"]
        PHYSICS["Verlet Lanyard + FABRIK Creature"]
    end

    subgraph GPU [WebGL Runtime]
        SCENE["Fullscreen SceneCanvas"]
        FLOW["FlowFieldParticles<br/>Curl Noise + Warp"]
        ARCH["ScrollArchitecture3D<br/>Three-Layer Core"]
    end

    INPUT --> STORE
    INPUT --> LENIS
    INPUT --> PALETTE
    STORE --> LENIS
    STORE --> PHYSICS
    STORE --> SCENE
    STORE --> SOUND

    LENIS --> FLOW
    LENIS --> ARCH
    LENIS --> BENTO

    PALETTE --> NAV
    PALETTE --> PHYSICS
    PALETTE --> STORE

    PHYSICS --> TELEMETRY
    SCENE --> TELEMETRY
    TELEMETRY --> STORE

    SCENE --> FLOW
    SOUND --> NAV
```

### 渲染生命周期

```mermaid
stateDiagram-v2
    [*] --> Visible
    Visible: Normal motion draws continuously
    Visible --> Demand: Reduced motion preference
    Demand: Draw on pointer, scroll progress or resize
    Demand --> Visible: Standard motion preference
    Visible --> Offscreen: IntersectionObserver leaves viewport
    Demand --> Offscreen: View leaves viewport or is covered
    Offscreen: Canvas paused / RAF paused
    Offscreen --> Visible: re-enter viewport
    Visible --> Medium: 2s average below 45 FPS
    Medium: DPR 1 / half particles / 2 post passes
```

## 技术栈

| Layer | Engineering |
| --- | --- |
| UI | React 19, TypeScript 7, Tailwind CSS 4 |
| 3D | Three.js, React Three Fiber, Drei, postprocessing |
| Motion | Framer Motion, Lenis |
| State | Zustand reactive state + non-reactive mutable transient snapshot |
| Audio | Web Audio API: oscillators, noise buffers, filters, compressor, analyser |
| Physics | Hand-written Verlet, OBB collision, FABRIK IK, procedural gait |
| Browser Translation | translation-resilience DOM re-adoption + root render recovery |
| Delivery | Vite, GitHub Actions, GitHub Pages |

## 核心能力

- 8000 粒子的 Curl Noise 流场，medium tier 自动降级至 4000。
- 鼠标射线平面斥力、欠阻尼弹簧回归与滚动速度驱动的 Warp Speed 拉伸。
- 300vh Sticky 三层 AI 架构叙事、滚动拆解、相机轨迹与可点击 HUD。
- Verlet 工牌、12 轮约束松弛、OBB 碰撞、可断裂挂绳与一键重铸。
- FABRIK 六轴机械臂、固定长度枪口激光、12 节点柔性躯干和对角线 Trot 四足步态。
- 程序化合成音效、实时五频段频谱与 Web Audio 动态压缩。
- `AnalyserNode` 音频包络驱动的星尘、极光、体积光与架构呼吸响应。
- 8 座光学与计算架构展台在橱窗阶段使用合成层轻量循环预览，不创建 WebGL；进入暗房时仅按需挂载当前展品的一个 Canvas / View，关闭后立即卸载并释放上下文。
- 类型安全的 English / 中文双语系统，默认英文，支持本地持久化、动态页面元数据与全站文案切换。
- `Cmd/Ctrl + K` 模糊命令面板、主题切换、重力环境与简历 JSON 导出。
- 全站强调色、VFX 光谱预设与重力环境会写入本地偏好，刷新后自动恢复；音频开关不持久化。
- 视口休眠、自适应画质、4K 首帧降级和 `Shift + D` 性能遥测。
- 浏览器整页翻译兼容：自动修复翻译器替换 React 文本节点造成的 DOM 位移，并提供根级错误恢复界面，避免黑屏。
- 全站区块导航统一写入 hash 并保留查询参数；刷新、分享深链接以及浏览器前进/后退都能恢复对应区块，普通滚动只更新导航高亮而不污染历史记录。
- `prefers-reduced-motion: reduce` 会关闭首页色差与噪声后期效果，静止呈现非必要的环境 Shader 动画，关闭吊牌风场；机械生物在用户操作后短时运行，再停止计算，并让自动光学巡礼默认停在第 1 站，等待用户主动继续。
- 展馆状态按 UI、展品参数、音频、神经网络与 GPU 五个 Zustand slice 分离，并提供对应领域 Hook；巡礼跨域更新仍保持一次原子提交，结束清理统一由 `resetTourSession()` 完成。

### 电影级光效系统

1. **3D 旋度星尘尾迹**：Curl Noise 粒子流、鼠标射线斥力、Warp Speed 拉伸与多层光带。
2. **丁达尔体积光与焦散**：动态光束、体积尘埃、程序化地面焦散与棱镜色散。
3. **Bento 双彗星流光与萤火**：双层环绕流光、卡片粒子池、数据脉冲路径与音频响应。
4. **物理碰撞切向火花与分形电弧**：速度拉伸金属火花、二次弹跳分裂、绳索断裂分形电弧与灼烧等离子。
5. **电影级动态色散与数字极光**：五阶 fBm 极光、mipmap Bloom、动态色差、暗角、胶片颗粒与三套 VFX 光谱预设。

### Optical & Computing Sandbox Gallery（八大交互式光学与硬核算法发光沙盘）

- 8 个独立展品覆盖色散与焦散、光路递归、粒子形变、反应堆场景、音频频谱、神经网络与 GPU 计算流程的交互演示。
- 1. **色散棱镜焦散（Prism Caustics）**：旋转晶体折射白光，实时生成 RGB 色散扇、曲面接收屏、伏罗诺伊焦散和可拖拽发射器；越过临界角后会进入全内反射路径。
- 2. **全息激光扫描（Laser Scan Hologram）**：四轴扫描门架驱动全息切片，可在陀螺核心、赛博头骨与涡轮转子之间切换，并通过点击触发故障重构。
- 3. **万级粒子流形凝聚（Particle Morph）**：完整画质 20,000 个、流畅画质 10,000 个 GPU 粒子在莫比乌斯环、双螺旋、三叶结、斐波那契球和晶圆城市之间连续形变，支持引力吸积与超新星冲击反馈。
- 4. **托卡马克聚变电弧核心（Plasma Reactor）**：三轴万向节磁环、分形电弧与六边形力场护盾共同构成聚变核心；点击护盾产生球面蜂窝涟漪，临界超频会释放等离子冲击波。
- 聚变反应堆的核心、日冕、护盾与冲击波 GLSL 已集中到 `src/shaders/plasmaReactor.ts`，共享 fBm 噪声只保留一份实现。
- 5. **递归光线追踪迷宫（Ray Bounce Maze）**：双平面镜、50/50 分束立方、色散棱镜与三座量子接收靶组成可拖拽光学沙盘，10 层递归求解器实时生成体积光束、分束树和锁定功率。
- 6. **声光律动频谱舞台（Audio Spectrum Stage）**：内置五声音阶琶音器与 `AnalyserNode`，以 256 根实例化光子柱、环形日冕频谱和 3D 瀑布地形响应音频，并提供八枚交互光琴键。
- 7. **3D 神经网络脉冲与反向传播沙盘（Neural Pulse Transformer）**：五层 Transformer 拓扑、600 颗贝塞尔突触光子和多头注意力光束支持正向推理、反向梯度波与单神经元隔离检视。
- 8. **GPU Tensor/RT Core 算力矩阵（GPU Compute Matrix）**：512 体素 GEMM 魔方、HBM/NVLink 流光总线、实时热力光谱、CUDA Warp 展开与 15 节点 BVH 光线遍历共同展示张量计算和光追加速管线。
- GPU 算力矩阵的 tensor/heat GLSL 已迁入 `src/shaders/gpuComputeMatrix.ts`，张量网格、总线粒子、BVH 与扫描几何构建器集中到 `gpuComputeMatrixModel.ts`。
- 光线弹射迷宫使用最大 10 层的 CPU 递归求解器，以实例化体积光柱、流动光子脉冲和星芒反馈实时重构整棵光路树；靶心锁定会换算实时接收功率并触发庆贺粒子，三套拓扑可在 0.9 秒内平滑重排。
- 光线迷宫求解器已独立为 `src/utils/rayMazeSolver.ts`，不依赖 React 或 Three.js；直接命中、镜面反射、分束、色散与深度边界由 Vitest 独立覆盖。
- 光线弹射的流光子束 GLSL、几何缓冲、标签纹理与光学元件装配分别位于 `src/shaders/rayBounceMaze.ts`、`rayBounceMazeRuntime.ts` 与 `rayBounceMazeVisuals.tsx`。
- 声光频谱舞台内置五声音阶 / 大七和弦琶音器与 `fftSize: 512` 分析链，可在 16 × 16 矩阵光柱、环形极坐标日冕和滚动的 3D 频谱瀑布地形间切换；暗房八度光琴键会实时合成和弦，并把对应色彩的径向冲击波送过整个舞台。
- 声光舞台的波形、柱阵、日冕、瀑布地形与模拟频谱构建器已集中到 `audioSpectrumStageModel.ts`，React 组件只保留帧更新与生命周期逻辑。
- 神经脉冲沙盘以五层 Transformer 拓扑连接 8 个输入 Token、4 组彩色多头注意力簇、两层各 16 个隐藏神经元和 8 个输出 Logit 能量塔；600 颗实例化光子沿 224 条三次贝塞尔突触递归换乘，支持正向推理与反向传播双模式，并在反传阶段以赤金/霓虹紫梯度光纤逆流展示 `Δw = -η∇L`。隐藏神经元悬停或点击后会把无关连接压至 10%，并显示 GeLU / Swish 激活曲线与实时激活值的全息隔离卡。
- 神经脉冲沙盘的网络布局、突触拓扑、光子状态与隔离检视缓冲集中到 `neuralPulseSandboxModel.ts`，五层节点、注意力光束和梯度光纤渲染拆分到 `neuralPulseSandboxVisuals.tsx`，主组件仅保留帧更新和资源生命周期。
- GPU 算力矩阵在暗黑硅片上铺开 360 颗 HBM / NVLink 总线粒子，以 512 个实例化光晶构成 `8 × 8 × 8` Tensor Core GEMM 魔方；翡翠 A 与赛博蓝 B 扫描面相交时逐点爆出白金结果，并汇入 128 颗累加器光子流。`10%–100%` 算力负载会同步抬高扫描频率、总线速度、硅片与魔方热场，并实时显示模拟 TFLOPS / HBM 带宽；点击任意体素可展开由单个实例化网格绘制的 32 线程 CUDA Warp。切换到 RT Core 后会改为实时遍历 15 节点 BVH 层次树，命中包围盒由冷蓝升级为高亮绿。
- 每座展台均有独立的纯 DOM 案例入口，关闭 3D 或浏览器不支持 WebGL 时仍可阅读；暗房也保留可展开的双语技术案例档案，列出设计目标、系统方案、工程难点、可验证结果、技术栈与关键指标。个人职责与外部案例链接为可选字段，可在 `exhibitCaseStudies.ts` 补齐后自动显示。
- `OpticalTourDirector` 提供 8 座展台 × 6 秒的全馆电影巡礼，每站第 2 秒自动调用专属高潮动作；支持暂停、跳过、暗房连续导览和全局命令启动。底部 Quick-Dock 会在展馆或暗房中浮现 8 枚发光徽章、当前公式与瞬时切换入口。
- 展馆橱窗不再同时创建 8 个 Drei `View`：8 个展品使用 CSS / SVG 合成层循环预览，并响应全站主题、巡礼聚焦与高潮状态；暗房只为当前展品按需挂载一个 WebGL Canvas / View。
- 展台预览仅保留轻量指针光晕与快捷参数；真实 Shader、粒子、物理和拖拽交互在进入暗房后才加载。暗房提供左键环绕、右键平移、滚轮缩放和展品级参数滑杆。
- 光线迷宫支持 `380–750 nm` 物理光谱调节，光谱条和参数矩阵共享同一波长值；暗房支持左右方向键切换展品，以及标准、高能、慢镜头三组一键预设。
- 顶部三套全站 VFX 预设会逐帧插值到全部全息底座刻度环、环境光、追光锥体与默认激光色，不会出现硬切闪烁。
- 暗房右上角的 Cinema Clean View 可通过按钮或 `H` 切入完全隔离的沉浸视口，隐藏导航、参数面板、巡礼 HUD 与 Quick-Dock；桌面按 `Esc` 或 `H` 返回，触屏可点右上角低干扰图标退出。

**全屏暗房调参台使用说明**

1. 在任意展台底部点击 `Enter Optical Darkroom`，或使用底部 Quick-Dock 切换展品。
2. 在 3D 视口中左键环绕、右键平移、滚轮缩放；方向键可切换上一件或下一件展品。
3. 右侧参数矩阵实时驱动当前展品的 Shader、粒子、音频或算法状态，标准 / 高能 / 慢镜头预设可一键恢复计算节奏。
4. 仅光线迷宫提供 `380–750 nm` 波长滑杆；展品专属控制区提供反应堆超频、光路拓扑、八度光琴键、神经网络推理和 GPU 负载等交互。
5. 触屏可选择环绕／平移／交互模式，双指平移和捏合缩放；也可使用缩放、复位及无需拖拽的元件／引力中心按钮。移动端提供场景／参数／案例三页，参数支持数值输入、滑杆与单项复位。
6. 按 `H` 或点击右上角眼睛按钮进入 Cinema Clean View，按 `Esc` 先退出纯享模式，再次按 `Esc` 关闭暗房。

## 核心物理模型

### Verlet 积分

```math
x_{t+\Delta t} = x_t + (x_t - x_{t-\Delta t})(1-d) + a\Delta t^2
```

其中 `d` 为速度阻尼，重力与风力共同构成加速度 `a`。挂绳每帧执行 12 次距离约束松弛。

### 距离约束

```math
C = \frac{\lVert p_i-p_{i+1}\rVert-L_0}{L_0}
```

当形变率 `C > 2.5` 且持续超过断裂宽限期时触发绳索崩断。

### 复合风场

```math
F_{\text{wind}}(t) = A\sin(\omega_1t)\cos(\omega_2t)
```

每个质点使用不同相位，使挂绳在无交互状态下依然保持自然、非周期性的微摆动。

### FABRIK

前向阶段将末端关节贴合目标，后向阶段保持根节点固定并恢复各骨骼长度：

```math
p_i = p_{i+1} + \frac{p_i-p_{i+1}}{\lVert p_i-p_{i+1}\rVert}L_i
```

每轮后应用 Angle Cone Constraint，最终以末端误差小于 `tolerance` 或达到最大迭代次数为收敛条件。

### OBB 弹性冲量

```math
j = \frac{-(1+e)v_{\text{rel}}\cdot n}{m_A^{-1}+m_B^{-1}}
```

碰撞法线由 4 条分离轴检测得到；冲量再叠加切向摩擦，驱动工牌之间的动量传递。

### 粒子回归弹簧

```math
a = -k(p-p_0) - cv
```

粒子离开鼠标影响半径后，以欠阻尼弹簧方程回归原轨道；速度越高，颜色越接近紫色与白色高光。

## 性能预算

| Tier | DPR | Particles | Post Processing | Trigger |
| --- | --- | --- | --- | --- |
| High | 1-1.5 | 8000 flow + 4000 cursor + 1500 volumetric | Bloom + Chromatic Aberration + Vignette + Noise | 低负载桌面设备 |
| Medium / Mobile | 1 | 4000 flow + 2000 cursor + 750 volumetric | Bloom + Vignette | 4K / 手机 / 核显 / sustained <45 FPS |

光学展馆橱窗阶段保持 `0 Canvas / 0 View`，只有浏览器视口内的轻量预览运行 CSS 动画；进入暗房后仅创建 `1 Canvas / 1 View`，关闭暗房时整个 Canvas 被卸载。物理沙盒与架构 Canvas 离开视口后立即停止 RAF 或切换为 `frameloop="never"`。自定义几何、材质、实例化网格及 Canvas 资源随所属组件清理，物理运行时负责注销输入与释放绘图缓冲。

滚动使用原生 Wheel 响应，不再对主线程做惯性插值。滚动期间仅暂停装饰动画、隐藏全屏胶片混合层，并停用固定导航与导览坞的背景模糊；Bento 卡片离屏时停止流光和实时数据刷新，但不使用会触发滚动高度重算的 `content-visibility` 自动跳过。导航进度改为单个元素上的局部 transform 更新，避免每帧写入根级 CSS 变量引发全页样式重算。300vh 架构区的 WebGL Canvas 会在距离视口 `600px` 时才初始化。

`Shift + D` 遥测浮层提供自动／完整效果／流畅画质切换，并实时汇总绘制调用、三角形、几何和纹理对象数量，以及各场景活跃粒子源、当前后期 Shader Pass 数量、物理求解耗时、JS Heap、当前 `vfxPreset`、正在检视的光学展台名称与活跃 WebGL 视口数。

### 渐进加载与工程预算

- `DeferredSection` 通过 `IntersectionObserver` 在区块邻近视口时挂载 `BentoGrid`、光学展馆、架构场景、Verlet 工牌和 FABRIK 机械生物。打开暗房后才创建共享 WebGL Canvas，悬停或聚焦展台入口可以预取当前展品模块。Drei View 与案例面板使用独立分包。
- 每个延迟区块保留稳定的 DOM `id`，因此带 hash 的深链接、直接定位和巡礼自动聚焦不会因为组件尚未挂载而失效。
- 共享 `frameScheduler` 统一驱动 Lenis、滚动进度和遥测采样；页面进入后台后停止 RAF，诊断属性仅在开启诊断时写入，避免持续造成主线程与 DOM 抖动。
- 暗房或案例面板覆盖页面时暂停背景图形与物理计算。关闭覆盖层或恢复到前台时，场景按视口和各自的 WebGL 状态恢复。减少动态效果时，首页与架构场景按输入、进度变化或尺寸变化绘制。画质自动降档在初始化缓冲期后采样，手动画质优先。
- 移动端 Quick-Dock 默认折叠为单行状态条，展开后使用 4 × 2 徽章布局；所有触控目标至少 `44 × 44px`，并通过 `env(safe-area-inset-bottom)` 与暗房底部保留区避开手机安全区。
- `npm run build` 会在生产打包后读取 Vite 清单并核对 HTML 引用，递归统计首屏静态依赖与 CSS。入口 JS `100 KiB gzip`、首屏 JS `500 KiB gzip`、CSS `35 KiB gzip`、字体 `80 KiB`。资源缺失或预算超限均会使构建失败。字体仅打包 Space Grotesk Latin 与 JetBrains Mono Latin / Greek 子集。


### 故障恢复与维护边界

- 资源加载失败提供页面重载；普通渲染失败在本区块重新挂载；图形初始化失败可进入静态模式。单个展品异常不阻止导航和 DOM 案例阅读。
- 关闭 3D 先在内存中生效，浏览器拒绝会话存储时仍可恢复。WebGL 上下文按首页、架构与暗房归属管理，注销时清除相应状态。背景图形故障的恢复提示会等访客离开健康暗房后出现。
- 音频通过 `audioPlayback` 与 `useAudioLifecycle` 协调 `idle / starting / playing / error`。音频系统唤醒后再次读取当前会话、静音和节奏。离开展品或切到后台会停止并使待完成的启动失效。
- 展品预览进入视口或暗房完成首帧绘制后，巡礼开始计算当前章节。暗房及独立案例加载时可按 Escape 取消。手动调整参数会暂停巡礼，关闭暗房图形恢复面板会结束导览。
- 命令面板在输入法组合期间保留当前操作状态，通知在面板关闭后仍可读取。链接、区块命令和浏览器历史共享导航，关闭菜单及相关覆盖层，释放滚动锁并聚焦目标。
- 终端输出区可用 Tab 进入并翻阅，提供恢复跟随底部的操作。案例折叠标题进入模态窗口的 Tab 循环。
- FABRIK 的模型与绘制位于 `fabrikModel.ts` / `fabrikDrawing.ts`；Verlet 的世界模型与运行时位于 `verletModel.ts` / `useVerletRuntime.ts`。展品 ID 到组件的映射由 `exhibitRegistry.ts` 约束。
- 光子通量、TFLOPS 等为演示模拟读数；遥测的对象数量不等于显存占用。自动测试的 SwiftShader 帧率不作为实际 GPU 性能结论，真实触控、真实 GPU 与长时间运行仍需人工验收。

### 2026 年 11 月生产构建对照

2026-11-17 至 18 日，使用相同依赖和构建命令，对比 `cf96c8c` 与本轮工作区。下表的 KB 以 1024 字节计算，JS / CSS 为 gzip，字体为原始资源大小。

| 资源 | 优化前 | 优化后 | 预算 |
| --- | ---: | ---: | ---: |
| 入口 JS | 62.9 KB | 59.4 KB | 100 KB |
| 首屏 JS | 471.6 KB | 473.9 KB | 500 KB |
| CSS | 24.4 KB | 25.1 KB | 35 KB |
| 字体 | 70.0 KB | 70.0 KB | 80 KB |
| 暗房组件分包 | 22.1 KB | 13.8 KB | — |

首屏 JS 增加约 2.4 KB，包含新增的恢复、通知和生命周期协调。入口 JS 与暗房分包下降，四项预算均通过。该历史样本依照当时的 HTML 入口与 modulepreload 计算。

同场景对照使用 Windows 11、Ryzen 9 7845HX、31.2 GiB 可用内存与 Chrome 157 / SwiftShader，视口为 1440×1000，DPR 1，标准画质。加载展馆后返回首页，通过展台入口打开棱镜暗房。预热后采样约 5 秒，背景首页的 WebGL 绘制调用由 192 次降至 0 次，棱镜场景继续绘制。使用同一台机器的 RTX 5070 Laptop GPU、Chrome 157 与 Direct3D 11 复测，背景绘制调用由 14,352 次降至 0 次。这组短时测量覆盖棱镜暗房的背景暂停。手机触控、长时间运行及不同设备的帧率仍需实机验收。

## 快捷操作

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl + K` | 打开全局命令面板 |
| `Shift + D` | 打开性能遥测 |
| `↑` / `↓` | 命令面板选择 |
| `Enter` | 执行当前命令 |
| `Esc` | 关闭命令面板 |

移动端使用导航栏搜索图标打开命令面板。工牌拖拽期间会锁定 `touch-action`、Lenis 与页面 overscroll。

## 目录结构

```text
interactive-showroom/
├─ .github/workflows/
│  ├─ ci.yml
│  └─ deploy.yml
├─ public/
├─ scripts/
│  ├─ bundle-budget-check.mjs
│  ├─ production-check.mjs
│  └─ capture-social-card.py
├─ src/
│  ├─ components/
│  │  ├─ bento/
│  │  ├─ canvas/
│  │  ├─ command/
│  │  ├─ gallery/
│  │  ├─ layout/
│  │  ├─ sandbox/
│  │  └─ ui/
│  ├─ data/
│  ├─ hooks/
│  ├─ i18n/
│  ├─ lib/
│  ├─ shaders/
│  ├─ store/
│  ├─ styles/
│  └─ utils/
├─ tests/
│  ├─ e2e/
│  └─ unit/
├─ playwright.config.ts
├─ vite.config.ts
├─ vitest.config.ts
└─ package.json
```

## 本地运行

要求 Node.js `22.12+`，仓库通过 `.nvmrc` 固定到 Node 22；
`package.json` 的 `engines` 同时拒绝不受支持的旧版本。

```bash
npm ci
npm run dev
```

开发服务器默认地址：

```text
http://127.0.0.1:5173
```

## 工程质量门禁

```bash
# Biome lint: fail on correctness and suspicious-pattern errors
npm run lint

# Full lint report; Hook dependencies and explicit any are blocking errors
npm run lint:report

# TypeScript: app, Vite/Vitest/Playwright config and tests
npm run typecheck

# Vitest unit tests
npm run test

# Playwright functional tests (system Chrome on local Windows/macOS)
npm run test:e2e

# axe-core accessibility gate
npm run test:a11y

# Full local gate: Biome + TypeScript + unit + Chromium E2E + axe
npm run check

# Production bundle only
npm run build:only

# Typecheck + production build
npm run build

# Full browser regression and axe at the Pages subpath (build first)
npx playwright install firefox webkit
npm run test:e2e:production

# Local production preview
npm run preview
```

Playwright 默认在本地使用系统 Chrome，不硬编码浏览器路径；CI 使用仓库安装的 Chromium。Linux 或无 Chrome 环境可运行：

```bash
npx playwright install chromium
PLAYWRIGHT_CHANNEL=bundled npm run test:e2e
```

本地 Windows 有可用硬件 GPU 时，可使用 Direct3D 11 跑生产回归。CI 默认使用 SwiftShader。

```powershell
$env:SHOWROOM_E2E_GPU = 'hardware'
npm run test:e2e:production
```

单独运行 WebKit 与 Firefox 冒烟测试：

```bash
npx playwright install webkit firefox
npm run test:e2e:browsers
```

生产回归覆盖短屏、横屏、浏览器原生 200%／400% 缩放、软键盘占用视口的模拟以及 Windows 桌面和移动视口的视觉基线。手机软键盘、触控和移动 GPU 表现另需通过 iOS Safari 与 Android Chrome 真机验收。

### 图形性能与长时轮转

先执行 `npm run build`，再在支持 WebGL 的设备上运行。浏览器报告记录实际渲染器、首屏文字和首个 3D 绘制时间、各展品首帧、应用帧间隔和 Three.js 对象计数。

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chromium'
$env:SHOWROOM_E2E_GPU = 'hardware'
$env:SHOWROOM_PERF_RUN = '1'
$env:SHOWROOM_LONG_RUN_SECONDS = '900'
npm run test:e2e:production -- --project=chromium tests/e2e/performance/showroom-profile.spec.ts
Remove-Item Env:SHOWROOM_PERF_RUN, Env:SHOWROOM_LONG_RUN_SECONDS
```

长时检查会轮转八个展品、唤醒并停止音频、挂起并恢复页面，再记录上下文、音频节点以及垃圾回收后的堆内存和事件监听器计数。对照旧构建时设置 `SHOWROOM_PREVIEW_DIRECTORY` 为保留的生产产物目录；用相同的浏览器、GPU、视口和画质复测。Playwright 的硬件模式与软件渲染的结果应分别记录。

正式回归测试统一由 `tests/unit/` 和 `tests/e2e/` 维护，分别通过 Vitest 和 Playwright 运行，并接入上面的 npm 命令与 CI。Playwright 生成的 `playwright-report/`、`test-results/` 和生产构建生成的 `dist/` 均为可重新生成的输出，不纳入版本控制。

`scripts/` 保留三个维护工具：

- `bundle-budget-check.mjs`：由 `npm run build` 调用，检查生产资源体积预算。
- `production-check.mjs`：在 `/interactive-digital-showroom/` 启动独立生产预览，接受 Playwright 的项目与筛选参数。
- `capture-social-card.py`：按需更新 `public/og-showroom.png`，需要 Python 和 Python Playwright；日常开发、测试和构建只依赖 Node.js。

重新采集分享图：

```bash
python scripts/capture-social-card.py public/og-showroom.png
```

## GitHub Pages 部署

推送到 `main` 会触发 GitHub Pages 发布流程。 [部署工作流](.github/workflows/deploy.yml)

1. `actions/setup-node` 使用 `package-lock.json` 缓存 npm 依赖。
2. `npm ci` 安装锁定版本，生产依赖审计拦截高危和严重公告。
3. `npm run lint` 和 `npm test` 检查源码与单元测试。
4. `npm run build` 执行类型检查、生成生产构建并检查资源体积预算。
5. 四个并行任务读取同一份 `dist/`，在 Pages 子路径分片执行 Chromium 完整回归、axe 及 Firefox、WebKit 冒烟。浏览器报告和失败轨迹按分片保存，构建任务保存依赖锁、Vite 清单和版本记录。
6. 浏览器分片全部通过后，`deploy-pages` 发布构建任务上传的产物。

PR 和非 `main` 分支执行同一生产门禁。云端 Chromium 软件渲染默认使用 1440×720，并给场景初始化预留更长的断言窗口。Windows 硬件回归继续使用 1440×1000，设备用例各自指定视口。每周补跑完整依赖审计及 Firefox、WebKit 冒烟。 [质量工作流](.github/workflows/ci.yml)

构建在 `dist/version.json` 记录 Git 提交及工作区是否有未提交改动。校验发布时，核对线上 `version.json`、Pages 部署提交及该提交的 Playwright 报告。本地有改动的产物会标记 `dirty: true`。

页面标题、描述与分享描述集中维护在 `src/data/siteMetadata.ts`，构建与语言切换使用同一来源。首页包含 canonical、Open Graph 与 Twitter Card 元数据，分享图位于 `public/og-showroom.png`，可通过 `scripts/capture-social-card.py` 从线上成品重新采集为 `1200 × 630` PNG。

首次部署前，在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。Vite 使用相对 `base: './'`，兼容用户主页与项目子路径部署。

## 字体许可

[Space Grotesk](public/licenses/space-grotesk-OFL.txt) 与 [JetBrains Mono](public/licenses/jetbrains-mono-OFL.txt) 按 SIL Open Font License 1.1 分发。许可和作者声明随网站产物提供。

---

<div align="center">

`BUILD. OBSERVE. ITERATE.`

**NODE/01 / 2026**

</div>
