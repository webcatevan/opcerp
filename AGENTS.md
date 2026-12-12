# Agent Instructions (OPCERP)

本仓库的 **Cursor** 持久规则在 `.cursor/rules/`（会自动应用）：

| 规则 | 作用 |
| --- | --- |
| `agent-guardrails.mdc` | 外发授权、凭证、破坏性操作、证据 |
| `code-quality.mdc` | UOM、文件体积、依赖、库安全 |
| `opcerp-project.mdc` | 分支、本地环境、迁移、中文化、BOM/工艺 |
| `opc-help.mdc` | 面向使用者的操作说明（按需） |
| `opc-function.mdc` | 全功能清单：名称 / 说明 / 实现思路 / 代码路径（按需） |
| `testing.mdc` | 后端测试约定（匹配 backend 时） |
| `supply-chain.mdc` | 依赖卫生（匹配清单文件时） |

上游共享长文：`AGENT_POLICY.md`（Core/PRO、文件体积细则等）。  
Claude Code 入口：`.claude/CLAUDE.md`（Cursor **不会**自动加载）。

Commit 归因（仅在用户要求提交时使用）：

```text
Co-authored-by: Cursor <cursor@cursor.com>
```
