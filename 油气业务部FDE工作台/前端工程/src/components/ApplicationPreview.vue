<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Cpu,
  LayoutGrid,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-vue-next'
import { previewDefinition, previewValues, previewDraft } from '../api/preview.js'

const props = defineProps({ scene: { type: Object, required: true } })
const visible = defineModel({ type: Boolean, default: false })
const pages = computed(() => (props.scene.app.mode === '仅集成岗位' ? [] : props.scene.app.pages || []))
const body = ref(null)
const menu = ref(null)
const selected = ref(0)
const states = ref([])
const active = computed(() => states.value[selected.value])
const page = computed(() => pages.value[selected.value])
const status = computed(() => active.value?.status)
const editable = computed(() => ['edit', 'returned'].includes(status.value))
const nextPage = computed(() => {
  const next =
    active.value?.definition.kind === 'reception'
      ? 'recovery'
      : active.value?.definition.kind === 'recovery'
        ? 'alarm'
        : ''
  if (!next || !active.value.draft?.well) return -1
  const matches = states.value.flatMap((state, index) =>
    state.definition.kind === next && (state.definition.skills.length || state.definition.manual)
      ? [index]
      : [],
  )
  return matches.length === 1 ? matches[0] : -1
})

function switchPage(index) {
  if (index === selected.value) return
  active.value.offset = body.value?.scrollTop || 0
  selected.value = index
  nextTick(() => {
    if (body.value) body.value.scrollTop = active.value?.offset || 0
    const button = menu.value?.children[index]
    if (
      button &&
      (button.offsetLeft < menu.value.scrollLeft ||
        button.offsetLeft + button.clientWidth > menu.value.scrollLeft + menu.value.clientWidth)
    )
      menu.value.scrollLeft = button.offsetLeft - 20
  })
}

function makeState(item, source) {
  const definition = previewDefinition(props.scene, item)
  return {
    definition,
    values: previewValues(definition, source?.draft),
    status: 'edit',
    reason: '',
    draft: null,
    from: source?.name || '',
    touched: !!source,
    changed: false,
    offset: 0,
    error: '',
    errorField: '',
    sourceText: source?.draft.summary || '',
  }
}
function reset() {
  states.value = pages.value.map((item) => makeState(item))
  selected.value = 0
}

watch(
  visible,
  (open) => {
    if (open) reset()
    else states.value = []
  },
  { immediate: true },
)
watch([() => props.scene.id, () => props.scene.revision], () => {
  if (!visible.value) return
  visible.value = false
  ElMessage.warning('交付包已变更，请重新打开试运行')
})

function hasWork(state) {
  return state.touched || state.status !== 'edit'
}
async function allowDiscard(message, label) {
  return ElMessageBox.confirm(message, label, {
    type: 'warning',
    confirmButtonText: label,
    cancelButtonText: '取消',
  }).catch(() => false)
}

async function closePreview() {
  if (
    states.value.some(hasWork) &&
    !(await allowDiscard('关闭后将清除所有功能的临时输入和复核记录。', '关闭试运行'))
  )
    return
  visible.value = false
}
async function replaceValues(blank = false) {
  const state = active.value
  const label = blank ? '清空' : state.status === 'done' ? '重新试运行' : '填入样例'
  if (
    hasWork(state) &&
    !(await allowDiscard('将替换「' + page.value.name + '」的输入和复核记录，其他功能保持不变。', label))
  )
    return
  if (state !== active.value) return
  const replacement = makeState(page.value)
  if (blank) {
    replacement.values.fill('')
    replacement.changed = true
  }
  states.value[selected.value] = replacement
}

function modified() {
  active.value.touched = true
  active.value.changed = true
  active.value.error = ''
  active.value.errorField = ''
}
async function generate() {
  const state = active.value
  if (!editable.value) return
  const previous = state.status
  state.error = ''
  state.errorField = ''
  state.status = 'running'
  try {
    state.draft = await previewDraft(page.value, state.definition, state.values)
    state.status = 'review'
    state.reason = ''
  } catch (e) {
    state.status = previous
    state.error = e.message || '未能生成草稿，请重试'
    state.errorField = e.field || ''
  }
}
function approve() {
  if (status.value !== 'review' || active.value.draft.missing.length) return
  active.value.status = 'done'
}
async function sendBack() {
  const state = active.value
  const missing = state.draft.missing
  let reason
  if (missing.length) reason = '请补充' + missing.join('、')
  else {
    const answer = await ElMessageBox.prompt('填写需要补充或修正的内容。', '退回修改', {
      inputType: 'textarea',
      inputPlaceholder: '例如，请核对井号和预计恢复时间',
      inputValidator: (value) => (!!value?.trim() && value.length <= 200) || '请填写 1 至 200 字的退回原因',
      confirmButtonText: '退回',
      cancelButtonText: '取消',
    }).catch(() => null)
    if (!answer) return
    reason = answer.value.trim()
  }
  state.reason = reason
  state.status = 'returned'
  state.draft = null
}
async function handoff() {
  const index = nextPage.value
  if (index < 0 || status.value !== 'done') return
  const destination = states.value[index]
  if (
    hasWork(destination) &&
    !(await ElMessageBox.confirm('将替换该功能的临时输入和草稿。', '转至' + pages.value[index].name, {
      type: 'warning',
      confirmButtonText: '继续',
      cancelButtonText: '取消',
    }).catch(() => false))
  )
    return
  if (!visible.value || status.value !== 'done' || nextPage.value !== index) return
  states.value[index] = makeState(pages.value[index], { draft: active.value.draft, name: page.value.name })
  switchPage(index)
}
</script>

<template>
  <el-dialog
    v-model="visible"
    width="min(1030px, 95vw)"
    top="5vh"
    class="app-sandbox"
    title="应用试运行"
    :before-close="closePreview"
    destroy-on-close
    :show-close="false"
    :close-on-click-modal="false"
  >
    <template #header>
      <div class="preview-head">
        <span class="preview-icon"><LayoutGrid :size="21" /></span>
        <div>
          <h2>{{ scene.app.name || '应用试运行' }}</h2>
          <p>
            {{ scene.app.mode }} · {{ scene.app.audience || '未指定使用对象' }} · 交付包 R{{ scene.revision }}
          </p>
        </div>
        <span class="preview-badge">试运行</span>
        <button type="button" aria-label="关闭试运行" class="close" @click="closePreview">
          <X :size="19" />
        </button>
      </div>
    </template>

    <div v-if="active && page" ref="body" class="preview-body">
      <nav ref="menu" aria-label="应用功能">
        <button
          v-for="(item, i) in pages"
          :key="item.rid"
          :aria-pressed="selected === i"
          :title="item.name"
          @click="switchPage(i)"
        >
          {{ item.name }}<CheckCircle2 v-if="states[i]?.status === 'done'" :size="14" />
        </button>
      </nav>
      <div class="sandbox-tip">
        <ShieldCheck :size="16" /> 试运行仅整理样例或自行录入的数据，不连接现场系统。复核结果在关闭时清除。
      </div>
      <div class="preview-columns">
        <section>
          <div class="heading">
            <div class="input-heading">
              <h3>业务信息</h3>
              <el-tag type="info" size="small">{{
                active.from ? '关联记录' : active.changed ? '自行录入' : '业务样例'
              }}</el-tag>
            </div>
            <div v-if="editable" class="actions">
              <button class="link" @click="replaceValues()">填入样例</button>
              <button class="link" @click="replaceValues(true)">清空</button>
            </div>
          </div>
          <p class="description">
            <strong v-if="active.definition.manual">人工处理 · </strong
            ><strong v-if="page.module">{{ page.module }} · </strong
            >{{ page.description || scene.app.description || page.name }}
          </p>
          <el-alert
            v-if="active.reason"
            type="warning"
            :title="'已退回 · ' + active.reason"
            :closable="false"
          />
          <details v-if="active.from" class="evidence" :key="page.rid">
            <summary>查看「{{ active.from }}」已确认记录</summary>
            <p>{{ active.sourceText }}</p>
            <p v-if="active.sourceText.length > 500 && active.definition.kind === 'alarm'">
              来源超过 500 字，请摘录关联事件。
            </p>
          </details>
          <el-form label-position="top" class="input-fields" @submit.prevent="generate">
            <el-form-item
              v-for="(label, i) in active.definition.labels"
              :key="i"
              :label="label"
              :error="label === active.errorField ? active.error : ''"
            >
              <el-input
                v-model="active.values[i]"
                :readonly="!editable"
                type="textarea"
                :autosize="{ minRows: 1, maxRows: 5 }"
                resize="none"
                maxlength="500"
                :placeholder="'请输入' + label"
                @input="modified"
              />
            </el-form-item>
          </el-form>
          <el-alert
            v-if="active.error && !active.errorField"
            :title="active.error"
            type="error"
            :closable="false"
          />
          <el-alert
            v-if="!active.definition.skills.length && !active.definition.manual"
            title="请先在应用设计中为此功能绑定 Skill"
            type="warning"
            :closable="false"
          />
          <el-button
            v-if="editable || status === 'running'"
            class="run"
            type="primary"
            :loading="status === 'running'"
            :disabled="!active.definition.skills.length && !active.definition.manual"
            @click="generate"
            ><Send :size="15" />{{ status === 'running' ? '生成中' : '生成草稿' }}</el-button
          >
          <el-button v-else-if="status === 'done'" class="run" @click="replaceValues()"
            ><RotateCcw :size="15" />重新试运行</el-button
          >
        </section>

        <section class="output" aria-live="polite">
          <div class="heading">
            <h3>处理结果</h3>
            <el-tag v-if="status === 'done'" type="success">已确认</el-tag>
            <el-tag v-else-if="status === 'review'" type="warning">待人工复核</el-tag>
            <el-tag v-else-if="status === 'running'" type="primary">生成中</el-tag>
            <el-tag v-else type="info">{{ active.reason ? '待修改' : '待处理' }}</el-tag>
          </div>
          <el-skeleton v-if="status === 'running'" :rows="5" animated class="skeleton" />
          <div v-else-if="active.draft" class="draft">
            <article>
              <h3>{{ active.draft.title }}</h3>
              <dl>
                <template v-for="entry in active.draft.entries" :key="entry.label">
                  <dt>{{ entry.label }}</dt>
                  <dd :class="{ missing: !entry.value }">{{ entry.value || '待补充' }}</dd>
                </template>
              </dl>
              <div v-if="active.draft.missing.length" class="hint missing">
                请补充缺失信息后重新生成草稿。
              </div>
              <div v-else class="hint">{{ active.draft.suggestion }}</div>
            </article>
            <p class="source">
              来源 ·
              {{
                active.from
                  ? '「' + active.from + '」记录与本次输入'
                  : active.changed
                    ? '本次输入'
                    : '业务样例'
              }}
            </p>
            <div v-if="status === 'review'" class="review actions">
              <el-button @click="sendBack">{{
                active.draft.missing.length ? '返回补录' : '退回修改'
              }}</el-button>
              <el-button type="primary" :disabled="!!active.draft.missing.length" @click="approve"
                ><Check :size="16" />确认草稿</el-button
              >
            </div>
            <div v-else class="confirmed">
              <CheckCircle2 :size="17" />已确认本次草稿
              <el-button v-if="nextPage >= 0" link type="primary" @click="handoff"
                >转至{{ pages[nextPage].name }}<ArrowUpRight :size="15"
              /></el-button>
            </div>
          </div>

          <el-empty
            v-else
            :image-size="62"
            :description="active.reason ? '修改后可重新生成草稿' : '暂无复核草稿'"
          />
          <div class="bindings" v-if="active.definition.skills.length">
            <h4><Cpu :size="15" /> 关联的 Skill</h4>
            <div v-for="k in active.definition.skills" :key="k.rid">
              <strong>{{ k.name }}</strong>
              <p v-if="k.description">{{ k.description }}</p>
            </div>
            <div v-if="active.definition.resources.length">
              <h4>关联资源 · 仅展示配置</h4>
              <p v-for="r in active.definition.resources" :key="r.rid">
                {{ r.type }} · {{ r.name }}<span v-if="r.later">（后续规划 · 本期已引用）</span
                ><span v-if="!r.ready" class="missing">（未就绪）</span>
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
    <el-empty
      v-else
      :description="
        scene.app.mode === '仅集成岗位'
          ? '当前交付范围仅集成岗位，无独立操作页面'
          : '请先在应用设计中添加功能，并为功能绑定 Skill'
      "
    />
  </el-dialog>
</template>

<style scoped>
:global(.app-sandbox.el-dialog) {
  padding: 0;
  border-radius: 15px;
  overflow: hidden;
}
:global(.app-sandbox .el-dialog__header) {
  padding: 0;
}
.preview-head {
  display: flex;
  gap: 13px;
  align-items: center;
  color: white;
  padding: 20px 26px;
  background: linear-gradient(110deg, #142e54, #17477c 68%, #176279);
}
.preview-icon,
.close {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 10px;
}
.preview-icon {
  width: 41px;
  height: 41px;
  background: #ffffff1c;
  border: 1px solid #ffffff30;
  color: #c5efff;
}
.preview-head p {
  color: #cbddf0;
  font-size: 12px;
  margin-top: 3px;
}
.preview-head h2,
.preview-head p,
.preview-body {
  overflow-wrap: anywhere;
}
.preview-badge {
  margin-left: auto;
  padding: 3px 10px;
  border-radius: 5px;
  font-size: 12px;
  background: #ffffff1c;
  color: #d9f3ff;
  white-space: nowrap;
}
.close {
  width: 30px;
  height: 30px;
  color: white;
}
.close:hover {
  background: #ffffff22;
}
.preview-body {
  max-height: calc(90vh - 100px);
  overflow: auto;
  background: #f3f6fa;
  color: var(--text);
}
.preview-body nav {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  gap: 22px;
  background: white;
  padding: 0 26px;
  border-bottom: 1px solid var(--line);
  overflow: auto;
}
nav button {
  height: 48px;
  border-bottom: 2px solid transparent;
  color: #586e89;
  white-space: nowrap;
  max-width: 320px;
  text-overflow: ellipsis;
  overflow: hidden;
  flex-shrink: 0;
}
nav button[aria-pressed='true'] {
  border-color: var(--primary);
  color: var(--primary);
  font-weight: 600;
}
nav button svg {
  margin-left: 6px;
  color: #149270;
}
.input-heading,
.sandbox-tip,
.heading,
.confirmed {
  display: flex;
  align-items: center;
  gap: 7px;
}
.sandbox-tip {
  margin: 14px 24px;
  color: #55728b;
  font-size: 13px;
}
.preview-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr);
  gap: 16px;
  padding: 0 22px 22px;
}
section {
  padding: 20px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
  min-width: 0;
}
.heading {
  justify-content: space-between;
  flex-wrap: wrap;
  min-height: 25px;
}
.heading button {
  font-size: 13px;
}
.description,
.source {
  color: #70839b;
  font-size: 13px;
  line-height: 1.6;
}
.description {
  margin: 9px 0 14px;
}
.input-fields {
  margin-top: 12px;
}
.input-fields :deep(.el-form-item) {
  margin-bottom: 12px;
}
.input-fields :deep(.is-error) {
  margin-bottom: 23px;
}
.input-fields :deep(.el-form-item__label) {
  font-size: 13px;
  margin-bottom: 4px;
}
.input-fields :deep(textarea) {
  padding: 8px 11px;
  font-size: 13px;
  line-height: 1.5;
}

.bindings,
.evidence {
  border-top: 1px solid var(--line);
  padding-top: 14px;
  margin-top: 14px;
  color: #60728b;
  font-size: 13px;
  line-height: 1.65;
}
.evidence {
  border-top: 0;
  padding: 10px 12px;
  background: #f3f6fb;
  border-radius: 6px;
  white-space: pre-wrap;
}
.evidence summary {
  cursor: pointer;
  color: var(--primary);
}
.bindings h4 {
  font-weight: 500;
  margin-bottom: 5px;
}
.bindings strong {
  color: var(--text);
  font-weight: 550;
}
.bindings > div + div {
  margin-top: 12px;
}
.run {
  width: 100%;
  margin-top: 16px;
}
.skeleton {
  margin-top: 28px;
}
article {
  background: #f7faff;
  border: 1px solid #dbe7f6;
  border-radius: 10px;
  padding: 18px;
  margin: 16px 0;
}
article h3 {
  color: #224d89;
}
dl {
  display: grid;
  grid-template-columns: minmax(60px, 25%) 1fr;
  gap: 10px;
  font-size: 13px;
  line-height: 1.7;
}
dt {
  color: #617a95;
}
dd {
  margin: 0;
  white-space: pre-wrap;
}
.hint {
  border-top: 1px solid #dee7f4;
  padding-top: 12px;
  font-size: 13px;
  line-height: 1.7;
}
.missing {
  color: #b76b1e;
}
.source {
  margin-top: 6px;
  font-size: 12px;
}
.review,
.confirmed {
  margin-top: 18px;
}
.review {
  justify-content: flex-end;
}
.confirmed {
  padding: 12px;
  color: #088466;
  background: #eaf8f2;
  border-radius: 8px;
  flex-wrap: wrap;
  font-size: 13px;
}
.confirmed button {
  margin-left: auto;
}
@media (max-width: 760px) {
  .preview-columns {
    grid-template-columns: minmax(0, 1fr);
    padding: 0 12px 12px;
  }
  .preview-head,
  section {
    padding: 15px;
  }
  .preview-badge {
    display: none;
  }
  .close {
    margin-left: auto;
  }
}
</style>
