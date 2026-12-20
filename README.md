# 奥特曼ps2游戏资源浏览

[打开静态浏览器](https://ifxrev47.github.io/ultraman-ps2-browser/) · [GPL-3.0](LICENSE)

面向日版《奈克瑟斯》《格斗进化 3》和 PSP《格斗进化 0》的资源浏览工具。支持模型旋转、动作播放、贴图查看、声音试听与下载。GitHub Pages 托管静态界面，已经分包的浏览资源由 Cloudflare R2 按需读取；也可以离线选择本地目录。仓库的开源许可仅适用于工具代码，第三方库保留各自许可。

## 浏览已经提取的文件

在线模式需要浏览器支持 Service Worker，打开[静态浏览器](https://ifxrev47.github.io/ultraman-ps2-browser/)后会自动读取 `docs/source.json` 指向的资源库。R2 中的每个游戏拆成一个 `manifest.json` 和若干不超过 32 MB 的 `.pack`；Cloudflare Worker 通过 R2 绑定提供带 CORS 的只读访问，Service Worker 根据清单用 HTTP Range 只取当前查看的文件片段。音频拖动进度条、模型、动作和贴图均从远程资源读取，不需要把完整资源下载到仓库。

离线模式需要文件夹选择。选游戏后选择对应的输出目录。网页在本地读取文件，刷新后需要重新选择。推荐只选择提取结果目录，避免浏览器扫描大量无关文件。若在线地址不可用，可点击“资源来源”切换回本地目录。

| 游戏 | 选择的目录包含 |
| --- | --- |
| 奈克瑟斯 | index.json、textures、models、clips、audio、raw |
| 格斗进化 3 | web 下的 data 和 audio，选择 web 本身 |
| 格斗进化 0 | web/data 和 extracted，选择两者共同的上级目录 |

也可以用 Node.js 运行本地服务。Windows 双击 start.cmd，或从仓库根目录运行 `node server.mjs`，打开 [本地浏览器](http://127.0.0.1:8330/)。服务只监听本机。可通过环境变量 NEXUS、FE3、FE0 分别指向上表目录，默认相对仓库根目录依次为 `../library/nexus`、`../web`、`../../psp`。本地服务可在没有外网时使用。

## 奈克瑟斯 · SLPS-20420

需要 Python 3.11 或以上和 Node.js 20 或以上。以下命令在仓库根目录运行。DragonFF 仅用于 PS2 贴图解码，无需安装 Blender。

```sh
python -m pip install numpy Pillow
git clone https://github.com/Parik27/DragonFF.git DragonFF
git -C DragonFF checkout d17450e7b694044b3c23232f3d5300f9d5e2732a
python -X utf8 nexus.py "game.iso" "../library/nexus"
```

支持 2048 字节 ISO 和 2352 字节 Mode 2 镜像。请使用专用输出目录，同名导出文件会被覆盖。脚本解析 PACK、RenderWare 世界与骨架、压缩动画、索引贴图、Sony 音色库、MIB 流和 PSS 过场音轨。原始条目解包在 raw 内，解析异常记录在 issues.json。

本次测试得到 135 个模型与场景文件、1,447 段动作、1,965 张图片、535 段 WAV。一个 PNG 条目仅含空字节，保留在 raw。SOUND59 缺少 MIH，按同组双声道 48 kHz 推定。动作按目录、骨骼数和文件名匹配，155 段缺少同目录匹配骨架，可单独查看通道轨迹。轨迹为局部坐标，不能直接当成世界坐标。附加层包含部分天空和配件，演出文件按独立资源显示。导出 GLB 会包含当前动作。运行时的特效、材质切换、道具出现时机和完整演出编排未重建。

## 格斗进化 0 · ULJS00069

在独立的 PSP 输出目录中将光盘内的 YUMFILE.BIN 放在 `work/iso/YUMFILE.BIN`。安装 NumPy、Pillow，并将 vgmstream-cli 加入 PATH 或设置 VGMSTREAM 为其完整路径。以下示例假设仓库和输出目录并列。

```sh
python -X utf8 ../ultraman-ps2-browser/tools/fe0/unpack.py
python -X utf8 ../ultraman-ps2-browser/tools/fe0/decode_textures.py
python -X utf8 ../ultraman-ps2-browser/tools/fe0/decode_audio.py
python -X utf8 ../ultraman-ps2-browser/tools/fe0/export_web_data.py
```

19 个角色、20 个场景、3,394 段动作。更新旧库时请重新运行 decode_textures.py 和 export_web_data.py。POM 头部先存高再存宽，旧贴图无法仅靠更新网页修复。雷欧的 A007、A188、A189、A190 根据 77 和 78 号轨道显示双截棍。骨架映射与手型筛选见 actor_rigs.py。预览默认隐藏跨度较大的远景层，可在页面开启。部分配色、附着物和动作绑定仍需逐帧对照。

在 PSP 输出目录中可用 Blender 5.2 执行以下可选步骤。blender-fixed 下的工程包含动作和声音，glb 目录为各模型的静态绑定姿势，雷欧武器默认隐藏。纳克尔星人沿用初代的动作库做预览。

```sh
blender -b --factory-startup --python ../ultraman-ps2-browser/tools/fe0/blender_fixed.py -- glbrest
node ../ultraman-ps2-browser/tools/fe0/check.mjs
```

## 格斗进化 3 · SLPS-25441

先在仓库根目录运行 `npm install`。准备独立输出目录，放入日版 CHD 和 libchdr 的 `build/Release/chdr.dll`。在该目录中用 Python 依次执行仓库 tools/fe3 下的 read_disc.py、extract.py、stages.py、catalog.py、materials.py、palette.py、extra4.py。也可以直接从光盘提供以下文件，跳过 read_disc.py。

| 光盘文件 | 输出目录相对路径 |
| --- | --- |
| FILE1.BIN | f1.bin |
| FILE3.BIN | work/f3.bin |
| FILE4.BIN | work/index.bin |
| SLPS_254.41 | work/slps.elf |

继续在同一输出目录中执行以下命令。

```sh
node ../ultraman-ps2-browser/tools/fe3/audit.mjs
python -X utf8 ../ultraman-ps2-browser/tools/fe3/actions5.py
python -X utf8 ../ultraman-ps2-browser/tools/fe3/sounds.py
node ../ultraman-ps2-browser/tools/fe3/decodeAudio.mjs
```

可选缩略图需要 Chrome 和 Playwright。将 FE3 指向输出目录下的 web 并启动本地服务后，在输出目录用 Node.js 运行 tools/fe3/thumbs.mjs。测试结果为 215 个模型条目和 15,812 段动作，其中 14,895 段通过轨道初筛。初筛结果和投技分类是启发式判断。一个声音事件没有对应波形。

## 开发与部署

静态文件在 docs 内，GitHub Pages 发布 main 分支的 /docs。请勿将镜像、导出资源或本地工具二进制文件提交到仓库。Three.js 和 Vue 的许可保存在 docs/vendor。外部依赖包括 [DragonFF](https://github.com/Parik27/DragonFF)、[vgmstream](https://github.com/vgmstream/vgmstream) 和 [libchdr](https://github.com/rtissera/libchdr)。

公有浏览资源位于 Cloudflare R2 存储桶 `ultraman-ps2-assets`，当前公共只读入口为 `https://ultraman-ps2-assets.ifxrev47-ultraman-ps2-assets.workers.dev/`，Worker 源码和绑定配置在 `cloudflare` 目录。`docs/source.json` 的 `base`、`packed: true` 与 `chunks: true` 决定在线模式；切换到自有域名时只需更新此处。Worker 允许来自静态页面的 GET/HEAD 和 Range 请求，响应暴露 `Content-Range`、`Content-Length` 与 `Accept-Ranges`，`.pack` 使用内容哈希命名并设置一年不可变缓存，清单短缓存。

为降低跨境线路抖动的影响，Service Worker 将大文件拆成不超过 2 MiB 的精确 Range 段，最多并行 4 个请求，单请求超时自动重试，并在内存中缓存近期分段；小文件直接读取。格斗进化 3 的角色缩略图改为懒加载，首屏只请求可见项。R2 原生的 `r2.dev` 只读地址仍然开启，但仅作为备用入口。

重新发布资源时，在仓库目录设置 `NEXUS`、`FE3`、`FE0` 指向各自的提取结果，运行：

```sh
python -X utf8 cloud_manifest.py
python -X utf8 cloud_pack.py ../work/cloud-release
```

随后将 `cloud-release` 中的 `.pack` 和 `manifest.json` 上传到 R2 同名键。清单最后发布，避免访客读到尚不存在的分片。修改 Worker 后在仓库根目录用 Wrangler 执行 `wrangler deploy --config cloudflare/wrangler.toml`。静态页和在线资源互不打包在同一仓库：更新 R2 内容只需替换远程资源，`docs` 仅保留页面和查看器代码。
