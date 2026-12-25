<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox, ElMessage } from 'element-plus'
import { MonitorPlay, Plus, ArrowRight, SquarePen, FlaskConical, Workflow, Search } from 'lucide-vue-next'
import { sceneTabs as tabs, sceneTab } from '../utils/sceneTabs.js'
import { useWorkspace } from '../stores/workspace.js'
import { locked, copy } from '../api/common.js'
import { usedBy } from '../api/scenes.js'
import { canApply } from '../api/template.js'
import ProjectList from '../components/ProjectList.vue'
import ProjectHead from '../components/ProjectHead.vue'
import SceneEditor from '../components/SceneEditor.vue'
import SceneBasic from '../components/SceneBasic.vue'
import ApplicationPreview from '../components/ApplicationPreview.vue'
import DeliveryFiles from '../components/DeliveryFiles.vue'
import PositionPanel from '../components/PositionPanel.vue'
import PlanStandards from '../components/PlanStandards.vue'

const route = useRoute(),
  router = useRouter(),
  store = useWorkspace()
const s = computed(() => store.db.scenes.find((v) => v.id === route.params.id))
const source = computed(() => store.db.candidates.find((c) => c.id === s.value?.candidateId))
const plan = computed(() => store.db.plans.find((p) => p.sceneId === s.value?.id))
const frozen = computed(() => locked(store.db, s.value.id))
const singular = {
  flows: '业务流程',
  skills: 'Skill',
  knowledge: '知识',
  connectors: '连接器',
  app: '页面功能',
}
const active = computed(() => sceneTab(route.query.tab))
const objectLabel = computed(() => (active.value === 'skills' ? ' Skill' : singular[active.value]))
const edit = ref(),
  preview = ref(false),
  tabbar = ref(),
  panel = ref()
const keyword = ref(''),
  state = ref(''),
  page = ref(1),
  size = ref(10)
const isResource = computed(() => ['knowledge', 'connectors'].includes(active.value))
const rowType = computed(() => (active.value === 'app' ? 'pages' : active.value))
const rows = computed(() => {
  if (!s.value || !Object.hasOwn(singular, active.value)) return []
  if (isResource.value) return s.value.resources.filter((r) => r.type === tabs[active.value])
  if (active.value === 'app') return s.value.app.pages
  return s.value[active.value] || []
})
const matches = computed(() =>
  rows.value.filter(
    (v) =>
      [v.name, v.description, v.provider, v.module, v.fields, v.steps]
        .join(' ')
        .toLowerCase()
        .includes(keyword.value.trim().toLowerCase()) &&
      (!state.value || (state.value === 'ready' ? v.ready : !v.ready)),
  ),
)
const visible = computed(() => matches.value.slice((page.value - 1) * size.value, page.value * size.value))
const filtersByTab = new Map()
watch([keyword, state, size], () => (page.value = 1), { flush: 'sync' })
watch(
  active,
  (current, previous) => {
    filtersByTab.set(previous, {
      keyword: keyword.value,
      state: state.value,
      page: page.value,
      size: size.value,
    })
    const prior = filtersByTab.get(current)
    keyword.value = prior?.keyword || ''
    state.value = prior?.state || ''
    size.value = prior?.size || 10
    page.value = prior?.page || 1
  },
  { flush: 'sync' },
)
watch(matches, () => {
  page.value = Math.min(page.value, Math.max(1, Math.ceil(matches.value.length / size.value)))
})
async function jumpSection(tab) {
  await router.replace({ query: { ...route.query, tab, focus: undefined } })
  await nextTick()
  panel.value?.scrollIntoView?.({ block: 'start' })
}
async function switchTab(tab, focus) {
  if (!Object.hasOwn(tabs, tab)) return
  const sameTarget = focus && focus === route.query.focus
  const failure = await router.replace({ query: { ...route.query, tab, focus } })
  if (sameTarget) return locate(focus)
  if (failure || focus) return
  await nextTick()
  // 长页切到短页时，浏览器可能先缩小滚动距离。以吸顶栏下沿判断操作区是否仍被遮住。
  const content = panel.value
  const bar = tabbar.value
  if (content && bar && content.getBoundingClientRect().top + 1 < bar.getBoundingClientRect().bottom)
    content.scrollIntoView?.({ block: 'start' })
}
async function locate(rid) {
  keyword.value = state.value = ''
  await nextTick()
  const i = rows.value.findIndex((v) => v.rid === rid)
  if (i < 0) return
  page.value = Math.floor(i / size.value) + 1
  await nextTick()
  const el = panel.value?.querySelector('[data-current="true"], .focused-row')
  el?.scrollIntoView?.({ block: 'nearest' })
}
watch(
  () => route.query.focus,
  (id) => {
    if (id && s.value) locate(id)
  },
  { immediate: true, flush: 'post' },
)
function start(kind, rid = '') {
  if (!frozen.value) edit.value = { kind, rid }
}
function saved(rid) {
  const kind = edit.value.kind
  edit.value = null
  if (kind === 'template') jumpSection('position')
  else if (rid) {
    if (matches.value.some((r) => r.rid === rid))
      page.value = 1 + Math.floor(matches.value.findIndex((r) => r.rid === rid) / size.value)
    else {
      keyword.value = state.value = ''
      nextTick(() => locate(rid))
    }
  }
}
const skill = (id) => s.value.skills.find((k) => k.rid === id)?.name
const related = (row, type) =>
  s.value.resources.filter((r) => r.type === type && row.resourceIds.includes(r.rid))
const linkedSkills = (row) => s.value.skills.filter((k) => k.resourceIds.includes(row.rid))
const evaluate = (type, rid) => router.push({ path: '/evaluation/' + s.value.id, query: { type, rid } })
async function remove(row) {
  const references = usedBy(store.db, s.value, row.rid)
  if (references.length)
    return ElMessageBox.alert('以下内容正在使用该项，请先解除关联：' + references.join('、'), '暂不能删除', {
      confirmButtonText: '知道了',
    }).catch(() => false)
  if (active.value === 'flows' && rows.value.length <= 1) return ElMessage.warning('至少保留一条业务流程')
  const status = s.value.position.status
  const change =
    status === '已发布' ? '将保留已发布版本并创建新草稿。' : status === '审核中' ? '将撤回当前审核。' : ''
  const warning = store.db.evaluations.some((t) => t.sceneId === s.value.id && t.rounds.length)
    ? '已有评测需重新执行。'
    : ''
  if (
    !(await ElMessageBox.confirm(
      '确定删除「' + row.name + '」？' + change + warning,
      '删除' + objectLabel.value,
      { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' },
    ).catch(() => false))
  )
    return
  const draft = copy(s.value)
  const list = isResource.value
    ? draft.resources
    : active.value === 'app'
      ? draft.app.pages
      : draft[active.value]
  list.splice(
    list.findIndex((r) => r.rid === row.rid),
    1,
  )
  await store.run(
    'scene.save',
    { ...draft, confirmRevision: true, changeNote: '删除 ' + row.name },
    '已删除' + objectLabel.value + ' · ' + row.name,
  )
}
</script>
<template>
  <ProjectList v-if="!route.params.id" />
  <el-empty v-else-if="!s" description="场景不存在或已移除"
    ><el-button @click="router.push('/scenes')">返回场景卡片</el-button></el-empty
  >
  <template v-else>
    <ProjectHead :scene="s">
      <el-button v-if="s.app.mode !== '仅集成岗位'" :disabled="!s.app.pages.length" @click="preview = true"
        ><MonitorPlay :size="16" />预览应用</el-button
      >
      <el-button v-if="!frozen && canApply(s)" type="primary" @click="start('template')"
        >套用业务复核模板</el-button
      >
      <el-button v-else-if="!frozen" type="primary" @click="start('position')"
        ><SquarePen :size="15" />配置数字员工</el-button
      >
      <el-tag v-else type="info">验收锁定 · 只读</el-tag>
    </ProjectHead>
    <section class="panel scene" aria-label="场景交付包">
      <el-alert v-if="frozen" :closable="false" show-icon class="notice" type="info">
        {{
          s.acceptance.status === '已验收'
            ? '本批次已验收，交付内容已归档。新增需求请从候选池发起。'
            : '验收申请处理中，如需修改请先撤回申请。'
        }}
        <router-link :to="'/acceptance/' + s.id" class="link">查看验收</router-link>
      </el-alert>
      <div class="tabbar" ref="tabbar">
        <el-tabs :model-value="active" @update:model-value="(v) => switchTab(v)">
          <el-tab-pane v-for="(label, k) in tabs" :key="k" :label="label" :name="k" />
        </el-tabs>
      </div>
      <div ref="panel" class="tabbody">
        <div v-if="active === 'app'" class="callout">
          <div class="panel-title">
            <div>
              <h3>
                {{ s.app.name || '应用名称待定' }}　<el-tag>{{ s.app.mode }}</el-tag>
              </h3>
              <p class="mt">使用对象 · {{ s.app.audience || '待指定' }}</p>
            </div>
            <el-button v-if="!frozen" @click="start('app')">编辑应用设计</el-button>
          </div>
          <p>{{ s.app.description || '总体说明待补充' }}</p>
          <div class="mt">原型与设计稿 <DeliveryFiles disabled :model-value="s.app.files" /></div>
          <p v-if="s.app.mode === '仅集成岗位'" class="mt">当前仅集成岗位，页面和设计稿不计入本期验收。</p>
        </div>
        <SceneBasic
          v-if="active === 'basic'"
          :scene="s"
          :source="source"
          :plan="plan"
          :frozen="frozen"
          @edit="start"
          @select="switchTab"
        />
        <template v-else-if="singular[active]">
          <div class="panel-title">
            <h3>
              {{ active === 'app' ? singular.app : tabs[active] }}
              <span class="count">{{ rows.length }}</span>
            </h3>
            <div class="actions filters">
              <el-input
                style="width: 205px"
                v-model="keyword"
                placeholder="搜索名称或说明"
                :prefix-icon="Search"
                clearable
              />
              <el-select
                v-if="isResource"
                style="width: 124px"
                v-model="state"
                placeholder="全部状态"
                clearable
              >
                <el-option :label="active === 'knowledge' ? '已获取' : '已具备'" value="ready" /><el-option
                  :label="active === 'knowledge' ? '未获取' : '未具备'"
                  value="pending"
                />
              </el-select>
              <el-button v-if="!frozen" type="primary" @click="start(rowType)"
                ><Plus :size="15" />新增{{ objectLabel }}</el-button
              >
            </div>
          </div>
          <el-empty
            v-if="!visible.length"
            :image-size="88"
            :description="rows.length ? '暂无匹配记录' : '暂无' + objectLabel"
          >
            <el-button v-if="rows.length" @click="keyword = state = ''">清空筛选</el-button>
            <el-button v-else-if="!frozen" @click="start(rowType)">新增{{ objectLabel }}</el-button>
          </el-empty>
          <template v-else-if="active === 'flows'">
            <article
              class="flow"
              v-for="(f, i) in visible"
              :key="f.rid"
              :data-current="route.query.focus === f.rid"
            >
              <div class="panel-title">
                <h3>
                  <Workflow :size="17" color="#2563eb" />　{{ (page - 1) * size + i + 1 }}. {{ f.name }}
                </h3>
                <div v-if="!frozen" class="actions">
                  <el-button link type="primary" @click="start('flows', f.rid)"
                    ><SquarePen :size="15" />编辑流程</el-button
                  >
                  <el-button link type="primary" @click="evaluate('flow', f.rid)"
                    ><FlaskConical :size="15" />发起流程评测</el-button
                  >
                  <el-button link type="danger" @click="remove(f)">删除</el-button>
                </div>
              </div>
              <p>{{ f.description || '流程说明待补充' }}</p>
              <div class="flowline" v-if="f.nodes.length">
                <template v-for="(n, j) in f.nodes" :key="j">
                  <ArrowRight v-if="j" :size="16" color="#9cacc3" />
                  <div class="node">
                    <el-tag
                      size="small"
                      :type="n.executor === '人工' ? 'success' : n.executor === '系统' ? 'info' : 'primary'"
                      >{{ n.executor }}</el-tag
                    >
                    <b>{{ n.name }}</b>
                    <p>{{ n.action }}</p>
                    <button v-if="n.skillId" class="link" @click="switchTab('skills', n.skillId)">
                      Skill · {{ skill(n.skillId) }}
                    </button>
                    <small v-else-if="n.executor === '数字员工'">尚未绑定 Skill</small>
                  </div>
                </template>
              </div>
              <p v-else class="muted mt">暂未配置执行步骤与人工复核节点。</p>
              <div class="mt">
                <h4>数据依赖</h4>
                <p v-if="!f.dependencies.length">未登记</p>
                <p v-for="(d, j) in f.dependencies" :key="j">
                  <el-tag size="small" :type="d.ready ? 'success' : 'warning'">{{
                    d.ready ? '已就绪' : '待准备'
                  }}</el-tag>　{{ d.name }}　{{ d.note }}
                </p>
              </div>
              <div v-if="f.files.length" class="mt">
                流程图<DeliveryFiles :model-value="f.files" disabled />
              </div>
            </article>
          </template>
          <el-table
            v-else
            :key="active"
            :data="visible"
            row-key="rid"
            :row-class-name="({ row }) => (row.rid === route.query.focus ? 'focused-row' : '')"
          >
            <el-table-column
              :label="
                active === 'connectors'
                  ? '对接系统或工具'
                  : active === 'skills'
                    ? 'Skill 名称'
                    : singular[active] + '名称'
              "
              min-width="168"
            >
              <template #default="{ row }"
                ><button v-if="!frozen" class="link row-name" @click="start(rowType, row.rid)">
                  {{ row.name }}</button
                ><b v-else>{{ row.name }}</b>
                <p v-if="active === 'app'">{{ row.module || '未分模块' }} · {{ row.priority }}</p>
                <p v-if="isResource">
                  {{ row.later ? (linkedSkills(row).length ? '后续规划 · 本期已引用' : '后续规划') : '本期' }}
                </p>
              </template>
            </el-table-column>
            <el-table-column v-if="active === 'connectors'" label="类型 / 读写" min-width="120"
              ><template #default="{ row }">{{ row.protocol }} · {{ row.access }}</template></el-table-column
            >
            <el-table-column
              :label="
                {
                  skills: '输入、处理与输出',
                  knowledge: '内容说明',
                  connectors: '用途及授权边界',
                  app: '功能描述',
                }[active]
              "
              min-width="210"
            >
              <template #default="{ row }"
                ><p>{{ row.description || '—' }}</p>
                <DeliveryFiles v-if="row.files?.length" :model-value="row.files" disabled
              /></template>
            </el-table-column>
            <template v-if="active === 'skills'">
              <el-table-column
                v-for="type in ['知识', '连接器']"
                :key="type"
                :label="'关联' + type"
                min-width="158"
              >
                <template #default="{ row }"
                  ><button
                    v-for="r in related(row, type)"
                    :key="r.rid"
                    class="link relation"
                    @click="switchTab(type === '知识' ? 'knowledge' : 'connectors', r.rid)"
                  >
                    {{ r.name }}
                  </button>
                  <span v-if="!related(row, type).length">—</span>
                </template>
              </el-table-column>
            </template>
            <template v-if="isResource">
              <el-table-column label="提供方" prop="provider" min-width="105"
                ><template #default="{ row }">{{ row.provider || '—' }}</template></el-table-column
              >
              <el-table-column label="状态" width="88"
                ><template #default="{ row }"
                  ><el-tag :type="row.ready ? 'success' : 'warning'">{{
                    active === 'knowledge'
                      ? row.ready
                        ? '已获取'
                        : '未获取'
                      : row.ready
                        ? '已具备'
                        : '未具备'
                  }}</el-tag></template
                ></el-table-column
              >
              <el-table-column label="引用此项的 Skill" min-width="150">
                <template #default="{ row }"
                  ><button
                    v-for="k in linkedSkills(row)"
                    :key="k.rid"
                    class="link relation"
                    @click="switchTab('skills', k.rid)"
                  >
                    {{ k.name }}
                  </button>
                  <span v-if="!linkedSkills(row).length">未引用</span>
                </template>
              </el-table-column>
            </template>
            <template v-if="active === 'app'">
              <el-table-column label="关键字段" prop="fields" min-width="155" />
              <el-table-column label="关联的 Skill" min-width="160"
                ><template #default="{ row }">
                  <button
                    v-for="rid in row.skillIds"
                    :key="rid"
                    class="link relation"
                    @click="switchTab('skills', rid)"
                  >
                    {{ skill(rid) }}
                  </button>
                  <span v-if="!row.skillIds.length">{{ row.manual ? '纯人工' : '待关联' }}</span>
                </template></el-table-column
              >
            </template>
            <el-table-column
              v-if="!frozen"
              label="操作"
              :width="active === 'skills' ? 218 : 110"
              fixed="right"
            >
              <template #default="{ row }">
                <el-button link type="primary" @click="start(rowType, row.rid)">编辑</el-button>
                <el-button v-if="active === 'skills'" link type="primary" @click="evaluate('skill', row.rid)"
                  >发起 Skill 评测</el-button
                >
                <el-button link type="danger" @click="remove(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div class="pager" v-if="matches.length > 5">
            <el-pagination
              v-model:current-page="page"
              v-model:page-size="size"
              :page-sizes="[5, 10, 20, 50]"
              :total="matches.length"
              background
              layout="total,sizes,prev,pager,next,jumper"
            />
          </div>
        </template>
        <template v-else-if="active === 'ontology'">
          <div class="panel-title">
            <h3>业务本体与对象关系</h3>
            <el-button v-if="!frozen" type="primary" @click="start('ontology')">编辑业务本体</el-button>
          </div>
          <p class="callout">{{ s.ontology || '暂未定义业务对象及其关系' }}</p>
        </template>
        <template v-else-if="active === 'criteria'">
          <div class="panel-title">
            <h3>验收约定</h3>
            <el-button v-if="!frozen" type="primary" @click="start('criteria')">编辑验收约定</el-button>
          </div>
          <div class="callout">
            <h3>各项评测准确率 ≥ {{ s.threshold }}%</h3>
            <p class="mt">{{ s.criteria || '验收说明待补充' }}</p>
          </div>
          <PlanStandards :scene="s" :plan="plan" />
          <router-link class="link" :to="'/acceptance/' + s.id"
            >查看验收准备情况 <ArrowRight :size="14"
          /></router-link>
        </template>
        <PositionPanel v-else :scene="s" :frozen="frozen" @edit="start" @select="switchTab" />
      </div>
    </section>
    <SceneEditor
      v-if="edit"
      :kind="edit.kind"
      :rid="edit.rid"
      :scene="s"
      :source="source"
      @close="edit = null"
      @saved="saved"
    />
    <ApplicationPreview v-model="preview" :scene="s" />
  </template>
</template>
<style scoped>
.scene {
  overflow-anchor: none;
  padding-top: 6px;
}
.tabbar {
  position: sticky;
  top: 62px;
  z-index: 6;
  background: white;
  padding-top: 6px;
}
.tabbar :deep(.el-tabs__item) {
  height: 46px;
}
.tabbar :deep(.el-tabs__header) {
  margin-bottom: 0;
}
.tabbody {
  padding-top: 18px;
  min-height: calc(100vh - 155px);
  scroll-margin-top: 115px;
}
.scene :deep(.focused-row) {
  --el-table-tr-bg-color: #eef5ff;
}
.scene :deep(.focused-row),
.flow {
  scroll-margin-top: 125px;
}
.flow[data-current='true'] {
  box-shadow: inset 3px 0 var(--primary);
  padding-left: 13px;
}
.row-name,
.relation,
.node .link {
  overflow-wrap: anywhere;
  display: block;
}
.relation + .relation {
  margin-top: 6px;
}
.node .link {
  margin-top: 8px;
  font-size: 12px;
}
.count {
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
  margin-left: 6px;
}
.scene h4 {
  font-weight: 550;
  margin-bottom: 7px;
}
.scene h3 {
  overflow-wrap: anywhere;
}
@media (max-width: 800px) {
  .tabbar {
    top: 54px;
  }
  .tabbody {
    scroll-margin-top: 107px;
  }
}

.scene p {
  font-size: 13px;
  line-height: 1.8;
  color: #485d78;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.flow {
  padding: 10px 0 22px;
}
.flow + .flow {
  padding-top: 22px;
  border-top: 1px solid var(--line);
}
.flow .panel-title {
  margin-bottom: 6px;
}
.flowline {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  overflow: auto;
}
.node {
  flex: 1;
  min-width: 190px;
  border: 1px solid #e0e8f3;
  background: #f8faff;
  align-self: stretch;
  padding: 15px;
  border-radius: 10px;
  overflow-wrap: anywhere;
}
.node b {
  display: block;
  margin: 7px 0;
  font-weight: 560;
}
.node small {
  display: block;
  font-size: 12px;
  color: var(--muted);
  margin-top: 9px;
}
.callout {
  background: #f4f8ff;
  padding: 18px;
  border-radius: 9px;
  margin-bottom: 16px;
  overflow-wrap: anywhere;
}
</style>
