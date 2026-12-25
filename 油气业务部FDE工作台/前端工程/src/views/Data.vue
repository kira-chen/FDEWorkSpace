<script setup>
import { computed, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  ArrowUpRight,
  Database,
  Download,
  FileJson,
  FolderPlus,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { dateTime, today } from '../api/common.js'
import { parseBackup, VERSION } from '../api/persistence.js'
import { download } from '../utils/download.js'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const fileInput = ref()
const reading = ref(false)
const fileError = ref('')
const preview = shallowRef(null)
const mode = ref('reset')
const visible = ref(false)
const disabled = computed(() => store.stale || store.busy || reading.value)
const serialized = computed(() => JSON.stringify(store.item))
const bytes = computed(() => new Blob([serialized.value]).size)
const formatSize = (size) =>
  size < 1024 * 1024 ? (size / 1024).toFixed(1) + ' KB' : (size / 1024 / 1024).toFixed(2) + ' MB'

const operations = {
  import: { title: '导入工作台备份', action: '确认覆盖并导入', message: '已导入工作台备份' },
  reset: { title: '恢复预置项目', action: '确认重置', message: '已恢复预置项目' },
  empty: { title: '初始化空数据', action: '确认清空', message: '已初始化为空工作台' },
}
const operation = computed(() => operations[mode.value])

function counts(data) {
  return [
    {
      label: '客户档案',
      count: data.customers.length,
      note: data.customers.filter((c) => c.deletedAt).length + ' 条已删除',
    },
    {
      label: '候选场景',
      count: data.candidates.length,
      note: data.candidates.filter((c) => c.deletedAt).length + ' 条已删除',
    },
    {
      label: '场景卡片',
      count: data.scenes.length,
      note: data.scenes.filter((s) => s.acceptance.status === '待验收').length + ' 项待验收',
    },
    {
      label: '项目计划',
      count: data.plans.length,
      note: data.plans.reduce((n, p) => n + p.tasks.length, 0) + ' 项任务',
    },
    {
      label: '评测任务',
      count: data.evaluations.length,
      note: data.evaluations.reduce((n, e) => n + e.rounds.length, 0) + ' 轮评测',
    },
    {
      label: '已验收场景',
      count: data.scenes.filter((s) => s.acceptance.status === '已验收').length,
      note: '包含在场景卡片中',
    },
  ]
}
const metrics = computed(() => counts(store.db))
const comparison = computed(() => {
  if (!preview.value) return []
  const incoming = counts(preview.value.item.data)
  return metrics.value.map((row, index) => ({ ...row, incoming: incoming[index].count }))
})

function exportData() {
  try {
    const time = new Date().toTimeString().slice(0, 8).replaceAll(':', '')
    download(
      '油气FDE工作台-' + today() + '-' + time + '.json',
      serialized.value,
      'application/json;charset=utf-8',
    )
    ElMessage.success('已发起 JSON 备份下载')
  } catch {
    ElMessage.error('无法下载备份，请检查浏览器下载权限')
  }
}

function confirmMode(name) {
  if (disabled.value) return
  mode.value = name
  visible.value = true
}

async function readFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || disabled.value) return
  reading.value = true
  fileError.value = ''
  preview.value = null
  try {
    if (!/\.json$/i.test(file.name)) throw new Error('请选择扩展名为 .json 的备份文件')
    if (!file.size || file.size > 32 * 1024 * 1024) throw new Error('请选择非空且不超过 32 MB 的 JSON 备份')
    const raw = (await file.text()).replace(/^\uFEFF/, '')
    const item = parseBackup(raw)
    const version = JSON.parse(raw).version
    preview.value = { raw, item, version, name: file.name, size: file.size }
    mode.value = 'import'
    visible.value = true
  } catch (error) {
    const reason =
      error instanceof TypeError || error instanceof DOMException
        ? '文件无法读取或字段不完整，请选择工作台导出的 JSON 备份'
        : error.message
    fileError.value = '未导入「' + file.name + '」 · ' + reason
  } finally {
    reading.value = false
  }
}

async function replaceData() {
  if (disabled.value || !visible.value || (mode.value === 'import' && !preview.value)) return
  const payload = mode.value === 'import' ? { raw: preview.value.raw } : {}
  const ok = await store.run('demo.' + mode.value, payload, operation.value.message)
  if (!ok) return
  fileError.value = ''
  visible.value = false
  if (route.query.search || route.query.page) await router.replace('/data')
  store.notice = ''
}

const query = computed({
  get: () => (typeof route.query.search === 'string' ? route.query.search : ''),
  set: (value) => router.replace({ query: { search: value || undefined } }),
})
const size = 8
const areas = {
  customers: '客户管理',
  candidates: '场景候选池',
  scenes: '场景卡片',
  plans: '项目计划',
  evaluation: '成效分析',
  acceptance: '交付验收',
}
const logs = computed(() => {
  const text = query.value.trim().toLowerCase()
  return store.db.logs
    .map((log) => {
      const key = log.path.split('/')[1]
      return { ...log, area: Object.hasOwn(areas, key) ? areas[key] : '' }
    })
    .filter((log) => !text || (log.title + ' ' + (log.area || '工作台')).toLowerCase().includes(text))
})
const page = computed({
  get: () =>
    Math.min(
      Math.max(1, Math.floor(Number(route.query.page)) || 1),
      Math.ceil(logs.value.length / size) || 1,
    ),
  set: (value) => router.replace({ query: { ...route.query, page: value === 1 ? undefined : value } }),
})
const paged = computed(() => logs.value.slice((page.value - 1) * size, page.value * size))
</script>

<template>
  <div class="page-head">
    <div>
      <h1>数据维护</h1>
      <p v-if="store.temporary">当前仅保留本次会话，关闭前请先导出备份。</p>
      <p v-else>数据保存在当前浏览器的本站点下。更换设备、浏览器或端口前，请先导出备份。</p>
    </div>
    <div class="actions">
      <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="readFile" />
      <el-button :icon="Upload" :loading="reading" :disabled="disabled" @click="fileInput.click()"
        >导入 JSON</el-button
      >
      <el-button type="primary" :icon="Download" :disabled="store.busy" @click="exportData"
        >导出备份</el-button
      >
    </div>
  </div>
  <div class="stack">
    <el-alert v-if="fileError" type="error" :title="fileError" show-icon @close="fileError = ''" />
    <section class="panel">
      <div class="panel-title">
        <div class="actions">
          <Database :size="18" color="var(--primary)" />
          <h2>本地数据概况</h2>
          <el-tag size="small">格式 v{{ VERSION }}</el-tag>
        </div>
        <span class="muted"
          >最近保存于 {{ dateTime(store.item.savedAt) }} · 备份大小 {{ formatSize(bytes) }}</span
        >
      </div>
      <div class="metrics">
        <div v-for="metric in metrics" :key="metric.label" class="metric">
          <span>{{ metric.label }}</span>
          <strong>{{ metric.count }}</strong>
          <small class="muted">{{ metric.note }}</small>
        </div>
      </div>
      <p class="muted export-hint">
        备份包含已删除记录、已保存的附件原件、评测结果、验收快照与最近操作。备份未加密，请仅使用脱敏资料。
      </p>
    </section>
    <section class="panel operations">
      <div class="choice">
        <div class="badge"><RotateCcw :size="19" /></div>
        <div>
          <h3>恢复预置项目</h3>
          <p class="muted">重新载入各交付阶段的油气业务示例。</p>
        </div>
        <el-button :disabled="disabled" @click="confirmMode('reset')">重置演示数据</el-button>
      </div>
      <div class="choice">
        <div class="badge blank"><FolderPlus :size="19" /></div>
        <div>
          <h3>从零开始</h3>
          <p class="muted">清空当前工作台，从客户建档重新开始。</p>
        </div>
        <el-button type="danger" plain :disabled="disabled" @click="confirmMode('empty')"
          >初始化空数据</el-button
        >
      </div>
    </section>
    <section class="panel">
      <div class="panel-title">
        <div class="actions">
          <h2>最近操作</h2>
          <span class="muted">保留最近 100 条业务变更</span>
        </div>
        <el-input
          v-model="query"
          placeholder="搜索模块或操作内容"
          :prefix-icon="Search"
          clearable
          style="width: 220px"
        />
      </div>
      <el-table :data="paged">
        <el-table-column label="操作时间" width="177">
          <template #default="{ row }"
            ><span class="muted">{{ dateTime(row.at) }}</span></template
          >
        </el-table-column>
        <el-table-column label="模块" width="125">
          <template #default="{ row }">{{ row.area || '工作台' }}</template>
        </el-table-column>
        <el-table-column label="操作内容" min-width="210" prop="title" />
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="{ row }">
            <button v-if="row.area" class="link" @click="router.push(row.path)">
              前往来源 <ArrowUpRight :size="14" />
            </button>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="72" :description="query ? '没有匹配的记录' : '暂无业务操作记录'">
            <el-button v-if="query" @click="query = ''">清空搜索</el-button>
            <el-button
              v-else-if="!store.db.customers.length"
              type="primary"
              @click="router.push('/customers?create=1')"
              >新建客户</el-button
            >
          </el-empty>
        </template>
      </el-table>
      <div v-if="logs.length" class="pager">
        <el-pagination
          v-model:current-page="page"
          :page-size="size"
          :total="logs.length"
          layout="total, prev, pager, next"
          background
        />
      </div>
    </section>
  </div>

  <el-dialog
    v-model="visible"
    :title="operation.title"
    width="510px"
    :close-on-click-modal="false"
    :close-on-press-escape="!store.busy"
    :show-close="!store.busy"
    destroy-on-close
    @closed="preview = null"
  >
    <template v-if="mode === 'import' && preview">
      <div class="file-info">
        <FileJson :size="24" color="var(--primary)" />
        <div>
          <b>{{ preview.name }}</b>
          <div class="muted">
            {{ formatSize(preview.size) }} · 格式 v{{ preview.version }}
            <span v-if="preview.version < VERSION">，导入时升级至 v{{ VERSION }}</span>
            <span v-if="Number.isFinite(Date.parse(preview.item.savedAt))">
              · 保存于 {{ dateTime(preview.item.savedAt) }}</span
            >
          </div>
        </div>
      </div>
      <el-table class="compare" :data="comparison" size="small">
        <el-table-column label="记录类型" prop="label" min-width="100" />
        <el-table-column label="当前" prop="count" align="right" width="78" />
        <el-table-column label="导入后" prop="incoming" align="right" width="94" />
      </el-table>
    </template>
    <p v-else class="impact">
      当前工作台有 {{ store.db.customers.length }} 份客户档案、{{ store.db.candidates.length }} 条候选场景、{{
        store.db.scenes.length
      }}
      张场景卡片。
    </p>
    <el-alert type="warning" :closable="false" show-icon>
      <template #title>
        <span v-if="mode === 'import'"
          >文件校验已通过。导入将覆盖全部本地业务数据与操作记录，不合并已有内容。</span
        >
        <span v-else-if="mode === 'empty'"
          >将清空当前工作台的全部业务数据与操作记录，包括已删除记录和验收快照。</span
        >
        <span v-else>将用预置示例覆盖所有业务数据与操作记录，当前修改将丢失。</span>
      </template>
    </el-alert>
    <p class="backup-link">
      <span v-if="store.temporary">当前为临时会话，刷新或关闭后无法恢复。</span>
      <span v-else>本站点仅保留上一份快照用于异常恢复。</span>
      如需保留当前内容，请先<button class="link" :disabled="store.busy" @click="exportData">
        导出当前备份</button
      >。
    </p>
    <p v-if="store.stale" class="danger">其他标签页已修改数据，请刷新后重试。</p>
    <template #footer>
      <el-button :disabled="store.busy" @click="visible = false">取消</el-button>
      <el-button type="danger" :disabled="disabled" :loading="store.busy" @click="replaceData">
        {{ operation.action }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.metrics,
.operations {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  row-gap: 20px;
}
.metric {
  padding: 2px 16px;
}
.metric + .metric,
.choice + .choice {
  border-left: 1px solid var(--line);
}
.metric:first-child {
  padding-left: 0;
}
.metric strong {
  display: block;
  font-size: 27px;
  font-weight: 650;
  line-height: 1.45;
  margin: 4px 0;
}
.export-hint {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
.operations {
  grid-template-columns: 1fr 1fr;
}
.choice,
.file-info {
  display: flex;
  align-items: center;
  gap: 12px;
}
.choice {
  flex-wrap: wrap;
  padding-right: 22px;
}
.choice + .choice {
  padding: 0 0 0 22px;
}
.choice p {
  margin-top: 4px;
}
.choice .el-button {
  margin-left: auto;
}
.badge {
  display: grid;
  place-items: center;
  background: #edf4ff;
  color: var(--primary);
  width: 40px;
  height: 40px;
  border-radius: 10px;
}
.blank {
  color: #c57628;
  background: #fff6e9;
}
.backup-link {
  margin-top: 12px;
  font-size: 13px;
}
.impact {
  margin-bottom: 12px;
  line-height: 1.65;
}
.danger {
  color: #be4443;
}
.file-info {
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.compare {
  margin: 14px 0 18px;
}
.compare :deep(.el-table__cell) {
  padding: 6px 0;
}
@media (max-width: 1210px) {
  .operations {
    grid-template-columns: minmax(0, 1fr);
  }
  .choice {
    padding-right: 0;
  }
  .choice + .choice {
    padding: 18px 0 0;
    border: 0;
    border-top: 1px solid var(--line);
  }
  .metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .metric:nth-child(4) {
    padding-left: 0;
    border-left: 0;
  }
}
@media (max-width: 600px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .metric:nth-child(odd) {
    border-left: 0;
    padding-left: 0;
  }
  .metric:nth-child(even) {
    border-left: 1px solid var(--line);
    padding-left: 12px;
  }
  .choice .el-button {
    margin: 0;
  }
}
</style>
