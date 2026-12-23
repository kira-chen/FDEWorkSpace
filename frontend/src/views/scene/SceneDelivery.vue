<!-- 交付包：顶部横向 Tab 导航（基本信息 + 8 个板块），下方单内容区，每个板块独立编辑 / 保存 -->
<template>
  <div class="delivery">
    <el-tabs v-model="activeTab" class="delivery-tabs">
      <el-tab-pane v-if="section === 'basic'" label="基本信息" name="basic">
        <section class="sec">
          <el-descriptions :column="2" border>
              <el-descriptions-item label="所属客户"><RefLink :value="scene.customerRef" base="/customers" /></el-descriptions-item>
              <el-descriptions-item label="来源候选岗位"><RefLink :value="scene.candidateRef" base="/candidates" /></el-descriptions-item>
              <el-descriptions-item label="应用岗位">{{ orDash(scene.positionName) }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ fmtTime(scene.updatedAt) }}</el-descriptions-item>
              <el-descriptions-item label="备注" :span="2"><el-input v-if="globalEdit" v-model="basicDraft.remark" type="textarea" :autosize="{ minRows: 3 }" /><span v-else class="pre">{{ orDash(scene.remark) }}</span></el-descriptions-item>
              <el-descriptions-item label="针对痛点" :span="2"><SmartText :value="orDash(scene.painPoint)" /></el-descriptions-item>
              <el-descriptions-item label="预期目标" :span="2">
                <UnconfirmedTag :value="scene.goal" /><SmartText :value="orDash(scene.goal)" />
              </el-descriptions-item>
              <el-descriptions-item v-for="(f, i) in scene.customFields" :key="i" :label="f.label || '未命名字段'" :span="2">
                <span class="pre">{{ orDash(f.value) }}</span>
              </el-descriptions-item>
          </el-descriptions>
        </section>
      </el-tab-pane>
      <el-tab-pane v-for="s in visibleSections" :key="s.key" :name="s.key">
        <template #label>
          {{ s.title }}
          <UnconfirmedTag v-if="s.fields.length === 1 && !s.fields[0].label && !drafts[s.key] && s.key !== 'remark'" :value="scene[s.fields[0].key]" />
        </template>
        <section class="sec">
          <div class="sec-head">
            <div>
              <span v-if="s.hint" class="muted hint">{{ s.hint }}</span>
            </div>
            <div v-if="!readonly && !globalEdit">
              <template v-if="drafts[s.key]">
                <el-button size="small" @click="delete drafts[s.key]">取消</el-button>
                <el-button size="small" type="primary" @click="save(s)">保存</el-button>
              </template>
              <el-button v-else size="small" :icon="Edit" @click="edit(s)">编辑</el-button>
            </div>
          </div>
          <div v-for="f in s.fields" :key="f.key" class="field">
          <div v-if="f.label" class="field-label">{{ f.label }}<UnconfirmedTag v-if="!drafts[s.key]" :value="scene[f.key]" /></div>
          <!-- 业务流程：flowList 动态分组，单独处理 -->
          <template v-if="f.type === 'flowList'">
            <template v-if="drafts[s.key]">
              <div v-for="(flow, fi) in drafts[s.key][f.key]" :key="flow.rid" class="flow-item">
                <div class="flow-item-head">
                  <span class="flow-no">流程 {{ fi + 1 }}</span>
                  <div>
                    <el-button link size="small" type="danger" :disabled="drafts[s.key][f.key].length <= 1" @click="drafts[s.key][f.key].splice(fi, 1)">删除流程</el-button>
                  </div>
                </div>
                <div v-for="ff in FLOW_ITEM_FIELDS" :key="ff.key" class="field">
                  <div class="field-label"><span v-if="ff.required" class="req">*</span>{{ ff.label }}</div>
                  <el-input v-if="ff.type === 'input'" v-model="flow[ff.key]" placeholder="如「接电话」「参数恢复巡检」" />
                  <el-input v-else-if="ff.type === 'textarea'" v-model="flow[ff.key]" type="textarea" :autosize="{ minRows: 2 }" />
                  <AttachmentUpload v-else-if="ff.type === 'files'" v-model="flow[ff.key]" />
                  <InlineEditableTable v-else v-model="flow[ff.key]" :columns="withOptions(ff.columns)" :rid-prefix="ff.rid" :reserved-rids="reserved(ff.rid)" />
                </div>
              </div>
              <el-button class="add" size="small" :icon="Plus" @click="addFlow(s.key)">添加流程</el-button>
            </template>
            <template v-else>
              <el-empty v-if="!scene[f.key].length" description="暂无流程" :image-size="60" />
              <div v-for="(flow, fi) in scene[f.key]" :key="flow.rid" class="flow-item">
                <div class="flow-item-head">
                  <span class="flow-no">流程 {{ fi + 1 }}：{{ flow.name || '未命名' }}</span>
                  <el-button link type="primary" size="small" @click="goEvaluate('flow', flow.rid)">创建评测</el-button>
                </div>
                <div v-for="ff in FLOW_ITEM_FIELDS" :key="ff.key" class="field">
                  <template v-if="ff.key !== 'name'">
                    <div class="field-label">{{ ff.label }}</div>
                    <div v-if="ff.type === 'textarea'" class="pre">{{ flow[ff.key] || '—' }}</div>
                    <AttachmentUpload v-else-if="ff.type === 'files'" :model-value="flow[ff.key]" readonly />
                    <template v-else>
                      <div v-if="ff.stepBar && flow[ff.key].length" class="steps">
                        <div class="legend">
                          <span v-for="e in EXECUTORS" :key="e.value"><i :style="{ background: e.color }" />{{ e.value }}</span>
                        </div>
                        <div class="bar">
                          <template v-for="(st, i) in flow[ff.key]" :key="st.rid">
                            <el-icon v-if="i" class="arrow"><Right /></el-icon>
                            <div class="step" :style="{ borderColor: execColor(st.executor) }">
                              <div class="step-no" :style="{ background: execColor(st.executor) }">{{ i + 1 }}</div>
                              <div>{{ st.name || '未命名' }}</div>
                              <div class="muted">{{ st.executor || '—' }}</div>
                            </div>
                          </template>
                        </div>
                      </div>
                      <ReadonlyTable :data="flow[ff.key]" :columns="ff.columns" :bind-options-of="optionsOf" />
                    </template>
                  </template>
                </div>
              </div>
            </template>
          </template>
          <!-- 编辑态 -->
          <template v-else-if="drafts[s.key]">
            <el-input v-if="f.type === 'textarea'" v-model="drafts[s.key][f.key]" type="textarea" :autosize="{ minRows: 3 }" />
            <AttachmentUpload v-else-if="f.type === 'files'" v-model="drafts[s.key][f.key]" />
            <InlineEditableTable v-else v-model="drafts[s.key][f.key]" :columns="withOptions(f.columns)" :rid-prefix="f.rid" :reserved-rids="reserved(f.rid)" />
          </template>
          <!-- 查看态 -->
          <template v-else>
            <div v-if="f.type === 'textarea'" class="pre">{{ scene[f.key] || '—' }}</div>
            <AttachmentUpload v-else-if="f.type === 'files'" :model-value="scene[f.key]" readonly />
            <template v-else>
              <ReadonlyTable :data="scene[f.key]" :columns="f.columns" :bind-options-of="optionsOf">
                <template v-if="f.key === 'skills'" #extra-column>
                  <el-table-column label="操作" width="100" fixed="right">
                    <template #default="{ row }"><el-button link type="primary" size="small" @click="goEvaluate('skill', row.rid)">创建评测</el-button></template>
                  </el-table-column>
                </template>
              </ReadonlyTable>
            </template>
          </template>
          </div>
        </section>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Edit, Right, Plus } from '@element-plus/icons-vue'
import InlineEditableTable from '@/components/InlineEditableTable.vue'
import AttachmentUpload from '@/components/AttachmentUpload.vue'
import ReadonlyTable from '@/components/ReadonlyTable.vue'
import UnconfirmedTag from '@/components/UnconfirmedTag.vue'
import SmartText from '@/components/SmartText.vue'
import RefLink from '@/components/RefLink.vue'
import { updateScene, BIND_SOURCES } from '@/api/scene'
import { fetchEvaluationByScene } from '@/api/evaluation'
import { EXECUTORS } from '@/utils/enums'
import { fmtTime, orDash } from '@/utils/format'
import { SECTIONS, FLOW_ITEM_FIELDS } from './deliverySections'

const props = defineProps({ scene: { type: Object, required: true }, readonly: Boolean, globalEdit: Boolean, section: { type: String, default: 'all' }, initialTab: { type: String, default: 'basic' } })
const emit = defineEmits(['updated'])
const router = useRouter()
const clone = (v) => JSON.parse(JSON.stringify(v ?? null))
const drafts = reactive({}) // 板块 key → 编辑中的副本
const basicDraft = reactive({ remark: '' })
const activeTab = ref(props.initialTab)
const visibleSections = SECTIONS.filter((item) => props.section !== 'development' || ['flow', 'skills', 'knowledge', 'connectors', 'customDev'].includes(item.key))
const optionsOf = (src) => (props.scene[src] || []).map((r) => ({ rid: r.rid, label: r[BIND_SOURCES[src]] || '未命名' }))
const withOptions = (cols) => cols.map((c) => (c.type === 'bind' ? { ...c, options: optionsOf(c.source) } : c))
// 本卡片中出现过的同前缀 rid（含仍被绑定引用的已删行），新行不复用
const reserved = (p) => (p ? [...JSON.stringify(props.scene).matchAll(new RegExp(`"rid":"(${p}\\d+)"`, 'g'))].map((m) => m[1]) : [])
const execColor = (v) => EXECUTORS.find((e) => e.value === v)?.color || 'var(--c-border)'
function edit(s) {
  drafts[s.key] = Object.fromEntries(s.fields.map((f) => [f.key, clone(props.scene[f.key])]))
}
async function save(s) {
  await updateScene(props.scene.id, drafts[s.key])
  delete drafts[s.key]
  ElMessage.success(`「${s.title}」已保存`)
  emit('updated')
}
watch(() => props.globalEdit, (value) => {
  if (value) { SECTIONS.forEach((section) => edit(section)); basicDraft.remark = props.scene.remark || '' }
  else { Object.keys(drafts).forEach((key) => delete drafts[key]); basicDraft.remark = props.scene.remark || '' }
}, { immediate: true })
async function saveAll() {
  await updateScene(props.scene.id, { remark: basicDraft.remark })
  for (const section of SECTIONS) {
    if (drafts[section.key]) await updateScene(props.scene.id, drafts[section.key])
  }
  Object.keys(drafts).forEach((key) => delete drafts[key])
  emit('updated')
}
defineExpose({ saveAll })
function addFlow(sectionKey) {
  const list = drafts[sectionKey].flowList
  const rids = list.map((f) => f.rid).concat(reserved('FL'))
  const max = rids.reduce((m, rid) => Math.max(m, Number(String(rid || '').slice(2)) || 0), 0)
  list.push({ rid: `FL${max + 1}`, name: '', flowDesc: '', flowSteps: [], flowCharts: [], dataDependencies: [] })
}
function moveFlow(sectionKey, i, d) {
  const list = drafts[sectionKey].flowList
  ;[list[i], list[i + d]] = [list[i + d], list[i]]
}
async function goEvaluate(targetType, targetRid) {
  const workspace = await fetchEvaluationByScene(props.scene.id)
  router.push({ path: `/effects/${workspace.id}`, query: { targetType, targetRid } })
}
</script>

<style scoped>
.delivery { width: 100%; }
.delivery-tabs :deep(.el-tabs__header) { margin-bottom: var(--sp-4); }
.delivery-tabs :deep(.el-tabs__nav-wrap) { overflow-x: auto; }
.sec { padding-top: var(--sp-1); }
.sec-head { display: flex; justify-content: flex-end; align-items: center; margin-bottom: var(--sp-3); min-height: 24px; }
.sec-head > div:first-child { margin-right: auto; }
.hint { font-size: 12px; }
.field { margin-bottom: var(--sp-3); }
.field > .pre { font-size: 14px; }
.field-label { font-size: 13px; color: var(--c-text-2); margin-bottom: var(--sp-1); }
.steps { margin-bottom: var(--sp-3); }
.legend { display: flex; gap: var(--sp-3); font-size: 12px; color: var(--c-text-2); margin-bottom: var(--sp-2); }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; }
.bar { display: flex; align-items: center; gap: var(--sp-2); overflow-x: auto; padding-bottom: var(--sp-2); }
.step { min-width: 110px; border: 2px solid; border-radius: var(--radius); padding: var(--sp-2); text-align: center; font-size: 13px; flex-shrink: 0; }
.step-no { width: 20px; height: 20px; line-height: 20px; border-radius: 50%; color: #fff; margin: 0 auto 4px; font-size: 12px; }
.arrow { color: var(--c-text-3); flex-shrink: 0; }
.flow-item { border: 1px dashed var(--c-border); border-radius: var(--radius); padding: var(--sp-3); margin-bottom: var(--sp-3); }
.flow-item-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-2); }
.flow-no { font-weight: 600; font-size: 14px; }
.req { color: var(--el-color-danger); margin-right: 2px; }
</style>
