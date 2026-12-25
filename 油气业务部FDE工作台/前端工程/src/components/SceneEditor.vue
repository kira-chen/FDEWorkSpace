<script setup>
import { computed, ref, onBeforeUnmount, onMounted } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import { copy, uid } from '../api/common.js'
import { requiresRevision, validatePackage } from '../api/scenes.js'
import { nextVersion } from '../api/position.js'
import { scaffold } from '../api/template.js'
import { useWorkspace } from '../stores/workspace.js'
import FlowForm from './FlowForm.vue'
import DeliveryFiles from './DeliveryFiles.vue'
import PositionForm from './PositionForm.vue'

const props = defineProps({ scene: Object, source: Object, kind: String, rid: String })
const emit = defineEmits(['close', 'saved'])
const store = useWorkspace()
const labels = {
  flows: '业务流程',
  skills: 'Skill',
  knowledge: '知识',
  connectors: '连接器',
  pages: '页面功能',
  app: '应用设计',
  ontology: '业务本体',
  basic: '交付说明',
  criteria: '验收约定',
  position: '岗位配置',
  template: '复核模板',
}
const fields = {
  flows: 'flows',
  skills: 'skills',
  knowledge: 'resources',
  connectors: 'resources',
  pages: 'pages',
}
const kind = props.kind,
  isRow = !!fields[kind]
const title =
  kind === 'template'
    ? '套用业务复核模板'
    : (isRow && !props.rid ? '新增' : '编辑') + (kind === 'skills' ? ' ' : '') + labels[kind]
const draft = ref(kind === 'template' ? scaffold(props.scene, props.source) : copy(props.scene))
const open = ref(true),
  error = ref(''),
  reading = ref(false)
function getRow() {
  if (!isRow) return null
  const list = kind === 'pages' ? draft.value.app.pages : draft.value[fields[kind]]
  if (props.rid) return list.find((r) => r.rid === props.rid)
  const defaults = {
    flows: { nodes: [], dependencies: [], files: [], steps: '' },
    skills: { resourceIds: [] },
    knowledge: { type: '知识', provider: '', ready: false, files: [], later: false },
    connectors: { type: '连接器', provider: '', ready: false, access: '读', protocol: 'MCP', later: false },
    pages: { fields: '', module: '', priority: 'P0', skillIds: [], manual: false },
  }
  list.push({ rid: uid(kind), name: '', description: '', ...defaults[kind] })
  return list.at(-1)
}
const row = getRow()
if (kind === 'knowledge') row.files ??= []
if (['knowledge', 'connectors'].includes(kind)) row.later ??= false
const resources = (type) => draft.value.resources.filter((r) => r.type === type)
function binding(type) {
  return computed({
    get: () =>
      resources(type)
        .filter((r) => row.resourceIds.includes(r.rid))
        .map((r) => r.rid),
    set: (ids) => {
      row.resourceIds = [
        ...row.resourceIds.filter((id) => !resources(type).some((r) => r.rid === id)),
        ...ids,
      ]
    },
  })
}
const knowledge = binding('知识'),
  connectors = binding('连接器')
const initial = JSON.stringify(draft.value)
const dirty = () => open.value && (reading.value || JSON.stringify(draft.value) !== initial)
async function discard() {
  if (!dirty()) return true
  return ElMessageBox.confirm('已填写的内容还未保存，确定放弃本次修改？', '放弃修改', {
    confirmButtonText: '放弃修改',
    cancelButtonText: '继续编辑',
    type: 'warning',
  })
    .then(() => true)
    .catch(() => false)
}
function warn(e) {
  if (dirty()) {
    e.preventDefault()
    e.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', warn))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))
onBeforeRouteLeave(discard)
onBeforeRouteUpdate(async () => {
  if (!(await discard())) return false
  emit('close')
})
async function close() {
  if (await discard()) {
    open.value = false
    emit('close')
  }
}
const status = props.scene.position.status
async function save() {
  if (reading.value || store.busy) return
  error.value = ''
  if (isRow) {
    row.name = row.name?.trim()
    row.description = row.description?.trim()
  }
  try {
    validatePackage(draft.value)
    if (kind !== 'template' && !dirty()) throw new Error('尚无变更')
  } catch (e) {
    error.value = e.message
    return
  }
  const core = requiresRevision(props.scene, draft.value)
  const fork = core && ['已发布', '审核中'].includes(status)
  const hasTests = store.db.evaluations.some((e) => e.sceneId === props.scene.id && e.rounds.length)
  const changes = []
  if (fork)
    changes.push(
      status === '已发布'
        ? '保留原发布版本 ' +
            props.scene.position.version +
            '，本次修改将创建 ' +
            nextVersion(props.scene.position.version) +
            ' 草稿，需重新提交发布审核。'
        : '本次保存将撤回岗位审核，修改后需重新提交。',
    )
  if (hasTests && (core || props.scene.threshold !== draft.value.threshold))
    changes.push('已有评测结果将保留，新修订需重新评测。')
  if (
    changes.length &&
    !(await ElMessageBox.confirm(changes.join(''), '确认变更影响', {
      confirmButtonText: '确认保存',
      cancelButtonText: '继续编辑',
      type: 'warning',
    }).catch(() => false))
  )
    return
  const ok = await store.run(
    'scene.save',
    { ...draft.value, confirmRevision: fork, changeNote: title + (row ? ' · ' + row.name : '') },
    title + '成功 · ' + props.source.positionName,
  )
  if (ok) {
    open.value = false
    emit('saved', row?.rid)
  }
}
</script>
<template>
  <el-drawer
    v-model="open"
    :title="title"
    :size="kind === 'flows' ? '760px' : '630px'"
    :before-close="close"
    :close-on-click-modal="false"
  >
    <el-form label-position="top" @submit.prevent>
      <template v-if="isRow">
        <el-form-item
          :label="
            kind === 'connectors'
              ? '对接系统或工具名称'
              : kind === 'pages'
                ? '页面名称'
                : kind === 'skills'
                  ? 'Skill 名称'
                  : labels[kind] + '名称'
          "
          required
        >
          <el-input v-model="row.name" maxlength="300" placeholder="请输入名称" autofocus />
        </el-form-item>
        <el-form-item v-if="kind === 'pages'" label="所属模块"
          ><el-input v-model.trim="row.module" maxlength="80" placeholder="如 生产监控"
        /></el-form-item>
        <el-form-item
          :label="
            {
              flows: '流程说明',
              skills: '输入、处理与输出',
              knowledge: '内容说明',
              connectors: '用途及授权边界',
              pages: '功能描述',
            }[kind]
          "
        >
          <el-input type="textarea" v-model="row.description" :rows="3" maxlength="3000" show-word-limit />
        </el-form-item>
      </template>
      <FlowForm v-if="kind === 'flows'" :row="row" :skills="draft.skills" @reading="reading = $event" />
      <template v-if="kind === 'skills'">
        <el-form-item label="关联知识"
          ><el-select
            filterable
            multiple
            clearable
            v-model="knowledge"
            placeholder="选择知识，可多选"
            no-data-text="请在知识页添加资料"
          >
            <el-option
              v-for="r in resources('知识')"
              :key="r.rid"
              :label="r.name"
              :value="r.rid"
            /> </el-select
        ></el-form-item>
        <el-form-item label="关联连接器"
          ><el-select
            filterable
            multiple
            clearable
            v-model="connectors"
            placeholder="选择连接器，可多选"
            no-data-text="请在连接器页登记工具"
          >
            <el-option
              v-for="r in resources('连接器')"
              :key="r.rid"
              :label="r.name"
              :value="r.rid"
            /> </el-select
        ></el-form-item>
        <p class="muted">关联后将纳入本期就绪检查。未获取的知识和未具备的连接器会阻止提交发布审核。</p>
      </template>
      <template v-if="kind === 'knowledge' || kind === 'connectors'">
        <el-form-item label="提供方"
          ><el-input v-model.trim="row.provider" maxlength="120" placeholder="单位、部门或责任人"
        /></el-form-item>
        <template v-if="kind === 'connectors'">
          <el-form-item label="连接器类型"
            ><el-select v-model="row.protocol"
              ><el-option v-for="v in ['MCP', 'API', '业务系统', '其他']" :key="v" :value="v" /></el-select
          ></el-form-item>
          <el-form-item label="读写权限"
            ><el-select v-model="row.access"
              ><el-option
                v-for="v in ['读', '写', '读写', '只读', '写入草稿', '人工确认后写入']"
                :key="v"
                :value="v" /></el-select
          ></el-form-item>
        </template>
        <el-form-item v-else label="知识原件"
          ><DeliveryFiles v-model="row.files" @reading="reading = $event"
        /></el-form-item>
        <el-form-item label="交付范围"
          ><el-radio-group v-model="row.later"
            ><el-radio :value="false">本期</el-radio
            ><el-radio :value="true">后续规划</el-radio></el-radio-group
          >
          <p class="muted">本期已引用的资源即使标记为后续规划，也需就绪。</p>
        </el-form-item>
        <el-checkbox v-model="row.ready">{{
          kind === 'knowledge' ? '已获取知识' : '已具备连接条件'
        }}</el-checkbox>
      </template>
      <template v-if="kind === 'pages'">
        <el-form-item label="关键字段"
          ><el-input v-model="row.fields" maxlength="500" placeholder="例如 井号、来电时间、处理说明"
        /></el-form-item>
        <el-form-item label="优先级"
          ><el-radio-group v-model="row.priority"
            ><el-radio v-for="v in ['P0', 'P1', 'P2']" :value="v" :key="v">{{ v }}</el-radio></el-radio-group
          ></el-form-item
        >
        <el-form-item label="关联 Skill"
          ><el-select
            v-model="row.skillIds"
            multiple
            filterable
            clearable
            no-data-text="请先添加 Skill"
            :disabled="row.manual"
          >
            <el-option v-for="k in draft.skills" :key="k.rid" :value="k.rid" :label="k.name" /> </el-select
          ><el-checkbox v-model="row.manual" :disabled="!!row.skillIds.length"
            >纯人工页面，无需 Skill</el-checkbox
          ></el-form-item
        >
      </template>
      <template v-if="kind === 'app'">
        <el-form-item label="交付方式"
          ><el-select v-model="draft.app.mode"
            ><el-option
              v-for="v in ['独立应用', '嵌入业务系统', '数字员工入口', '仅集成岗位']"
              :key="v"
              :value="v" /></el-select
        ></el-form-item>
        <el-alert
          v-if="draft.app.mode === '仅集成岗位'"
          class="notice"
          type="info"
          :closable="false"
          title="请说明集成对象与交接方式。已有页面和设计稿保留，但不计入本期交付。"
        />
        <el-form-item label="应用名称"
          ><el-input v-model.trim="draft.app.name" maxlength="100"
        /></el-form-item>
        <el-form-item label="使用对象"
          ><el-input v-model.trim="draft.app.audience" maxlength="200" placeholder="使用岗位、组织及范围"
        /></el-form-item>
        <el-form-item label="总体说明"
          ><el-input type="textarea" v-model="draft.app.description" maxlength="3000" :rows="4"
        /></el-form-item>
        <el-form-item label="原型与设计稿"
          ><DeliveryFiles v-model="draft.app.files" @reading="reading = $event"
        /></el-form-item>
      </template>
      <template v-if="kind === 'ontology'">
        <el-form-item label="业务本体与对象关系"
          ><el-input
            v-model="draft.ontology"
            type="textarea"
            :rows="6"
            maxlength="4000"
            placeholder="业务对象、关键属性、关联方式与边界条件"
        /></el-form-item>
      </template>
      <template v-if="kind === 'basic'">
        <el-form-item label="交付备注"
          ><el-input v-model="draft.remark" type="textarea" maxlength="2000" :rows="3"
        /></el-form-item>
        <div class="panel-title">
          <h3>扩展字段</h3>
          <el-button @click="draft.extensions.push({ rid: uid('ext'), name: '', value: '' })"
            ><Plus :size="14" />添加字段</el-button
          >
        </div>
        <div class="actions mt" v-for="(x, i) in draft.extensions" :key="x.rid">
          <el-input
            style="width: 145px"
            maxlength="50"
            v-model.trim="x.name"
            placeholder="字段名（必填）"
          /><el-input
            v-model="x.value"
            maxlength="1000"
            style="flex: 1; min-width: 130px"
            type="textarea"
            autosize
            placeholder="字段值"
          /><el-button link type="danger" @click="draft.extensions.splice(i, 1)">移除</el-button>
        </div>
      </template>
      <template v-if="kind === 'criteria'">
        <el-form-item label="各项评测准确率达标线" required
          ><el-input-number v-model="draft.threshold" :min="1" :max="100" :precision="0" />　%</el-form-item
        >
        <el-form-item label="验收说明"
          ><el-input
            type="textarea"
            :rows="6"
            v-model="draft.criteria"
            maxlength="3000"
            placeholder="约定样本范围、核验步骤与例外处理"
        /></el-form-item>
        <p class="muted">调整达标线会使历史评测失效。验收指标在当前页的指标表与项目计划中同步维护。</p>
      </template>
      <el-alert
        v-if="kind === 'template'"
        class="notice"
        :closable="false"
        title="按现有流程生成待确认的交付草稿，保存后可逐项调整。"
        type="info"
      >
        <p v-for="(k, i) in draft.skills" :key="k.rid">{{ draft.flows[i].name }} → {{ k.name }}</p>
        <p>
          每条流程包含系统读取、数字员工整理和人工复核。{{ draft.app.pages.length }} 个应用页面，{{
            draft.criteria
          }}
        </p>
      </el-alert>
      <PositionForm v-if="kind === 'position' || kind === 'template'" :draft="draft" :source="source" />
    </el-form>
    <template #footer>
      <el-alert v-if="error" type="error" class="notice" :title="error" show-icon @close="error = ''" />
      <el-button @click="close">取消</el-button
      ><el-button type="primary" :disabled="reading" :loading="store.busy" @click="save">{{
        kind === 'template' ? '保存交付包' : '保存'
      }}</el-button>
    </template>
  </el-drawer>
</template>
