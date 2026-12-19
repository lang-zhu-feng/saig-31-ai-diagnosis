# 模型与数据处理

本工程使用本地确定性业务规则。没有下载、加载或托管模型权重，也没有调用 DeepSeek 或其他在线推理服务。模型提供方、型号、权重地址、版本、许可证、安装目录和 API 密钥均不适用。无需配置模型，无联网降级步骤。

- business.cjs 内的行业流程、关键词和追问规则由项目维护。估价规则 3.1 以人工设定的人日和费率计算，属于成本假设。
- validation.js 在页面和服务端共用。未命中领域时给出通用候选，资料、接口和授权由业务人员核实。数字承诺拦截不能代替内容复核。
- 执行环境为 [Node.js](https://nodejs.org/) 24，使用内置 HTTP、crypto、[node:sqlite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)。可从 [Node.js 官方发行目录](https://nodejs.org/dist/latest-v24.x/) 安装，许可见 [项目许可证](https://github.com/nodejs/node/blob/v24.x/LICENSE)。运行时无需 npm 依赖。
- 数据留在本机 SQLite 和主动下载的文件中。服务不请求设备位置，不向第三方发送业务内容。Playwright、Edge 仅用于复验与录屏，FFmpeg 仅用于视频编码。
