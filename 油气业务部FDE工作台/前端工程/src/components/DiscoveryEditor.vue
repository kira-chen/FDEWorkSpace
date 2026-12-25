<script setup>
import { computed, nextTick, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-vue-next'
import { pcTextArr } from 'element-china-area-data'
import { useWorkspace } from '../stores/workspace.js'
import { newCustomer, newCandidate, priorities, readiness } from '../api/discovery.js'
import DeliveryFiles from './DeliveryFiles.vue'

const store = useWorkspace()
const emit = defineEmits(['saved'])
const drawer = ref(false)
const formRef = ref()
const draft = ref({})
const isCustomer = ref(false)
const fixedCustomer = ref(false)
const reading = ref({ flow: false, communication: false })
const pending = computed(() => store.busy || reading.value.flow || reading.value.communication)
const source = ref()
const tasks = ref()
const background = ref()
const attachments = ref()
const sections = computed(() =>
  isCustomer.value
    ? [
        ['基本信息', source.value],
        ['业务与合作背景', background.value],
      ]
    : [
        ['需求来源', source.value],
        ['工作事项', tasks.value],
        ['价值与实施条件', background.value],
        ['调研材料', attachments.value],
      ],
)
const rowKeys = new WeakMap()
let nextKey = 0
function keyOf(value) {
  if (!rowKeys.has(value)) rowKeys.set(value, ++nextKey)
  return rowKeys.get(value)
}
const entityName = computed(() => (isCustomer.value ? '客户' : '候选场景'))
const title = computed(() => (draft.value.id ? '编辑' : '新建') + entityName.value)
const options = computed(() =>
  store.db.customers.filter((c) => !c.deletedAt || c.id === draft.value.customerId),
)
const contacts = computed(
  () => options.value.find((c) => !c.deletedAt && c.id === draft.value.customerId)?.contacts || [],
)
const required = (message) => ({ required: true, whitespace: true, message, trigger: 'blur' })
const selected = (message) => ({ required: true, message, trigger: 'change' })
function checkUniqueName(_, value, done) {
  const duplicate = store.db.customers.some(
    (c) => !c.deletedAt && c.id !== draft.value.id && c.fullName === value.trim(),
  )
  done(duplicate ? new Error('该客户已建档，请核对单位全称') : undefined)
}
function checkUniqueItem(_, value, done) {
  const match = draft.value.workItems.filter((w) => w.item.trim() === value.trim())
  done(value.trim() && match.length > 1 ? new Error('同一候选场景中的工作事项不能重复') : undefined)
}
function checkCustomer(_, value, done) {
  const unavailable =
    draft.value.status !== '已转化' && options.value.some((c) => c.id === value && c.deletedAt)
  done(unavailable ? new Error('请先恢复原客户或更换所属客户') : undefined)
}

let initial = ''

function open(kind, row, customerId = '', fixed = false) {
  fixedCustomer.value = fixed
  isCustomer.value = kind === 'customer'
  const data = isCustomer.value ? newCustomer() : newCandidate(customerId)
  initial = JSON.stringify({ ...data, ...row })
  draft.value = JSON.parse(initial)
  if (isCustomer.value && !draft.value.contacts.length) draft.value.contacts.push({ name: '', dept: '' })
  drawer.value = true
}
defineExpose({ open })

function scrollTo(section) {
  section?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
}

async function addRow(kind) {
  const rows = draft.value[kind]
  rows.push(kind === 'contacts' ? { name: '', dept: '' } : { item: '', pain: '', plan: '' })
  await nextTick()
  const field = formRef.value?.$el.querySelector('[data-row="' + kind + '-' + (rows.length - 1) + '"]')
  scrollTo(field)
  field?.querySelector('input, textarea')?.focus({ preventScroll: true })
}

async function removeRow(kind, index) {
  const rows = draft.value[kind]
  if (rows.length < 2) return
  const row = rows[index]
  if (Object.values(row).some((v) => v?.trim())) {
    const name = row.name || row.item || '第 ' + (index + 1) + ' 行'
    const ok = await ElMessageBox.confirm(
      '保存后将移除「' + name + '」及本行其他信息。',
      kind === 'contacts' ? '移除对接人？' : '移除工作事项？',
      {
        confirmButtonText: '移除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
      },
    ).then(
      () => true,
      () => false,
    )
    if (!ok) return
  }
  rows.splice(index, 1)
}

function moveItem(index, offset) {
  const rows = draft.value.workItems
  const item = rows.splice(index, 1)[0]
  rows.splice(index + offset, 0, item)
  nextTick(() =>
    scrollTo(formRef.value?.$el.querySelector('[data-row="workItems-' + (index + offset) + '"]')),
  )
}

async function switchCustomer(value) {
  if (draft.value.customerId === value) return
  if (draft.value.customerId && Object.values(draft.value.proposer).some((v) => v?.trim())) {
    const ok = await ElMessageBox.confirm(
      '将清空原客户的提出人、部门和岗位，保留调研内容与附件。请确认这些材料属于新客户。',
      '更换所属客户？',
      {
        confirmButtonText: '更换客户',
        cancelButtonText: '取消',
        type: 'warning',
      },
    ).then(
      () => true,
      () => false,
    )
    if (!ok) return
    draft.value.proposer = { name: '', dept: '', position: '' }
  }
  draft.value.customerId = value
}

function suggestContacts(query, done) {
  const search = query.trim().toLowerCase()
  done(contacts.value.filter((p) => p.name.toLowerCase().includes(search)))
}

function useContact(contact) {
  draft.value.proposer = { name: contact.name, dept: contact.dept, position: '' }
}

async function canClose() {
  if (!drawer.value) return true
  if (pending.value) return false
  if (initial === JSON.stringify(draft.value)) return true
  return ElMessageBox.confirm('本次修改尚未保存，关闭后将丢失。', '放弃修改？', {
    confirmButtonText: '放弃修改',
    cancelButtonText: '继续填写',
    type: 'warning',
  }).then(
    () => true,
    () => false,
  )
}
async function dismiss(done) {
  if (await canClose()) {
    if (done) done()
    else drawer.value = false
  }
}
async function leave() {
  if (!(await canClose())) return false
  drawer.value = false
}
onBeforeRouteLeave(leave)
onBeforeRouteUpdate(leave)

async function save() {
  if (pending.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid || pending.value || !drawer.value) return
  const data = draft.value
  const kind = isCustomer.value ? 'customer' : 'candidate'
  const name = isCustomer.value ? data.fullName : data.positionName
  const id = await store.run(
    kind + '.save',
    data,
    (data.id ? '已更新' : '已新增') + entityName.value + '「' + name.trim() + '」',
  )
  if (!id) return
  drawer.value = false
  emit('saved', { kind, id, created: !data.id })
}
</script>

<template>
  <el-drawer
    v-model="drawer"
    :title="title"
    size="min(700px, 100%)"
    :before-close="dismiss"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <nav class="jump" aria-label="表单分区">
      <el-button v-for="[label, target] in sections" :key="label" text @click="scrollTo(target)">{{
        label
      }}</el-button>
    </nav>
    <el-form
      :key="entityName"
      ref="formRef"
      :model="draft"
      label-position="top"
      class="discovery-form"
      scroll-to-error
      :scroll-into-view-options="{ block: 'center' }"
      :disabled="store.busy"
      @submit.prevent
    >
      <template v-if="isCustomer">
        <h3 ref="source">基本信息</h3>
        <div class="two">
          <el-form-item
            label="客户全称"
            prop="fullName"
            :rules="[required('请输入客户全称'), { validator: checkUniqueName, trigger: 'blur' }]"
          >
            <el-input v-model="draft.fullName" maxlength="100" placeholder="填写签约或试点单位全称" />
          </el-form-item>
          <el-form-item label="所在省市" prop="region" :rules="selected('请选择省份和城市')">
            <el-cascader
              v-model="draft.region"
              :options="pcTextArr"
              placeholder="选择省份 / 城市"
              filterable
            />
          </el-form-item>
        </div>
        <div
          v-for="(contact, index) in draft.contacts"
          :key="keyOf(contact)"
          class="two"
          :data-row="'contacts-' + index"
        >
          <el-form-item
            :label="'客户对接人 ' + (index + 1)"
            :prop="'contacts.' + index + '.name'"
            :rules="required('请输入对接人姓名')"
          >
            <el-input v-model="contact.name" placeholder="姓名" maxlength="40" />
          </el-form-item>
          <el-form-item label="所属部门">
            <div class="with-action">
              <el-input v-model="contact.dept" placeholder="如生产运行部" maxlength="80" />
              <el-button
                :disabled="draft.contacts.length === 1"
                :icon="Trash2"
                aria-label="移除对接人"
                @click="removeRow('contacts', index)"
              />
            </div>
          </el-form-item>
        </div>
        <el-button link type="primary" class="add" :icon="Plus" @click="addRow('contacts')"
          >添加对接人</el-button
        >
        <div class="two">
          <el-form-item label="讯飞销售" prop="iflytekSales" :rules="required('请输入讯飞销售姓名')">
            <el-input v-model="draft.iflytekSales" placeholder="销售负责人姓名" maxlength="40" />
          </el-form-item>
          <el-form-item label="讯飞咨询" prop="iflytekConsultant" :rules="required('请输入讯飞咨询姓名')">
            <el-input v-model="draft.iflytekConsultant" placeholder="咨询负责人姓名" maxlength="40" />
          </el-form-item>
        </div>
        <h3 ref="background">业务与合作背景</h3>
        <el-form-item label="主营业务">
          <el-input
            v-model="draft.mainBusiness"
            type="textarea"
            placeholder="主要服务区域、油气业务环节及规模"
            maxlength="2000"
            show-word-limit
          />
        </el-form-item>
        <div class="year-field">
          <el-form-item label="经营年份">
            <el-date-picker v-model="draft.bizYear" type="year" value-format="YYYY" placeholder="选择年份" />
          </el-form-item>
          <el-form-item label="最近一年经营情况">
            <el-input
              v-model="draft.bizStatus"
              type="textarea"
              maxlength="2000"
              show-word-limit
              placeholder="经营情况、重点建设方向等"
            />
          </el-form-item>
        </div>
        <el-form-item label="内部部门划分">
          <el-input
            v-model="draft.departments"
            type="textarea"
            placeholder="相关部门的职责和协作关系"
            maxlength="2000"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="与讯飞的历史合作情况">
          <el-input
            v-model="draft.iflytekHistory"
            type="textarea"
            maxlength="2000"
            show-word-limit
            placeholder="已合作项目、建设成果或潜在机会"
          />
        </el-form-item>
        <el-form-item label="其他备注"
          ><el-input v-model="draft.remark" type="textarea" maxlength="2000" show-word-limit
        /></el-form-item>
      </template>
      <template v-else>
        <h3 ref="source">需求来源</h3>
        <el-alert
          v-if="draft.status === '已转化'"
          type="info"
          :closable="false"
          show-icon
          title="已转化场景不可更换客户。修改应用岗位会同步更新场景名称，已生成的流程、应用和计划保持不变。"
        />
        <el-form-item
          v-if="draft.status === '已放弃'"
          label="放弃原因"
          prop="abandonReason"
          :rules="required('请填写放弃原因')"
        >
          <el-input v-model="draft.abandonReason" type="textarea" maxlength="500" show-word-limit />
        </el-form-item>
        <div class="two">
          <el-form-item
            label="所属客户"
            prop="customerId"
            :rules="[selected('请选择所属客户'), { validator: checkCustomer, trigger: 'change' }]"
          >
            <el-select
              :model-value="draft.customerId"
              @update:model-value="switchCustomer"
              placeholder="选择客户"
              filterable
              :disabled="fixedCustomer || draft.status === '已转化'"
            >
              <el-option
                v-for="item in options"
                :key="item.id"
                :value="item.id"
                :disabled="!!item.deletedAt"
                :label="item.fullName + (item.deletedAt ? '（已删除）' : '')"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="应用岗位" prop="positionName" :rules="required('请填写应用岗位')">
            <el-input v-model="draft.positionName" placeholder="如采油厂中控监控分析师" maxlength="80" />
          </el-form-item>
        </div>
        <div class="three">
          <el-form-item label="提出日期" prop="proposedAt" :rules="selected('请选择提出日期')">
            <el-date-picker
              v-model="draft.proposedAt"
              value-format="YYYY-MM-DD"
              :disabled-date="(date) => date > new Date()"
            />
          </el-form-item>
          <el-form-item label="优先级">
            <el-select v-model="draft.priority"
              ><el-option v-for="p in priorities" :key="p" :value="p"
            /></el-select>
          </el-form-item>
          <el-form-item label="数据条件">
            <el-select v-model="draft.dataReady"
              ><el-option v-for="item in readiness" :key="item" :value="item"
            /></el-select>
          </el-form-item>
        </div>
        <div class="three">
          <el-form-item label="提出人" prop="proposer.name" :rules="required('请填写提出人姓名')">
            <el-autocomplete
              v-model="draft.proposer.name"
              maxlength="40"
              placeholder="姓名"
              value-key="name"
              :fetch-suggestions="suggestContacts"
              :debounce="0"
              @select="useContact"
            >
              <template #default="{ item }"
                >{{ item.name }} <small class="muted">{{ item.dept }}</small></template
              >
            </el-autocomplete>
          </el-form-item>
          <el-form-item label="所属部门"
            ><el-input v-model="draft.proposer.dept" maxlength="80" placeholder="如生产指挥中心"
          /></el-form-item>
          <el-form-item label="所在岗位"
            ><el-input v-model="draft.proposer.position" maxlength="80" placeholder="如值班长"
          /></el-form-item>
        </div>
        <h3 ref="tasks">工作事项与痛点</h3>
        <p v-if="draft.status !== '已转化'" class="muted order-note">
          转化时按下列顺序生成业务流程，流程图归入第一项。
        </p>
        <section
          v-for="(item, index) in draft.workItems"
          :key="keyOf(item)"
          class="work-item"
          :data-row="'workItems-' + index"
        >
          <div class="with-action">
            <el-form-item
              :label="'工作事项 ' + (index + 1)"
              :prop="'workItems.' + index + '.item'"
              :rules="[required('请描述具体工作事项'), { validator: checkUniqueItem, trigger: 'blur' }]"
            >
              <el-input
                v-model="item.item"
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 4 }"
                placeholder="如核对计划停机井的恢复情况"
                maxlength="300"
              />
            </el-form-item>
            <div class="order" v-if="draft.workItems.length > 1">
              <el-button
                :icon="ArrowUp"
                aria-label="上移工作事项"
                title="上移"
                :disabled="!index"
                @click="moveItem(index, -1)"
              />
              <el-button
                :icon="ArrowDown"
                aria-label="下移工作事项"
                title="下移"
                :disabled="index === draft.workItems.length - 1"
                @click="moveItem(index, 1)"
              />
              <el-button
                :icon="Trash2"
                aria-label="移除工作事项"
                title="移除"
                @click="removeRow('workItems', index)"
              />
            </div>
          </div>
          <div class="two">
            <el-form-item label="当前痛点">
              <el-input
                v-model="item.pain"
                type="textarea"
                placeholder="阻碍、频次、耗时或影响"
                maxlength="1000"
                show-word-limit
              />
            </el-form-item>
            <el-form-item label="对应方案">
              <el-input
                v-model="item.plan"
                type="textarea"
                placeholder="初步方案及需人工复核的节点"
                maxlength="1000"
                show-word-limit
              />
            </el-form-item>
          </div>
        </section>
        <el-button link type="primary" class="add" :icon="Plus" @click="addRow('workItems')"
          >添加工作事项</el-button
        >
        <h3 ref="background">价值与实施条件</h3>
        <div class="two">
          <el-form-item label="现状基线">
            <el-input
              v-model="draft.baseline"
              type="textarea"
              placeholder="如每人每日分析 600 条报警，用时 4 小时"
              maxlength="2000"
              show-word-limit
            />
          </el-form-item>
          <el-form-item label="预期价值">
            <el-input
              v-model="draft.expectedValue"
              type="textarea"
              placeholder="如同等处理量下，用时降至 2 小时"
              maxlength="2000"
              show-word-limit
            />
          </el-form-item>
        </div>
        <el-form-item label="需要的解决方案">
          <el-input
            v-model="draft.solutionNeed"
            type="textarea"
            :rows="3"
            maxlength="2000"
            show-word-limit
            placeholder="数据来源、用户输入、分析过程、结果去向和系统边界"
          />
        </el-form-item>
        <h3 ref="attachments">调研材料</h3>
        <el-form-item label="流程图"
          ><DeliveryFiles v-model="draft.flowCharts" @reading="reading.flow = $event"
        /></el-form-item>
        <el-form-item label="交流记录"
          ><DeliveryFiles v-model="draft.commFiles" @reading="reading.communication = $event"
        /></el-form-item>
        <el-form-item label="其他信息"
          ><el-input v-model="draft.otherInfo" type="textarea" maxlength="2000" show-word-limit
        /></el-form-item>
      </template>
    </el-form>
    <template #footer>
      <el-button :disabled="pending" @click="dismiss()">取消</el-button>
      <el-button type="primary" :loading="pending" @click="save">保存{{ entityName }}</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.jump {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  padding-bottom: 8px;
  margin-bottom: 18px;
}
.jump .el-button {
  margin-left: 0;
  padding: 6px 9px;
}
.discovery-form h3,
[data-row] {
  scroll-margin-top: 65px;
}
.order {
  display: flex;
  gap: 4px;
  padding-top: 10px;
}
.order .el-button {
  padding: 6px;
  margin: 0;
}
.discovery-form .el-alert,
.order-note {
  margin-bottom: 14px;
}
.discovery-form :deep(.el-textarea__inner) {
  padding-bottom: 21px;
}

.discovery-form h3 {
  font-size: 15px;
  margin: 8px 0 16px;
}
.discovery-form h3:first-child {
  margin-top: 0;
}
.discovery-form .add {
  margin-bottom: 20px;
}
.discovery-form :deep(.el-cascader),
.discovery-form :deep(.el-autocomplete),
.discovery-form :deep(.el-date-editor) {
  width: 100%;
  min-width: 0;
}
.two,
.three,
.year-field {
  display: grid;
  gap: 0 16px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.year-field {
  grid-template-columns: 148px minmax(0, 1fr);
}
.with-action {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.with-action .el-form-item {
  flex: 1;
}
.work-item {
  background: #f6f8fb;
  border-radius: 8px;
  padding: 14px 16px 0;
  margin-bottom: 12px;
}
@media (max-width: 540px) {
  .work-item .with-action {
    flex-wrap: wrap;
  }
  .work-item .with-action .el-form-item {
    flex-basis: 100%;
  }
  .order {
    padding: 0;
    margin-bottom: 10px;
  }
  .discovery-form h3,
  [data-row] {
    scroll-margin-top: 95px;
  }
  .two,
  .three,
  .year-field {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
