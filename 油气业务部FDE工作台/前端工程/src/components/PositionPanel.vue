<script setup>
import { computed, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import {
  CheckCircle2,
  CircleDashed,
  ArrowRight,
  RadioTower,
  ChartSpline,
  Files,
  Waypoints,
} from 'lucide-vue-next'
import { dateTime, sceneName } from '../api/common.js'
import { readiness, resourceGapTab } from '../api/scenes.js'
import { positionChecks, symbols } from '../api/position.js'
import { useWorkspace } from '../stores/workspace.js'
import Stage from './Stage.vue'
const props = defineProps({ scene: Object, frozen: Boolean })
defineEmits(['edit', 'select'])
const store = useWorkspace(),
  archive = ref()
const icons = [RadioTower, ChartSpline, Files, Waypoints]
const p = computed(() => props.scene.position)
const checks = computed(() => {
  const details = [
    ['flows', '每条流程至少有一步人工复核'],
    ['skills', '请补全 Skill 说明，并为每条流程关联 Skill'],
    [resourceGapTab(props.scene), '核对资源与流程的数据依赖'],
    ['app', '补全使用对象、页面描述和关联的 Skill，或填写集成说明'],
    ['position', '填写平台岗位编号和 SOP'],
    ['criteria', '写明样本范围与验收方式'],
  ]
  const result = readiness(props.scene).map((g, i) => ({ ...g, tab: details[i][0], tip: details[i][1] }))
  const gaps = positionChecks(props.scene).filter((x) => !x.ok)
  if (gaps.length) {
    result[4].ok = false
    const missing = [...(!p.value.code ? ['岗位编号'] : []), ...gaps.map((x) => x.label)]
    result[4].tip = '缺少' + missing.map((label) => '「' + label + '」').join('、')
  }
  if (props.scene.flows.some((f) => f.nodes.some((n) => n.executor === '数字员工' && !n.skillId)))
    Object.assign(result[1], { ok: false, tab: 'flows', tip: '数字员工步骤尚未关联 Skill' })
  return result
})
const actions = {
  submit: ['提交发布审核', '确认岗位与交付范围已核对。提交后在这里登记数字员工平台的审核结果。'],
  withdraw: ['撤回审核', '撤回后岗位恢复为待配置，可修改并重新提交。'],
  publish: ['登记发布通过', '请依据数字员工平台的审核回执登记。确认此岗位版本已通过审核并发布。'],
  reject: ['登记驳回', '请填写岗位管理员的驳回原因。'],
  upgrade: ['开启新版本', '原发布版本将保留。新版本需重新发布并复测，请填写变更说明。'],
}
async function transition(key) {
  const [title, desc] = actions[key]
  const result = await ElMessageBox.prompt(desc, title, {
    inputType: 'textarea',
    inputPlaceholder: '填写操作说明',
    inputValidator: (v) =>
      ['reject', 'upgrade'].includes(key) && !v?.trim()
        ? '请填写说明'
        : v?.length > 500
          ? '不超过 500 字'
          : true,
    confirmButtonText: title,
    cancelButtonText: '取消',
  }).catch(() => null)
  if (result)
    await store.run(
      'scene.' + key,
      { id: props.scene.id, revision: props.scene.revision, note: result.value },
      title + ' · ' + sceneName(store.db, props.scene.id),
    )
}
const fields = {
  description: '岗位描述',
  claim: '领用页文案',
  questions: '示例问题',
  sop: '岗位 SOP',
  intake: '采集字段',
  automation: '自动化任务',
}
</script>
<template>
  <div class="release">
    <div class="panel-title">
      <div class="actions">
        <component :is="icons[symbols.indexOf(p.icon)] || Waypoints" :size="21" color="#2563eb" />
        <h3>{{ p.name || '平台岗位待配置' }}</h3>
        <span class="muted">{{ p.code || '未登记编号' }} · {{ p.version }}</span
        ><Stage :value="p.status" />
      </div>
      <div class="actions" v-if="!frozen">
        <el-button @click="$emit('edit', 'position')">编辑岗位配置</el-button>
        <template v-if="p.status === '审核中'"
          ><el-button @click="transition('withdraw')">撤回审核</el-button
          ><el-button plain type="danger" @click="transition('reject')">登记驳回</el-button
          ><el-button type="primary" @click="transition('publish')">登记发布通过</el-button></template
        >
        <el-button v-else-if="p.status === '已发布'" type="primary" plain @click="transition('upgrade')"
          >开启新版本</el-button
        >
        <el-button v-else type="primary" :disabled="!checks.every((c) => c.ok)" @click="transition('submit')"
          >提交发布审核</el-button
        >
      </div>
    </div>
    <el-alert
      v-if="p.status === '已驳回'"
      type="error"
      :closable="false"
      :title="'驳回原因 · ' + p.history[0]?.note"
      class="notice"
    />
    <h3>发布前检查 · {{ checks.filter((c) => c.ok).length }} / {{ checks.length }}</h3>
    <div class="checks">
      <button
        v-for="c in checks"
        :key="c.label"
        @click="c.tab === 'position' && !frozen ? $emit('edit', 'position') : $emit('select', c.tab)"
        :disabled="c.tab === 'position' && frozen"
      >
        <component
          :is="c.ok ? CheckCircle2 : CircleDashed"
          :size="16"
          :color="c.ok ? '#109975' : '#db8920'"
        />
        {{ c.label }} <ArrowRight v-if="!c.ok && !frozen" :size="13" />
        <small>{{ c.ok ? '已就绪' : c.tip }}</small>
      </button>
    </div>
    <el-descriptions :column="1" border label-width="120px">
      <el-descriptions-item v-for="(label, key) in fields" :key="key" :label="label"
        ><span class="text">{{ p[key] || '待补充' }}</span></el-descriptions-item
      >
      <el-descriptions-item label="Skill">{{
        scene.skills.map((k) => k.name).join('、') || '待配置'
      }}</el-descriptions-item>
    </el-descriptions>
    <h3 class="mt">岗位版本与审核记录</h3>
    <el-table class="mt" :data="p.history" empty-text="尚无发布记录">
      <el-table-column label="时间" min-width="160"
        ><template #default="{ row }">{{ dateTime(row.at) }}</template></el-table-column
      >
      <el-table-column prop="code" label="岗位编号" min-width="130" />
      <el-table-column label="岗位版本" width="152"
        ><template #default="{ row }">{{ row.version }} · R{{ row.revision }}</template></el-table-column
      >
      <el-table-column label="状态" width="100"
        ><template #default="{ row }"><Stage :value="row.status" /></template
      ></el-table-column>
      <el-table-column label="操作说明" min-width="170"
        ><template #default="{ row }">{{ row.note || '—' }}</template></el-table-column
      >
    </el-table>
    <div class="actions mt" v-if="scene.archive?.length">
      历史发布包
      <el-button v-for="v in scene.archive" :key="v.revision" plain @click="archive = v"
        >{{ v.position.version }} · R{{ v.revision }}</el-button
      >
    </div>
    <el-drawer
      v-if="archive"
      :model-value="!!archive"
      size="680px"
      title="历史发布包 · 只读"
      @close="archive = null"
    >
      <div v-if="archive" class="stack">
        <h3>
          {{ archive.position.name }}　{{ archive.position.code }} · {{ archive.position.version }} · R{{
            archive.revision
          }}
        </h3>
        <el-descriptions border :column="1" label-width="116px">
          <el-descriptions-item v-for="(label, k) in fields" :key="k" :label="label"
            ><div class="text">{{ archive.position[k] || '—' }}</div></el-descriptions-item
          >
        </el-descriptions>
        <div
          v-for="[title, rows] in [
            ['业务流程', archive.flows],
            ['Skill', archive.skills],
            ['知识与连接器', archive.resources],
            ['应用页面', archive.app.pages],
          ]"
          :key="title"
        >
          <h3>{{ title }}</h3>
          <p class="text mt" v-for="r in rows" :key="r.rid">
            {{ r.name }} · {{ r.description || '—' }}<br v-if="r.steps" />{{ r.steps }}
          </p>
        </div>
        <p class="text">业务本体 · {{ archive.ontology || '—' }}</p>
        <p class="text">
          应用 · {{ archive.app.name }} · {{ archive.app.mode }} · {{ archive.app.audience }}
        </p>
        <p class="text">验收 · 准确率 ≥ {{ archive.threshold }}%　{{ archive.criteria }}</p>
        <p class="text">备注 · {{ archive.remark || '—' }}</p>
        <p v-for="x in archive.extensions" :key="x.rid">{{ x.name }} · {{ x.value }}</p>
      </div>
    </el-drawer>
  </div>
</template>
<style scoped>
.checks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  margin: 14px 0 20px;
}
.checks button {
  padding: 12px 15px;
  background: #f6f9fd;
  border-radius: 8px;
}
.checks button:not(:disabled):hover {
  color: var(--primary);
  background: #edf4ff;
}
.checks small {
  display: block;
  color: var(--muted);
  margin-top: 4px;
}
.text {
  white-space: pre-line;
  overflow-wrap: anywhere;
}
</style>
