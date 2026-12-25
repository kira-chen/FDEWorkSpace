<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, Check, ChevronDown, ChevronUp, Download, Play, Plus, Upload, X } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { copy, dateTime, locked, sceneName } from '../api/common.js'
import {
  CASE_LIMIT,
  TEXT_LIMIT,
  evaluationStats,
  evaluationTarget,
  roundStats,
  sampleOutput,
  prepareCases,
} from '../api/evaluation.js'

const props = defineProps({ task: Object, scene: Object })
const store = useWorkspace()
const router = useRouter()
const route = useRoute()
function back() {
  const { task, view, ...query } = route.query
  router.push({ path: '/evaluation/' + props.scene.id, query })
}
const targetName = computed(() => target.value?.name || props.task.targetName)
const lookup = (row) => sampleOutput(targetName.value, row.input || '')
const missing = computed(() => props.task.cases.filter((row) => !row.output && !lookup(row)).length)
const target = computed(() => evaluationTarget(props.task, props.scene))
const immutable = computed(() => !target.value || locked(store.db, props.scene.id))
const summary = computed(() => evaluationStats(props.task, props.scene))
const tab = ref(route.query.view === 'cases' || !props.task.rounds.length ? 'cases' : 'results')
const draft = ref(null)
const importing = ref(false)
const importPreview = ref(null)
function applyImport(append) {
  const { existing, rows } = importPreview.value
  draft.value.cases = append ? [...existing, ...rows] : rows
  casePage.value = append ? Math.floor(existing.length / caseSize.value) + 1 : 1
  importPreview.value = null
  ElMessage.success('已导入 ' + rows.length + ' 条用例，请核对后保存')
}
const downloading = ref(false)
const runOpen = ref(false)
const sizes = [5, 10, 20, 50]
const casePage = ref(1)
const caseSize = ref(10)
const resultPage = ref(1)
const resultSize = ref(10)
const caseRows = computed(() => draft.value?.cases || props.task.cases)
const caseOffset = computed(() => (casePage.value - 1) * caseSize.value)
const visibleCases = computed(() => caseRows.value.slice(caseOffset.value, caseOffset.value + caseSize.value))
const resultOffset = computed(() => (resultPage.value - 1) * resultSize.value)
const visibleResults = computed(() =>
  rows.value.slice(resultOffset.value, resultOffset.value + resultSize.value),
)
watch(caseSize, () => (casePage.value = 1))
watch(
  () => caseRows.value.length,
  (n) => (casePage.value = Math.min(casePage.value, Math.ceil(n / caseSize.value) || 1)),
)
const historyId = ref('')
const latest = computed(() => props.task.rounds.at(-1))
const round = computed(() => props.task.rounds.find((row) => row.id === historyId.value) || latest.value)
const result = computed(() => roundStats(round.value))
const notes = ref({})
const showSnapshot = ref(false)
const canJudge = computed(() => !immutable.value && summary.value.valid && round.value === latest.value)
const resultFilter = ref(route.query.view === 'pending' && summary.value.pending ? '待判定' : '')
const rows = computed(() =>
  (round.value?.items || []).filter((item) => {
    if (resultFilter.value === '执行失败') return item.error
    if (!resultFilter.value) return true
    return !item.error && item.judgement === resultFilter.value
  }),
)
watch([resultFilter, resultSize], () => (resultPage.value = 1))
watch(
  rows,
  (items) => (resultPage.value = Math.min(resultPage.value, Math.ceil(items.length / resultSize.value) || 1)),
)
const unsavedNotes = computed(() =>
  (round.value?.items || []).some(
    (item) => notes.value[item.rid] != null && notes.value[item.rid] !== item.note,
  ),
)
function findNote() {
  resultFilter.value = ''
  const i = round.value.items.findIndex(
    (item) => notes.value[item.rid] != null && notes.value[item.rid] !== item.note,
  )
  if (i >= 0)
    nextTick(() => {
      resultPage.value = Math.floor(i / resultSize.value) + 1
    })
}
const accuracy = computed(() =>
  result.value.accuracy == null ? '—' : Number(result.value.accuracy.toFixed(2)) + '%',
)
const busy = computed(() => store.busy || importing.value)
const stateColor = computed(() => {
  if (summary.value.passed) return 'success'
  if (['未达标', '执行异常'].includes(summary.value.status)) return 'danger'
  return 'warning'
})
watch(
  () => round.value?.id,
  () => {
    notes.value = {}
    resultPage.value = 1
    showSnapshot.value = false
    resultFilter.value = ''
  },
)
watch(immutable, (value) => {
  if (value) {
    draft.value = null
    runOpen.value = false
  }
})

function edit() {
  draft.value = copy({ name: props.task.name, cases: props.task.cases })
  if (!draft.value.cases.length) addCase()
}
function addCase() {
  draft.value.cases.push({ input: '', expected: '', output: '' })
  casePage.value = Math.ceil(draft.value.cases.length / caseSize.value)
}
async function confirm(text, title, button) {
  return ElMessageBox.confirm(text, title, {
    confirmButtonText: button,
    cancelButtonText: '取消',
    type: 'warning',
  })
    .then(() => true)
    .catch(() => false)
}
const draftChanged = computed(
  () =>
    !!draft.value &&
    JSON.stringify(draft.value) !== JSON.stringify({ name: props.task.name, cases: props.task.cases }),
)
async function cancelEdit() {
  if (busy.value) return false
  if (draftChanged.value && !(await confirm('未保存的测试集修改将丢失。', '退出编辑', '放弃修改')))
    return false
  draft.value = null
  return true
}
async function discardNotes() {
  if (!unsavedNotes.value) return true
  if (!(await confirm('有未保存的判定备注，继续将放弃这些备注。', '放弃备注？', '放弃备注'))) return false
  notes.value = {}
  return true
}
async function leave() {
  if (busy.value || importPreview.value) return false
  if (!(await cancelEdit())) return false
  return discardNotes()
}
async function switchRound(value) {
  if (await discardNotes()) historyId.value = value
}
async function switchTab(to) {
  if (to === 'cases') return discardNotes()
  return !draft.value
}
onBeforeRouteLeave(leave)
onBeforeRouteUpdate(leave)

async function save() {
  if (!draft.value || busy.value) return
  const { name, cases } = draft.value
  if (!name.trim()) return ElMessage.warning('请输入测试集名称')
  const invalid = cases.findIndex((row) => !row.input.trim() || !row.expected.trim())
  if (invalid !== -1) {
    casePage.value = Math.floor(invalid / caseSize.value) + 1
    return ElMessage.warning('第 ' + (invalid + 1) + ' 条用例的输入和标准答案均需填写')
  }
  if (
    latest.value &&
    JSON.stringify(prepareCases(props.task, cases)) !== JSON.stringify(props.task.cases) &&
    !(await confirm('修改用例后将保留历史结果，需要重新执行才能参与验收。', '保存测试集', '确认保存'))
  )
    return
  if (
    await store.run(
      'evaluation.save',
      { id: props.task.id, name, cases: copy(cases) },
      '已保存测试集「' + name.trim() + '」',
    )
  ) {
    draft.value = null
  }
}

async function openRun() {
  if (!(await discardNotes())) return
  runOpen.value = true
}
async function execute() {
  const ok = await store.run('evaluation.run', { id: props.task.id }, '已执行评测「' + props.task.name + '」')
  if (ok) {
    historyId.value = ''
    runOpen.value = false
    tab.value = 'results'
  }
}
async function judge(item, judgement) {
  const payload = {
    id: props.task.id,
    roundId: round.value.id,
    rid: item.rid,
    judgement,
    note: notes.value[item.rid] ?? item.note,
  }
  const message =
    judgement === item.judgement
      ? '已保存备注'
      : judgement === '待判定'
        ? '已撤销判定'
        : '已判定为' + judgement
  if (await store.run('evaluation.judge', payload, props.task.name + ' · ' + message))
    delete notes.value[item.rid]
}

async function workbook() {
  const { default: ExcelJS } = await import('exceljs')
  return new ExcelJS.Workbook()
}
async function importCases(upload) {
  if (!draft.value || importing.value) return
  const file = upload.raw
  if (!file?.name.match(/\.xlsx$/i) || file.size > 512 * 1024)
    return ElMessage.warning('请选择不超过 512 KB 的 .xlsx 文件')
  importing.value = true
  try {
    const book = await workbook()
    await book.xlsx.load(await file.arrayBuffer())
    const sheet = book.worksheets[0]
    if (!sheet || sheet.rowCount < 2) return ElMessage.warning('第一个工作表没有用例')
    if (sheet.rowCount > CASE_LIMIT + 1 || sheet.columnCount > 32)
      return ElMessage.warning('工作表最多 ' + CASE_LIMIT + ' 行数据、32 列')
    const keys = ['输入', '标准答案']
    const headers = sheet.getRow(1).values.map((value) => String(value).trim())
    if (keys.some((key) => headers.filter((title) => title === key).length !== 1))
      return ElMessage.warning('首行需各有一列“输入”和“标准答案”')
    if (headers.filter((title) => title === '离线输出').length > 1)
      return ElMessage.warning('“离线输出”列不能重复')
    if (headers.includes('离线输出')) keys.push('离线输出')
    const rows = []
    for (let i = 2; i <= sheet.rowCount; i++) {
      const cells = keys.map((key) => sheet.getRow(i).getCell(headers.indexOf(key)))
      if (cells.some((cell) => cell.formula))
        return ElMessage.warning('第 ' + i + ' 行含公式，请先粘贴为纯文本')
      const [input, expected, output = ''] = cells.map((cell) => cell.text.trim())
      if (!input && !expected && !output) continue
      if (
        !input ||
        !expected ||
        input.length > TEXT_LIMIT ||
        expected.length > TEXT_LIMIT ||
        output.length > TEXT_LIMIT
      ) {
        return ElMessage.warning('第 ' + i + ' 行缺少输入或标准答案，或单项超过 ' + TEXT_LIMIT + ' 字')
      }
      rows.push({ input, expected, output })
    }
    if (!rows.length) return ElMessage.warning('工作表没有有效数据')
    const existing = draft.value.cases.filter(
      (row) => row.input.trim() || row.expected.trim() || row.output?.trim(),
    )
    importPreview.value = { existing, rows }
  } catch {
    ElMessage.error('无法读取文件，请确认工作簿格式正确且未加密')
  } finally {
    importing.value = false
  }
}

async function exportSheet(results) {
  if (results && unsavedNotes.value) return ElMessage.warning('请先保存判定备注后导出')
  const selected = round.value
  const name = (results ? selected.name : null) || props.task.name
  downloading.value = true
  try {
    const book = await workbook()
    const sheet = book.addWorksheet(results ? '人工判定' : '测试集')
    if (!results) {
      sheet.addRow(['输入', '标准答案', '离线输出'])
      for (const row of props.task.cases) sheet.addRow([row.input, row.expected, row.output || ''])
    } else {
      const { revision, caseRevision, ranAt, target, items } = selected
      sheet.addRow([
        '输入',
        '标准答案',
        '离线输出',
        '输出来源',
        '错误信息',
        '人工判定',
        '备注',
        '判定时间',
        '评测目标',
        '交付包版本',
        '测试集版本',
        '执行时间',
        '执行时准确率目标',
        '测试集',
      ])
      for (const row of items)
        sheet.addRow([
          row.input,
          row.expected,
          row.output,
          row.source || '未记录',
          row.error,
          row.error ? '执行失败' : row.judgement,
          row.note,
          dateTime(row.judgedAt),
          target.name,
          revision,
          caseRevision,
          dateTime(ranAt),
          selected.threshold ? selected.threshold + '%' : '未记录',
          selected.name || '未记录',
        ])
    }
    sheet.columns.forEach((column, index) => {
      column.width = index < 3 ? 48 : 24
      column.alignment = { vertical: 'top', wrapText: true }
    })
    sheet.getRow(1).font = { bold: true }
    const blob = new Blob([await book.xlsx.writeBuffer()], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download =
      name +
      (results
        ? '-第' + (props.task.rounds.findIndex((r) => r.id === selected.id) + 1) + '轮评测结果'
        : '-测试集') +
      '.xlsx'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  } catch {
    ElMessage.error('导出失败，请稍后重试')
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <div class="page-head">
    <div>
      <div class="actions">
        <el-button circle title="返回评测工作区" aria-label="返回评测工作区" @click="back"
          ><ArrowLeft :size="16"
        /></el-button>
        <h1>{{ target?.name || task.targetName }}</h1>
        <el-tag :type="stateColor">{{ summary.status }}</el-tag>
      </div>
      <p>
        {{ sceneName(store.db, scene.id) }}　·　{{
          task.targetType === 'skill' ? 'Skill' : '关键流程'
        }}　·　{{ task.name }}
      </p>
    </div>
    <el-button
      v-if="!immutable"
      type="primary"
      :disabled="!!draft || !task.cases.length"
      :loading="busy"
      @click="openRun"
    >
      <Play :size="15" />执行离线评测
    </el-button>
    <el-tag v-else type="info">只读</el-tag>
  </div>

  <div class="panel">
    <el-alert
      v-if="!target"
      title="目标已从场景卡片移除，本任务仅供追溯，无法达标。"
      type="warning"
      :closable="false"
    />
    <el-alert
      v-else-if="immutable"
      :title="'项目' + scene.acceptance.status + '，测试集与结果已锁定。'"
      type="info"
      :closable="false"
    />
    <el-tabs v-model="tab" :before-leave="switchTab">
      <el-tab-pane :label="'测试集（' + task.cases.length + '）'" name="cases">
        <div class="panel-title">
          <h2>{{ task.name }} · V{{ task.caseRevision }}</h2>
          <div v-if="!draft" class="actions">
            <el-button :loading="downloading" @click="exportSheet(false)"
              ><Download :size="15" />{{ task.cases.length ? '导出测试集' : '下载模板' }}</el-button
            >
            <el-button v-if="!immutable" type="primary" @click="edit">编辑测试集</el-button>
          </div>
          <div v-else class="actions">
            <el-upload
              :auto-upload="false"
              :show-file-list="false"
              accept=".xlsx"
              :on-change="importCases"
              :disabled="busy"
            >
              <el-button :loading="importing"><Upload :size="15" />导入 Excel</el-button>
            </el-upload>
            <el-button :disabled="busy" @click="cancelEdit">取消</el-button>
            <el-button type="primary" :loading="busy" @click="save">保存</el-button>
          </div>
        </div>
        <div v-if="draft" class="editor" v-loading="importing">
          <el-input
            v-model="draft.name"
            maxlength="40"
            show-word-limit
            placeholder="测试集名称"
            style="width: min(350px, 100%)"
          />
          <p class="muted">
            首行必含“输入”和“标准答案”两列，可选“离线输出”。未填写输出时按输入匹配样例库。仅支持 512 KB 以内的
            .xlsx，最多 {{ CASE_LIMIT }} 条，每项不超过 {{ TEXT_LIMIT }} 字。
          </p>
          <div class="case-line headings">
            <span>#</span><span>输入 *</span><span>标准答案 *</span><span>离线输出</span><span>操作</span>
          </div>
          <div v-for="(row, i) in visibleCases" :key="caseOffset + i" class="case-line">
            <span class="muted">{{ caseOffset + i + 1 }}</span>
            <el-input
              v-model="row.input"
              aria-label="输入"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 7 }"
              placeholder="输入"
              :maxlength="TEXT_LIMIT"
            />
            <el-input
              v-model="row.expected"
              aria-label="标准答案"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 7 }"
              placeholder="标准答案"
              :maxlength="TEXT_LIMIT"
            />
            <el-input
              v-model="row.output"
              aria-label="离线输出"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 7 }"
              :placeholder="lookup(row) || '离线输出，未匹配样例请补录'"
              :maxlength="TEXT_LIMIT"
            />
            <el-button link type="danger" @click="draft.cases.splice(caseOffset + i, 1)">移除</el-button>
          </div>
          <el-button :disabled="draft.cases.length >= CASE_LIMIT" @click="addCase"
            ><Plus :size="15" />添加用例</el-button
          >
        </div>
        <template v-else>
          <el-alert
            v-if="missing"
            :title="missing + ' 条用例缺少离线输出，未匹配到样例。请编辑测试集补录，或在执行后查看异常。'"
            type="warning"
            :closable="false"
          />
          <el-table
            :data="visibleCases"
            row-key="rid"
            :empty-text="immutable ? '暂无用例' : '请编辑测试集，手工添加或导入用例'"
          >
            <el-table-column type="index" :index="caseOffset + 1" width="55" />
            <el-table-column label="输入" min-width="200"
              ><template #default="{ row }"
                ><span class="wrap">{{ row.input }}</span></template
              ></el-table-column
            >
            <el-table-column label="标准答案" min-width="200"
              ><template #default="{ row }"
                ><span class="wrap">{{ row.expected }}</span></template
              ></el-table-column
            >
            <el-table-column label="离线输出" min-width="200"
              ><template #default="{ row }">
                <span class="wrap">{{ row.output || lookup(row) || '—' }}</span>
                <div class="muted">{{ row.output ? '录入' : lookup(row) ? '样例库' : '缺少输出' }}</div>
              </template></el-table-column
            >
          </el-table>
        </template>
        <div v-if="caseRows.length" class="pager">
          <el-pagination
            v-model:current-page="casePage"
            v-model:page-size="caseSize"
            :page-sizes="sizes"
            :total="caseRows.length"
            layout="total, sizes, prev, pager, next"
            background
          />
        </div>
      </el-tab-pane>
      <el-tab-pane :label="'执行结果（' + task.rounds.length + '）'" name="results" :disabled="!!draft">
        <el-empty v-if="!round" description="暂无执行记录，请先准备测试集并执行评测" />
        <template v-else>
          <div class="toolbar">
            <el-select :model-value="round.id" style="width: 250px" @change="switchRound">
              <el-option
                v-for="(row, i) in [...task.rounds].reverse()"
                :key="row.id"
                :value="row.id"
                :label="'第 ' + (task.rounds.length - i) + ' 轮 · ' + dateTime(row.ranAt)"
              />
            </el-select>
            <span class="muted">交付包 R{{ round.revision }}　·　测试集 V{{ round.caseRevision }}</span>
            <el-button link type="primary" @click="showSnapshot = !showSnapshot"
              >执行快照<ChevronUp v-if="showSnapshot" :size="15" /><ChevronDown v-else :size="15"
            /></el-button>
            <el-button class="export" :loading="downloading" @click="exportSheet(true)"
              ><Download :size="15" />导出本轮</el-button
            >
          </div>
          <el-descriptions v-if="showSnapshot" :column="1" border class="snapshot">
            <el-descriptions-item label="测试集">{{ round.name || '未记录' }}</el-descriptions-item>
            <el-descriptions-item label="执行时准确率目标">{{
              round.threshold ? '≥ ' + round.threshold + '%' : '未记录'
            }}</el-descriptions-item>
            <el-descriptions-item
              v-for="(label, field) in {
                name: '目标',
                description: '描述',
                steps: '步骤',
                knowledge: '知识',
                connectors: '连接器',
              }"
              :key="field"
              :label="label"
            >
              <span class="wrap">{{ round.target[field] || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
          <el-alert
            v-if="target && (round !== latest || !summary.valid)"
            title="这是历史结果，仅供追溯。验收以当前版本最新一轮的完整判定为准。"
            type="info"
            :closable="false"
          />
          <el-alert
            v-else-if="target && result.failed"
            title="存在执行失败的用例，成功项仍可判定。请重新执行完整测试集后再提交验收。"
            type="warning"
            :closable="false"
          />
          <div class="metrics">
            <div>
              <span>准确率</span><strong>{{ accuracy }}</strong>
            </div>
            <div>
              <span>已判定</span><strong>{{ result.judged }} / {{ result.total }}</strong>
            </div>
            <div>
              <span>正确</span><strong>{{ result.correct }}</strong>
            </div>
            <div>
              <span>待判定</span><strong>{{ result.pending }}</strong>
            </div>
            <div>
              <span>执行失败</span><strong>{{ result.failed }}</strong>
            </div>
          </div>
          <div class="panel-title">
            <span class="muted"
              >准确率按已判定用例计算。{{
                round.threshold ? '本轮准确率目标 ≥ ' + round.threshold + '%。' : '本轮未记录目标。'
              }}{{
                round === latest && summary.valid
                  ? '全部执行成功并完成判定后按当前目标 ' + scene.threshold + '% 核验。'
                  : ''
              }}</span
            >
            <el-select
              v-model="resultFilter"
              clearable
              placeholder="全部结果"
              style="width: 135px; flex-shrink: 0"
            >
              <el-option v-for="s in ['待判定', '正确', '错误', '执行失败']" :key="s" :label="s" :value="s" />
            </el-select>
          </div>
          <el-button link v-if="unsavedNotes" type="warning" @click="findNote"
            >有未保存的备注，定位到首条</el-button
          >
          <el-table :data="visibleResults" row-key="rid">
            <template #empty>
              {{ resultFilter === '待判定' && !result.pending ? '本轮没有待判定用例' : '没有匹配的结果' }}
              <el-button v-if="resultFilter" type="primary" link @click="resultFilter = ''"
                >查看全部结果</el-button
              >
            </template>
            <el-table-column type="index" :index="resultOffset + 1" width="52" />
            <el-table-column label="输入" min-width="144"
              ><template #default="{ row }"
                ><span class="wrap">{{ row.input }}</span></template
              ></el-table-column
            >
            <el-table-column label="标准答案" min-width="145"
              ><template #default="{ row }"
                ><span class="wrap">{{ row.expected }}</span></template
              ></el-table-column
            >
            <el-table-column label="离线输出" min-width="150"
              ><template #default="{ row }"
                ><span :class="['wrap', { error: row.error }]">{{ row.error || row.output }}</span>
                <div class="muted">{{ row.source || '来源未记录' }}</div></template
              ></el-table-column
            >
            <el-table-column label="人工判定" :width="canJudge ? 233 : 165" fixed="right">
              <template #default="{ row }">
                <el-tag v-if="row.error" type="danger">执行失败</el-tag>
                <template v-else-if="canJudge">
                  <div class="verdict">
                    <el-button
                      size="small"
                      type="success"
                      :plain="row.judgement !== '正确'"
                      :disabled="busy"
                      @click="judge(row, '正确')"
                      ><Check :size="14" />正确</el-button
                    >
                    <el-button
                      size="small"
                      type="danger"
                      :plain="row.judgement !== '错误'"
                      :disabled="busy"
                      @click="judge(row, '错误')"
                      ><X :size="14" />错误</el-button
                    >
                    <el-button
                      v-if="row.judgement !== '待判定'"
                      size="small"
                      link
                      :disabled="busy"
                      @click="judge(row, '待判定')"
                      >撤销</el-button
                    >
                    <el-tag v-else type="warning" size="small">待判定</el-tag>
                  </div>
                  <el-input
                    size="small"
                    :model-value="notes[row.rid] ?? row.note"
                    maxlength="300"
                    :disabled="busy"
                    placeholder="备注随判定保存"
                    @update:model-value="(value) => (notes[row.rid] = value)"
                  />
                  <el-button
                    v-if="notes[row.rid] != null && notes[row.rid] !== row.note"
                    size="small"
                    link
                    type="primary"
                    :disabled="busy"
                    @click="judge(row, row.judgement)"
                    >保存备注</el-button
                  >
                </template>
                <template v-else>
                  <el-tag
                    :type="
                      row.judgement === '正确' ? 'success' : row.judgement === '错误' ? 'danger' : 'warning'
                    "
                    >{{ row.judgement }}</el-tag
                  >
                  <div v-if="row.note" class="muted wrap">{{ row.note }}</div>
                </template>
              </template>
            </el-table-column>
          </el-table>
          <div v-if="rows.length" class="pager">
            <el-pagination
              v-model:current-page="resultPage"
              v-model:page-size="resultSize"
              :page-sizes="sizes"
              :total="rows.length"
              layout="total, sizes, prev, pager, next"
              background
            />
          </div>
        </template>
      </el-tab-pane>
    </el-tabs>
  </div>

  <el-dialog
    :model-value="!!importPreview"
    @close="importPreview = null"
    title="导入测试集"
    width="min(480px,94vw)"
    :close-on-click-modal="false"
  >
    <template v-if="importPreview">
      <p>
        已读取 {{ importPreview.rows.length }} 条用例，原草稿有
        {{ importPreview.existing.length }} 条。替换后原草稿将被整批覆盖，保存后生效。
      </p>
      <el-alert
        v-if="importPreview.existing.length + importPreview.rows.length > CASE_LIMIT"
        type="warning"
        :closable="false"
        title="追加后将超过用例数上限，只能替换草稿。"
      />
    </template>
    <template #footer>
      <div v-if="importPreview" class="actions">
        <el-button @click="importPreview = null">取消</el-button>
        <el-button v-if="importPreview.existing.length" type="danger" plain @click="applyImport(false)"
          >替换草稿</el-button
        >
        <el-button
          type="primary"
          :disabled="importPreview.existing.length + importPreview.rows.length > CASE_LIMIT"
          @click="applyImport(true)"
          >{{ importPreview.existing.length ? '追加用例' : '导入草稿' }}</el-button
        >
      </div>
    </template>
  </el-dialog>
  <el-dialog v-model="runOpen" title="执行离线评测" width="min(480px,94vw)" :close-on-click-modal="false">
    <p>
      将使用交付包 R{{ scene.revision }} 和测试集 V{{ task.caseRevision }} 的
      {{ task.cases.length }} 条用例，开始第 {{ task.rounds.length + 1 }} 轮评测。
    </p>
    <p class="muted">
      本轮读取已录入的离线输出及样例库记录，不发起在线调用。{{
        latest ? '原有轮次将转为只读，验收改用本轮结果。' : '本轮执行后需逐条人工判定。'
      }}
    </p>
    <el-alert
      v-if="missing"
      type="warning"
      :closable="false"
      :title="missing + ' 条用例缺少输出，将记为执行失败，不能参与判定。'"
    />
    <template #footer
      ><el-button @click="runOpen = false">取消</el-button
      ><el-button type="primary" :loading="busy" @click="execute">开始执行</el-button></template
    >
  </el-dialog>
</template>

<style scoped>
.el-alert {
  margin-bottom: 12px;
}
.panel :deep(.el-tabs__header) {
  margin-bottom: 22px;
}
.wrap {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
  padding: 18px;
  border-radius: 10px;
  background: #f5f8fd;
  margin: 16px 0;
}
.metrics span {
  color: var(--muted);
  font-size: 13px;
}
.metrics strong {
  display: block;
  margin-top: 6px;
  font-size: 22px;
  font-weight: 600;
}
.metrics div:first-child strong {
  color: var(--primary);
}
.error {
  color: #c74949;
}
.export {
  margin-left: auto;
}
.snapshot {
  margin-bottom: 16px;
}
.verdict {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.verdict .el-button {
  margin: 0;
  padding: 4px 7px;
}
.case-line {
  display: grid;
  grid-template-columns: 24px repeat(3, minmax(0, 1fr)) 40px;
  align-items: center;
  gap: 10px;
  margin: 10px 0;
}
.muted {
  font-size: 13px;
  line-height: 1.6;
}
p.muted {
  margin: 10px 0;
}
.headings {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}
.el-dialog .actions {
  justify-content: flex-end;
  flex-wrap: wrap;
}
@media (max-width: 740px) {
  .headings {
    display: none;
  }
  .metrics {
    grid-template-columns: repeat(3, 1fr);
  }
  .panel-title {
    flex-wrap: wrap;
    gap: 10px;
  }
  .case-line {
    grid-template-columns: 1fr;
  }
  .export {
    margin-left: 0;
  }
}
</style>
