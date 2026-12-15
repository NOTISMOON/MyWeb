/**
 * 本地 AI 技术博文数据（每篇文章对应独立 HTML 与专属 3D 动效伴生场景）
 */
export const ARTICLES_DATA = [
  {
    id: 'prompt-structured-output',
    title: '结构化 Prompt 与 Schema 约束：让大模型输出可靠 JSON',
    category: 'Prompt 工程',
    date: '2026-12-10',
    sceneId: 'prompt-schema',
    visual: {
      label: 'SCHEMA', accent: '#76e5ff', glow: '#3366ff',
      caption: '方块代表 JSON 字段。随着 Schema 约束收紧，散开的方块逐渐归位。'
    },
    summary:
      '从采样温度控制到解码阶段语法状态机约束，解析如何彻底消除大模型输出中的格式漂移与字段幻觉。',
    content: `# 结构化 Prompt 与 Schema 约束：让大模型输出可靠 JSON

在真实 AI 工程中，大模型很少只用来闲聊；更多时候我们需要它稳定输出可被代码直接消费的 JSON 数据，例如提取实体、路由工作流或生成工具调用参数。

## 为什么仅靠 Prompt 口头嘱咐并不可靠？

即使在提示词里写明“只输出 JSON，不要包含 Markdown 代码块”，在高 \`temperature\` 或复杂上下文下，模型依然可能附带解释文字、漏写引号或臆造未定义字段。原因在于自由生成模式下，**所有词表 Token 都有非零采样概率**。

## 工程落地的三层防线

### 1. 降低采样温度（Temperature）

在信息抽取与路由分类场景中，通常将 \`temperature\` 设为 \`0.0 ~ 0.2\`：

\`\`\`json
{
  "model": "gemini-2.5-flash",
  "temperature": 0.1,
  "response_mime_type": "application/json"
}
\`\`\`

低温度会急剧放大高置信度 Token 的 logits 差距，减少“自由发挥”。

### 2. 解码期约束（Constrained Decoding / JSON Schema）

现代推理框架支持将 JSON Schema 编译成有限状态机（FSM）。在每一步采样前，直接对不符合当前语法状态的 Token 施加 \`-Infinity\` 掩码：

> 与其事后用正则修复坏掉的 JSON，不如在采样阶段就禁止非法 Token 被选中。

### 3. 语义校验与自修复重试

| 防线层级 | 解决的问题 | 典型代价 |
| --- | --- | --- |
| System Prompt + Few-Shot | 明确字段语义与边界案例 | 消耗少量输入 Token |
| JSON Schema 约束解码 | 100% 保证合法 JSON 语法与枚举 | 推理端轻量状态机开销 |
| Zod / Pydantic 业务校验 | 校验日期范围、业务依赖等逻辑约束 | 失败时触发单次局部纠正 |
`
  },
  {
    id: 'rag-hybrid-retrieval',
    title: 'RAG 知识库实战：文本切分、混合检索与 Rerank 重排',
    category: 'RAG 检索',
    date: '2026-11-28',
    sceneId: 'rag-vector-space',
    visual: {
      label: 'VECTOR', accent: '#c3a3ff', glow: '#7550ff',
      caption: '中心是查询向量。亮起的候选片段从向量空间向查询靠拢。'
    },
    summary:
      '拆解生产级检索增强生成链路：如何通过语义切分、稠密向量 + 稀疏关键词混合召回以及交叉编码器重排提升回答准确率。',
    content: `# RAG 知识库实战：文本切分、混合检索与 Rerank 重排

直接把整份技术手册塞进 Prompt 不仅成本高昂，还会引发“中间迷失（Lost in the Middle）”现象。**RAG（检索增强生成）** 的核心价值，是在有限上下文窗口内精准注入最相关的知识片段。

## 1. 上下文友好的文档切分（Chunking）

固定 500 字符硬切经常把完整代码块或因果逻辑拦腰斩断。实践中更推荐：

- **按标题与段落语义切分**：优先沿 Markdown \`##\` / \`###\` 边界拆分。
- **保留重叠窗口（Overlap）**：相邻片段保留 \`10% ~ 15%\` 重叠，避免跨段指代丢失。
- **注入父级上下文摘要**：在每个 Chunk 头部附加所属章节路径（例如 \`[配置指南 > 超时重试]\`）。

## 2. 为什么需要向量 + BM25 混合检索？

纯向量检索擅长语义同义匹配（如“登录失败”匹配“鉴权过期”），却容易漏掉精确的**错误码、API 名称或专有缩写**。通过倒数排名融合（RRF）合并两路结果：

\`\`\`js
const rrfScore = (rankDense, rankSparse, k = 60) => {
  const s1 = rankDense ? 1 / (k + rankDense) : 0
  const s2 = rankSparse ? 1 / (k + rankSparse) : 0
  return s1 + s2
}
\`\`\`

## 3. Coarse-to-Fine：Rerank 精排层

先用向量与 BM25 快速召回 \`Top-20\` 候选片段，再使用交叉编码器（Cross-Encoder）对“Query + 片段”联合打分，最终只把最精准的 \`Top-3 ~ Top-5\` 交给大模型合成回答。
`
  },
  {
    id: 'agent-react-tool-loop',
    title: 'AI Agent 运行机制：ReAct 推理循环、工具调用与容错设计',
    category: 'Agent 系统',
    date: '2026-11-15',
    sceneId: 'agent-loop',
    visual: {
      label: 'REACT', accent: '#ffbd77', glow: '#ff5050',
      caption: '光点依次经过思考、行动、观察和回答四个节点，信息不足时回到下一轮思考。'
    },
    summary:
      '深入剖析智能体如何通过 Thought → Action → Observation 循环自主拆解多步任务，以及防死循环与工具降级保护机制。',
    content: `# AI Agent 运行机制：ReAct 推理循环、工具调用与容错设计

单轮对话模型只能被动回答问题，而 **AI Agent（智能体）** 的本质，是把大模型放入一个可感知外部环境、能调用工具并依据反馈持续修正计划的执行闭环。

## ReAct 核心状态机

典型的 ReAct 循环包含四个阶段：

1. **Thought**：评估当前目标与已知信息，决定下一步行动。
2. **Action**：生成结构化工具调用请求（工具名与参数）。
3. **Observation**：宿主运行时真实执行工具，并将返回结果（或错误堆栈）写回上下文。
4. **Answer / Loop**：信息充足则汇总输出；若仍缺线索或发生参数报错，则进入下一轮修正。

\`\`\`js
for (let step = 0; step < maxSteps; step++) {
  const res = await llm.generate({ messages, tools })
  if (!res.toolCalls?.length) return res.text
  const observation = await safeExecuteTool(res.toolCalls[0])
  messages.push({ role: 'tool', content: observation })
}
\`\`\`

## 生产环境必须具备的护栏

- **最大步数熔断（Max Steps）**：强制限制单次任务迭代上限，防止逻辑死循环烧光额度。
- **错误透传给模型自愈**：工具参数校验失败时，不要直接崩溃，而是把清晰可读的报错信息作为 \`Observation\` 返回，模型通常能自动修正参数重试。
- **高危操作确认（Human-in-the-loop）**：对删除数据、转账或对外发送邮件等写操作，暂停循环交由人工确认。
`
  },
  {
    id: 'mcp-workflow-orchestration',
    title: 'MCP 协议与多节点工作流：标准化连接模型与外部工具',
    category: '工作流与协议',
    date: '2026-10-30',
    sceneId: 'mcp-topology',
    visual: {
      label: 'MCP', accent: '#78f4d5', glow: '#00aabf',
      caption: '中心是模型宿主，外圈是可调用的工具。沿连线同时发出的光点代表并行调用。'
    },
    summary:
      '理解 Model Context Protocol（MCP）如何像 USB-C 一样统一工具与资源接入标准，以及多工具并行编排的工程模式。',
    content: `# MCP 协议与多节点工作流：标准化连接模型与外部工具

过去每接入一个新数据源（数据库、Git 仓库、文档库或浏览器），都要为不同模型 SDK 重复编写胶水适配器。**MCP（Model Context Protocol）** 通过统一的客户端-服务端协议彻底解耦了“模型宿主”与“能力提供方”。

## MCP 的三大核心原语

- **Tools（工具）**：可由模型主动触发执行的函数，自带 JSON Schema 输入描述。
- **Resources（资源）**：只读的结构化上下文数据，例如配置文件、日志文件或数据库表结构。
- **Prompts（提示模板）**：由服务端预置并暴露给用户的标准化工作流模板。

\`\`\`json
{
  "jsonrpc": "2.0",
  "method": "tools/call",
  "params": {
    "name": "query_knowledge_base",
    "arguments": { "query": "MCP 协议原语", "topK": 3 }
  }
}
\`\`\`

## 串行推理与并行扇出（Fan-out）

当任务相互依赖（例如“先查订单号，再查物流”）时采用**串行工具调用**；而面对彼此独立的检索目标（例如“同时查天气、日历与待办”），应允许宿主并发执行多个 \`tools/call\` 请求，显著压缩端到端首字与整句耗时。
`
  },
  {
    id: 'streaming-ai-ux-engineering',
    title: '流式 AI 交互工程：SSE 增量渲染、打断控制与状态同步',
    category: 'AI 交互',
    date: '2026-10-18',
    sceneId: 'streaming-pipeline',
    visual: {
      label: 'STREAM', accent: '#ffa2de', glow: '#9960ff',
      caption: '光点代表陆续到达的数据片段。沿着光带，可以看到流式响应逐步传递的过程。'
    },
    summary:
      '大模型全量生成动辄数十秒，如何借助 SSE 分片解析、按帧合批渲染与 AbortController 中断控制打造丝滑响应的 AI 界面。',
    content: `# 流式 AI 交互工程：SSE 增量渲染、打断控制与状态同步

相比一次性等待整段文本返回再展示，**流式响应（Streaming）** 能把用户的感知延迟从十几秒缩短到几百毫秒的“首字时间（TTFT）”。

## 1. 基于 Fetch + ReadableStream 读取 SSE 数据流

原生 \`EventSource\` 仅支持 \`GET\` 请求且难以携带复杂请求体，AI 对话接口通常使用 \`fetch\` + \`TextDecoderStream\` 处理 \`POST\` 流：

\`\`\`js
const controller = new AbortController()
const res = await fetch('/api/chat', {
  method: 'POST',
  signal: controller.signal,
  body: JSON.stringify({ prompt })
})
const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
\`\`\`

## 2. 按渲染帧合批（rAF Batching），避免高频重排

当模型每秒吐出 60+ 个 Token 时，每收到一个字符就立刻重绘整篇 Markdown 很容易引发页面卡顿。更好的做法是：

- 将到达的文本碎片先写入轻量缓冲区。
- 利用 \`requestAnimationFrame\` 每帧最多合并刷新一次 DOM，既流畅跟手又大幅降低主线程压力。

## 3. 可随时打断的 AbortController

用户在发现模型跑偏时希望随时“停止生成”。将 \`AbortController.signal\` 传入 \`fetch\`，一旦用户点击停止，立即中止网络连接并保留已生成内容作为有效历史记录，同时通知后端释放推理资源。
`
  }
]
