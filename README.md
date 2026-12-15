# OPCERP
面向小微制造与定制生产的独立 ERP 系统。覆盖从报价、订单、物料与库存，到工艺路线、生产执行、采购补货
**专为 3D 打印制造打造的独立 ERP。** 把打印农场常见的线材、打印机机队、切片/建模文件、接单与排产，和通用制造 ERP 的报价、订单、BOM、工艺、库存、采购、质检、财务放在同一套系统里，可本地私有化部署。

本仓库为完整可运行产品，不依赖外部商业套件或第三方 PRO 授权即可使用核心业务能力。

## 产品一览

### 智能应用 · 一句话查库存

不用翻菜单，在智能工作台直接问库存；系统按实时在手 / 可用回答。

<!-- 用 jsDelivr，避免国内打不开 GitHub raw / camo 图床 -->
<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/webcatevan/opcerp@main/docs/marketing/intro/01-assistant.jpg" alt="智能应用：自然语言查库存" width="900" />
</p>

### 工作台 · 今日概览一眼看清

订单、发货、生产、设备待办集中在一页，点进去就能处理。

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/webcatevan/opcerp@main/docs/marketing/intro/02-dashboard.jpg" alt="仪表盘：今日概览 / 待办 / 设备" width="900" />
</p>

### 物料 · 一本账

成品、组件、原材料、辅料分类管理：成本、售价、在手、可用、再订货点一张表看完。

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/webcatevan/opcerp@main/docs/marketing/intro/03-materials.jpg" alt="物料主数据" width="900" />
</p>

### BOM · 产品由什么组成

定制礼品 / 硬件用物料清单把组件结构建清楚，版本可管、成本可跟。

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/webcatevan/opcerp@main/docs/marketing/intro/04-bom.jpg" alt="物料清单 BOM" width="900" />
</p>

### 工作中心 · 机台按机队管

打印机池、装配中心等资源挂在工作中心下，后面工艺和排产才接得上。

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/webcatevan/opcerp@main/docs/marketing/intro/05-work-centers.jpg" alt="工作中心与打印机池" width="900" />
</p>

### 工艺路线 · 产品怎么一步步造出来

每个产品怎么打、怎么装、几道工序都在这里定义，和物料、BOM、机台连在一起。

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/webcatevan/opcerp@main/docs/marketing/intro/06-routing.jpg" alt="工艺路线" width="900" />
</p>

## 为什么适合 3D 打印制造

传统 ERP 按「机加 / 组装」建模，很难表达打印农场的日常：机台多、耗材按克与线轴管、订单常带模型文件、工序里既有打印也有后处理与装配。OPCERP 按增材制造场景设计：

- **打印机机队**：工作中心下挂打印机资源，支持机型识别与机队管理
- **耗材与线轴**：材料类型、颜色、线轴库存与按重量消耗，贴合 FDM 等打印耗材管理
- **接单与切片**：接单工作室 / 批量接单，对接 `.3mf`、`.stl` 等模型与切片流程
- **工艺与建模文件**：工艺路线可挂 STL / 3MF / STEP / F3D 等建模文件，工序可带打印与后处理物料
- **打印批次与排产**：生产工单、打印批次与工作台看板，便于多机并行与完工跟踪
- **同时覆盖非打印环节**：同一产品可再走装配、包装、质检、发货，适合「打印 + 组装」的礼品与硬件成品

在此之上，仍是完整的进销存与财务闭环，不只是打机队看板。

## 适用场景

- 3D 打印农场、定制礼品 / 手办 / 结构件小批量生产
- 打印与装配混线：半成品打印后组装、质检、包装出货
- 需要把物料、BOM、工艺路线、生产工单、打印机与耗材放在同一套系统里管理
- 希望采购、库存、销售、质量、会计共用同一套主数据

## 功能概览

### 3D 打印与生产现场

- 打印机资源与机队管理（含常见机型识别）
- 耗材线轴、材料类型与颜色
- 接单工作室、批量接单、打印批次
- 工艺建模文件上传 / 下载（STL、3MF、STEP、F3D 等）

### 销售与客户

- 报价、销售订单、发货与收款
- 客户档案、付款条款、价格等级
- 发票与支付记录

### 物料与库存

- 物料主数据（成品 / 半成品 / 原材料 / 包材等）
- 多库位库存与出入库流水
- 循环盘点、低库存预警
- 物料采购来源（如电商链接）维护

### 制造与工艺

- 工作中心与资源（打印机及其他设备）
- 工艺路线：工序、工时、工序物料
- 生产工单：下达、执行、完工、报废
- 物料清单（BOM）多级展开与成本滚动
- 产能负荷平衡：按工作中心对比可用产能与已排/未排负荷，并给出再平衡建议
- 设备台账与维保窗口

### 质量

- 质量计划与特性
- QC 检验（测量值、照片、缺陷原因）
- 可配置检验强度与拦截策略

### 采购与 MRP

- 供应商与采购订单、收货
- **BOM 多级展开**：工艺物料优先、BOM 回退，递归展开子装配
- **净需求计算**：毛需求扣减现有库存与在途采购，并加安全库存得到净短缺（Buy List / MRP）
- **提前期到排**：子装配按提前期回推需用日；采购清单给出需用日与建议下单日（需用日 − 提前期）
- 按短缺生成计划订单（生产/采购）

### 财务与运营

- 会计科目、凭证、试算与期间结账
- 智能工作台（摘要 / 待办 / 机台 + 业务助手）
- 团队成员与角色权限（管理员 / 操作员）
- 公司设置（语言、货币、重量单位克/盎司等）

### AI 智能功能

两层能力分开，互不依赖：业务助手可单独使用；发票识别等大模型能力需先配置提供商。

**1. 智能应用 / 业务助手（默认可用，配置大模型后支持自然语言）**

| 能力 | 说明 |
| --- | --- |
| 入口 | 智能工作台 Tab「智能应用」；其它管理页右下角可收起面板；`Ctrl/Cmd+J` |
| 统一路由 | 规则关键词 →（可选）LLM 意图解析 → 白名单 handler 执行 |
| 可维护工具 | **系统参数 → 智能应用 API**（表 `assistant_api_tools`），扩展时加 handler + 配置行 |
| 典型问答 | 自然语言查库存、Buy List / 低库存 / 产能 / 今日运营摘要、跳转生产·采购·发货 |
| 安全边界 | 模型只选工具与参数，**不任意调 URL、不算 MRP/库存数学、不代写订单与排程**；写操作需 `confirm_write` + 用户确认 |
| 历史 | 聊天记录按用户保存在本机 |

相关 API：`POST /api/v1/assistant/run`（一站式）、`/resolve`、`/execute`（必须带启用中的 `tool`；写操作传 `confirmed: true`）；管理端 CRUD：`/api/v1/admin/assistant-tools`。

**对接独立服务 [opcerp-agent](https://github.com/webcatevan/opcerp-agent)（可选）**：在 `backend/.env` 设置 `OPCERP_AGENT_ENABLED=true` 与 `OPCERP_AGENT_URL=http://127.0.0.1:8090` 后，智能应用自然语言经 BFF 转发至 agent（透传用户令牌，`connector_id=opcerp`）。本地工具路由在关闭开关时仍可用；agent 侧在 `http://127.0.0.1:8090/settings` 配置模型，并将 `OPCERP_BASE_URL` 指回本 ERP。

**2. 产品大模型 AI（管理 → 集成 → AI Assistant）**

- 供应商发票 / 单据识别：从 PDF、图片抽取供应商、金额、行项目（可配合供应商货号记忆）
- 提供商：本地 Ollama，或云端 Anthropic / DeepSeek / 百炼 / 火山等
- 可开启「阻止外部 AI」，仅允许本地模型，数据不出机
- 显式点击识别不重复确认；系统自动外发业务正文前会先确认

开发约定与「该用 / 不该用 AI」见 [`.cursor/rules/opc-function-ai.mdc`](.cursor/rules/opc-function-ai.mdc)。

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 后端 | FastAPI、Python 3.11+、SQLAlchemy 2.0、Alembic |
| 前端 | React、Vite、Tailwind CSS（建议 Node.js 24+） |
| 数据库 | PostgreSQL 16+ |
| 认证 | httpOnly Cookie JWT |
| 部署 | Docker Compose（可选）或本地分别启动前后端 |

## 客户安装包（推荐）

面向交付的安装目录在 [`install/`](install/)：

| 形态 | 说明 |
| --- | --- |
| [Docker 安装包](install/docker/) | 服务器 / 已装 Docker 的环境，一键 `install.sh` / `install.ps1` |
| [桌面安装包](install/desktop/) | Windows / macOS / Linux 快捷方式启动（底层仍用 Docker） |

厂商打包 zip：

```bash
./install/package.sh
# 产物在 dist/packages/
```

## 快速开始（Docker，开发用）

```bash
cd opcerp
# 客户交付请优先用 install/docker/install.sh
cp backend/.env.example .env
echo "SECRET_KEY=$(openssl rand -hex 32)" >> .env
echo "DB_PASSWORD=$(openssl rand -hex 24)" >> .env
docker compose up -d
# 浏览器打开 http://localhost ，首次访问创建管理员账号
```

`SECRET_KEY` 用于签发登录凭证，请使用足够长的随机值。生产环境若为空或为占位符，服务会拒绝启动。

## 快速开始（本地开发）

### 数据库

需要 PostgreSQL 16+。在 `backend/.env` 中配置，例如：

```ini
DATABASE_URL=postgresql+psycopg://postgres:your_password@localhost:5432/opcerp
SECRET_KEY=请替换为随机长字符串
```

也可使用分项变量：`DB_HOST`、`DB_PORT`、`DB_NAME`、`DB_USER`、`DB_PASSWORD`。

### 后端

```bash
cd backend
python -m venv venv
source venv/bin/activate   # Windows: .\venv\Scripts\Activate
pip install -r requirements.txt
cp .env.example .env       # 填写数据库与 SECRET_KEY
alembic upgrade head
uvicorn app.main:app --reload
```

API 默认：`http://localhost:8000`

### 前端

```bash
cd frontend
npm install
npm run dev
```

开发环境前端默认连接 `http://localhost:8000`。远程访问时设置 `VITE_API_URL` 为后端地址后重启开发服务。

## 目录结构

```text
backend/
  app/
    api/v1/endpoints/   # HTTP 接口
    models/             # 数据模型
    services/           # 业务逻辑
    core/               # 配置、安全、路径等
  migrations/           # Alembic 数据库迁移
  tests/
frontend/
  src/
    components/         # 通用组件
    pages/admin/        # 管理端页面
    contexts/           # 语言、会话等上下文
docker-compose.yml      # 一键编排（可选）
```

## 测试

```bash
# 后端
cd backend && pytest tests/ -v

# 前端组件测试
cd frontend && npm test
```

## 常见问题

### 前端连不上后端

- Docker：检查 `docker compose ps`，确认后端健康；容器内一般通过反向代理转发 `/api`
- 本地开发：确认 `VITE_API_URL`（默认 `http://localhost:8000`）
- CORS：在 `backend/.env` 配置 `ALLOWED_ORIGINS`

### 数据库连接失败

- 确认 PostgreSQL 已启动：`pg_isready -h localhost -p 5432`
- 核对 `backend/.env` 中的账号与库名
- 新建库示例：`createdb opcerp`

### 迁移报错

- 在 `backend/` 执行：`alembic upgrade head`
- 若提示找不到 revision，说明数据库迁移版本与当前代码不一致，请对齐代码与库，或从备份恢复；不要随意删库

### Docker

- 查看日志：`docker compose logs backend`
- 确认本机端口 80 / 8000 / 5432 可用
- 迁移容器需先于后端成功完成

## 许可

见仓库根目录 [LICENSE](LICENSE)。
