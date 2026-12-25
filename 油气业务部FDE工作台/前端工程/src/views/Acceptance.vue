<script setup>
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { CheckCircle2, CircleDashed, ChevronRight, Send, ClipboardCheck, FileDown } from 'lucide-vue-next'
import { ElMessageBox, ElMessage } from 'element-plus'
import { dateTime, sceneName } from '../api/common.js'
import { gates } from '../api/scenes.js'
import { evaluationStats, evaluationTarget } from '../api/evaluation.js'
import { useWorkspace } from '../stores/workspace.js'
import { download } from '../utils/download.js'
import {
  acceptanceBatches,
  accuracy,
  deliveredResources,
  deliveryPackage,
  eventName,
  report,
  standardChecked,
} from '../utils/report.js'
import ProjectList from '../components/ProjectList.vue'
import ProjectHead from '../components/ProjectHead.vue'
import AcceptanceMaterials from '../components/AcceptanceMaterials.vue'
import Stage from '../components/Stage.vue'

const store = useWorkspace()
const route = useRoute()
const scene = computed(() => store.db.scenes.find((v) => v.id === route.params.id))
const acceptance = computed(() => scene.value.acceptance)
const batches = computed(() => acceptanceBatches(acceptance.value))
const latest = computed(() => batches.value[0])
const recentEvent = computed(() => latest.value.events.at(-1))
const page = ref(1)
const selected = ref(null)
const pending = computed(() => acceptance.value.status === '待验收')
const locked = computed(() => pending.value || acceptance.value.status === '已验收')
// 待验收和已验收只认当次提交的材料。退回、撤回后，准备区立即恢复显示当前交付内容。
const scope = computed(() => (locked.value ? latest.value.snapshot : scene.value))
const resources = computed(() => deliveredResources(scope.value))
const currentPlan = computed(() => store.db.plans.find((p) => p.sceneId === scene.value.id))
const standards = computed(() => {
  const items = locked.value ? scope.value.plan.standards : currentPlan.value.standards
  return Array.isArray(items) ? items : []
})
const checks = computed(() => gates(store.db, scene.value))
const ready = computed(() => checks.value.every((g) => g.ok))
const canPass = computed(() => ready.value && scope.value.revision === scene.value.revision)
const tests = computed(() =>
  locked.value
    ? scope.value.tests
    : store.db.evaluations
        .filter((t) => t.sceneId === scene.value.id)
        .map((t) => ({
          name: t.name,
          target: evaluationTarget(t, scene.value)?.name || t.targetName + '（已移除）',
          round: t.rounds.length,
          ...evaluationStats(t, scene.value),
          currentTotal: t.cases.length,
        })),
)
const dialog = ref('')
const actor = ref('')
const note = ref('')
const checked = ref([])
const errors = ref({})
const confirming = ref(false)
const labels = { submit: '提交验收', pass: '验收通过', return: '退回整改', withdraw: '撤回申请' }
const actorLabels = { submit: '提交人', pass: '客户验收代表', return: '客户验收代表', withdraw: '撤回人' }
const notes = { submit: '交付说明', pass: '验收意见', return: '整改要求', withdraw: '撤回原因' }
const placeholders = {
  submit: '说明本次交付内容、验证范围及上次整改情况',
  pass: '说明核对的材料、验证结果和验收结论',
  return: '说明未达标项、问题依据和重新提交的要求',
  withdraw: '说明需要补充或修正的材料',
}
const hints = {
  submit: '提交后锁定来源候选、交付包、项目计划与评测结果，保留本次提交材料。',
  pass: '通过后本次交付只读，不能撤回。正式签章以双方确认的文件为准。',
  return: '退回后可修改交付内容，保留本次提交材料和整改要求。',
  withdraw: '撤回后可修改交付内容，保留本次提交材料和撤回记录。',
}
const initialActor = ref('')
function show(action) {
  actor.value = initialActor.value = ['pass', 'return'].includes(action) ? '' : scene.value.owner
  note.value = ''
  errors.value = {}
  checked.value = []
  dialog.value = action
}
async function discardDialog() {
  if (dialog.value && (store.busy || confirming.value)) return false
  if (dialog.value && (initialActor.value !== actor.value || note.value || checked.value.length)) {
    const discard = await ElMessageBox.confirm('关闭后将丢弃本次填写的内容。', '放弃填写', {
      confirmButtonText: '放弃填写',
      cancelButtonText: '继续填写',
      type: 'warning',
    }).catch(() => false)
    if (!discard) return false
  }
  dialog.value = ''
  return true
}
onBeforeRouteLeave(discardDialog)
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || discardDialog())
watch(
  () => route.params.id,
  () => {
    page.value = 1
    selected.value = null
  },
)
async function confirm() {
  if (confirming.value || store.busy) return
  const key = dialog.value
  errors.value = {}
  if (!actor.value.trim() || actor.value.trim().length > 40)
    errors.value.actor = '请填写 1 至 40 字的' + actorLabels[key]
  if (!note.value.trim() || note.value.trim().length > 1000)
    errors.value.note = '请填写 1 至 1000 字的' + notes[key]
  if (key === 'pass' && checked.value.length !== standards.value.length)
    errors.value.checks = '请逐项核对验收指标'
  if (Object.keys(errors.value).length) return
  const payload = { id: scene.value.id, actor: actor.value.trim(), note: note.value.trim() }
  if (key === 'pass')
    payload.checks = standards.value.map(({ metric, target, method }) => ({
      metric,
      target,
      method,
      ok: true,
    }))
  confirming.value = true
  try {
    const ok = await ElMessageBox.confirm(hints[key], labels[key] + ' · ' + scope.value.position.version, {
      type: 'warning',
      confirmButtonText: '确认' + labels[key],
      cancelButtonText: '再检查一下',
    }).catch(() => false)
    if (!ok) return
    const saved = await store.run(
      'acceptance.' + key,
      payload,
      labels[key] + ' · ' + sceneName(store.db, scene.value.id),
    )
    if (saved) {
      dialog.value = ''
      page.value = 1
    } else
      errors.value.form = store.stale ? '记录已变更，请刷新后重新核对' : '未保存，请检查当前验收状态后重试'
  } finally {
    confirming.value = false
  }
}
function exportBatch(batch, markdown = false) {
  const { snapshot, events, number } = batch
  const name = snapshot.name + '-R' + snapshot.revision + '-第' + number + '次提交'
  try {
    if (markdown)
      download(
        name + '-验收单.md',
        report(snapshot, [...events].reverse(), number),
        'text/markdown;charset=utf-8',
      )
    else download(name + '-交付包.json', deliveryPackage(batch))
  } catch {
    ElMessage.error('下载失败，请检查浏览器下载设置后重试')
  }
}
</script>

<template>
  <ProjectList acceptance v-if="!route.params.id" />
  <el-empty v-else-if="!scene" description="此交付项目已不存在">
    <el-button @click="$router.push('/acceptance')">返回交付验收</el-button>
  </el-empty>
  <template v-else>
    <ProjectHead :scene="scene" acceptance>
      <el-button v-if="latest" @click="exportBatch(latest, true)"
        ><FileDown :size="16" />下载最近验收单</el-button
      >
      <template v-if="pending">
        <el-button @click="show('withdraw')">撤回申请</el-button>
        <el-button type="danger" plain @click="show('return')">退回整改</el-button>
        <el-button type="primary" :disabled="!canPass" @click="show('pass')"
          ><ClipboardCheck :size="16" />验收通过</el-button
        >
      </template>
      <el-button v-else-if="!locked" type="primary" :disabled="!ready" @click="show('submit')"
        ><Send :size="16" />提交验收</el-button
      >
    </ProjectHead>

    <div class="stack acceptance">
      <section v-if="latest" class="panel latest" :class="{ returned: latest.status === '已退回' }">
        <div>
          <div class="actions">
            <Stage :value="latest.status" />
            <strong>第 {{ latest.number }} 次提交 · R{{ latest.snapshot.revision }}</strong>
            <span class="muted">{{ recentEvent.actor }} · {{ dateTime(recentEvent.at) }}</span>
          </div>
          <p class="detail">
            {{
              pending
                ? '交付说明'
                : latest.status === '已退回'
                  ? '整改要求'
                  : latest.status === '已撤回'
                    ? '撤回原因'
                    : '验收意见'
            }}　{{ recentEvent.note }}
          </p>
        </div>
        <el-button @click="selected = latest">{{ locked ? '查看本次材料' : '查看上次材料' }}</el-button>
      </section>
      <el-alert
        v-if="pending && !canPass"
        title="当前条件已变化，请先恢复来源档案或退回整改"
        type="warning"
        show-icon
        :closable="false"
      />
      <div class="columns">
        <section class="panel">
          <div class="panel-title">
            <h2>{{ acceptance.status === '已验收' ? '当前关联状态' : '验收准备检查' }}</h2>
            <el-tag :type="ready ? 'success' : 'warning'"
              >{{ checks.filter((g) => g.ok).length }} / {{ checks.length }} 项就绪</el-tag
            >
          </div>
          <router-link v-for="g in checks" :key="g.name" class="gate" :to="g.url">
            <component
              :is="g.ok ? CheckCircle2 : CircleDashed"
              :size="17"
              :color="g.ok ? '#079774' : '#dc8622'"
            />
            <b>{{ g.name }}</b><span>{{ g.info }}</span
            ><ChevronRight :size="15" />
          </router-link>
          <p class="muted mt">
            {{
              locked
                ? '交付内容已锁定。客户档案后续变更不影响已提交的材料。'
                : ready
                  ? '各项已就绪，可提交客户验收。'
                  : '点击未就绪项，前往对应模块补充材料。'
            }}
          </p>
        </section>
        <section class="panel">
          <div class="panel-title">
            <h2>{{ locked ? '本次提交范围' : '当前交付范围' }}</h2>
            <router-link class="link" :to="'/scenes/' + scene.id"
              >查看交付包 <ChevronRight :size="15"
            /></router-link>
          </div>
          <h3>{{ scope.position.code || '岗位编号待配置' }} · {{ scope.position.version }}</h3>
          <p class="detail">
            {{ scope.flows.length }} 条流程 · {{ scope.skills.length }} 个 Skill ·
            {{ resources.filter((r) => r.type === '知识').length }} 项知识 ·
            {{ resources.filter((r) => r.type === '连接器').length }} 个连接器
          </p>
          <h3>{{ scope.app.mode === '仅集成岗位' ? scope.app.mode : scope.app.name || '应用待配置' }}</h3>
          <p class="detail" v-if="scope.app.mode !== '仅集成岗位'">
            {{ scope.app.mode }} · {{ scope.app.audience || '未指定使用对象' }}
          </p>
          <p v-else class="detail">{{ scope.app.description || '集成说明待补充' }}</p>
          <div class="actions tags" v-if="scope.app.mode !== '仅集成岗位' && scope.app.pages.length">
            <el-tag v-for="p in scope.app.pages" :key="p.rid"
              >{{ p.name }}{{ p.manual && !p.skillIds?.length ? ' · 纯人工' : '' }}</el-tag
            >
          </div>
          <h3>验收约定</h3>
          <p class="detail">{{ scope.criteria || '待补充' }}</p>
        </section>
      </div>

      <section class="panel">
        <div class="panel-title">
          <h2>验收指标</h2>
          <router-link class="link" :to="'/plans/' + currentPlan.id">查看项目计划</router-link>
        </div>
        <el-table
          :data="standards"
          :empty-text="locked ? '本次提交未留存分项指标，请按验收约定核对' : '请在项目计划中补充验收指标'"
        >
          <el-table-column label="指标" prop="metric" min-width="155" />
          <el-table-column label="目标值" prop="target" min-width="165" />
          <el-table-column label="验证方式" prop="method" min-width="240" />
          <el-table-column v-if="acceptance.status === '已验收'" label="核对结果" width="116">
            <template #default="{ $index }">{{
              standardChecked(standards[$index], recentEvent.checks?.[$index]) ? '已核对' : '未记录'
            }}</template>
          </el-table-column>
        </el-table>
      </section>

      <section class="panel">
        <div class="panel-title">
          <div class="actions">
            <h2>评测依据</h2>
            <span class="muted">每项准确率 ≥ {{ scope.threshold }}%</span>
          </div>
          <router-link class="link" :to="'/evaluation/' + scene.id">查看成效分析</router-link>
        </div>
        <el-table :data="tests" empty-text="至少创建并通过一项评测，方可提交验收">
          <el-table-column label="测试集" prop="name" min-width="148" />
          <el-table-column label="评测对象" prop="target" min-width="156" />
          <el-table-column label="最新轮次" width="128"
            ><template #default="{ row }">{{
              row.round
                ? '第 ' + row.round + ' 轮' + (row.valid === false ? '（历史）' : '')
                : locked
                  ? '未记录'
                  : '待执行'
            }}</template></el-table-column
          >
          <el-table-column label="正确 / 总数" width="112"
            ><template #default="{ row }"
              >{{ row.round && row.valid !== false ? (row.correct ?? '—') : '—' }} /
              {{ row.currentTotal ?? row.total ?? '—' }}</template
            ></el-table-column
          >
          <el-table-column :label="locked ? '提交时准确率' : '当前准确率'" width="120"
            ><template #default="{ row }">{{
              row.valid === false ? '—' : accuracy(row)
            }}</template></el-table-column
          >
          <el-table-column label="结论" width="116"
            ><template #default="{ row }"
              ><el-tag :type="row.passed ? 'success' : 'warning'">{{
                row.status || '未记录'
              }}</el-tag></template
            ></el-table-column
          >
        </el-table>
      </section>

      <section class="panel">
        <div class="panel-title">
          <h2>验收记录</h2>
          <span class="muted">共 {{ batches.length }} 次提交</span>
        </div>
        <el-empty v-if="!batches.length" :image-size="55" description="提交后将在此保留本次材料与验收意见" />
        <article v-for="batch in batches.slice((page - 1) * 5, page * 5)" :key="batch.number" class="batch">
          <div class="panel-title">
            <div class="actions">
              <strong>第 {{ batch.number }} 次提交</strong>
              <Stage :value="batch.status" />
              <span class="muted"
                >R{{ batch.snapshot.revision }} · {{ batch.snapshot.position.version || '版本未记录' }}</span
              >
            </div>
            <div class="actions">
              <el-button link type="primary" @click="selected = batch">查看材料</el-button>
              <el-button link type="primary" @click="exportBatch(batch)">下载交付包</el-button>
              <el-button link type="primary" @click="exportBatch(batch, true)">下载验收单</el-button>
            </div>
          </div>
          <div class="event" v-for="(event, i) in batch.events" :key="i">
            <div class="actions">
              <b>{{ eventName(event) }}</b>{{ event.actor
              }}<span class="muted">{{ dateTime(event.at) }}</span>
            </div>
            <p class="detail">{{ event.note }}</p>
          </div>
        </article>
        <div class="pager" v-if="batches.length > 5">
          <el-pagination
            v-model:current-page="page"
            :page-size="5"
            :total="batches.length"
            layout="prev, pager, next"
            background
          />
        </div>
      </section>
    </div>
    <AcceptanceMaterials v-if="selected" :batch="selected" @close="selected = null" @download="exportBatch" />
    <el-dialog
      :model-value="!!dialog"
      :title="labels[dialog]"
      width="550px"
      top="6vh"
      :close-on-click-modal="false"
      :before-close="discardDialog"
      destroy-on-close
    >
      <div v-if="dialog" class="form-content">
        <strong
          >{{ locked ? scope.customer + ' · ' + scope.name : sceneName(store.db, scene.id) }} · R{{
            scope.revision
          }}
          · {{ scope.position.version }}</strong
        >
        <p class="detail">{{ hints[dialog] }}</p>
        <el-form label-position="top" @submit.prevent="confirm">
          <el-form-item :label="actorLabels[dialog]" required :error="errors.actor">
            <el-input
              v-model="actor"
              maxlength="40"
              :placeholder="'请输入' + actorLabels[dialog]"
              @input="errors.actor = ''"
            />
          </el-form-item>
          <el-form-item :label="notes[dialog]" required :error="errors.note">
            <el-input
              v-model="note"
              type="textarea"
              :rows="4"
              maxlength="1000"
              show-word-limit
              :placeholder="placeholders[dialog]"
              @input="errors.note = ''"
            />
          </el-form-item>
          <el-form-item
            v-if="dialog === 'pass' && standards.length"
            label="逐项核对"
            required
            :error="errors.checks"
          >
            <el-checkbox-group v-model="checked" class="certify" @change="errors.checks = ''">
              <el-checkbox v-for="(item, i) in standards" :key="i" :value="i">
                <strong>{{ item.metric }} · {{ item.target }}</strong>
                <span>{{ item.method }}</span>
              </el-checkbox>
            </el-checkbox-group>
          </el-form-item>
          <el-alert v-if="errors.form" :title="errors.form" type="error" :closable="false" />
        </el-form>
      </div>
      <template #footer>
        <el-button :disabled="confirming" @click="discardDialog">取消</el-button>
        <el-button
          :type="dialog === 'return' ? 'danger' : 'primary'"
          :loading="confirming"
          @click="confirm"
          >{{ labels[dialog] }}</el-button
        >
      </template>
    </el-dialog>
  </template>
</template>
<style scoped>
.acceptance,
.form-content {
  overflow-wrap: anywhere;
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 18px;
}
.gate {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  color: #566983;
}
.gate b {
  flex-shrink: 0;
  font-weight: 550;
  color: var(--text);
}
.gate span {
  margin-left: auto;
  text-align: right;
}
.gate:hover {
  color: var(--primary);
}
.detail {
  margin: 7px 0 15px;
  line-height: 1.75;
  font-size: 13px;
  color: #50617a;
  white-space: pre-wrap;
}
.tags {
  margin: 10px 0 18px;
}
.tags .el-tag {
  white-space: normal;
  height: auto;
  padding: 5px 8px;
  line-height: 1.5;
}
.latest {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  border-left: 3px solid var(--primary);
}
.latest.returned {
  border-left-color: var(--el-color-warning);
}
.latest .detail,
.panel > .detail:last-child {
  margin-bottom: 0;
}
.batch + .batch {
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
.event {
  border-left: 1px solid #d9e6fa;
  margin-left: 4px;
  padding: 0 0 15px 18px;
  position: relative;
  font-size: 13px;
}
.event .detail {
  margin: 5px 0 0;
}
.event::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--primary);
  position: absolute;
  top: 6px;
  left: -5px;
}
.event:last-child {
  border-left-color: transparent;
}
.form-content {
  max-height: calc(88vh - 145px);
  overflow: auto;
  padding: 2px 6px;
}
.certify {
  display: grid;
  gap: 8px;
  width: 100%;
}
.certify :deep(.el-checkbox) {
  display: flex;
  align-items: flex-start;
  height: auto;
  white-space: normal;
  margin: 0;
  padding: 9px 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
}
.certify :deep(.el-checkbox__input) {
  margin-top: 4px;
}
.certify :deep(.el-checkbox__label) {
  font-size: 13px;
  line-height: 1.7;
  min-width: 0;
}
.certify span {
  display: block;
  color: #60738c;
}
@media (max-width: 1000px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 680px) {
  .latest {
    flex-direction: column;
    align-items: flex-start;
  }
  .batch .panel-title {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
