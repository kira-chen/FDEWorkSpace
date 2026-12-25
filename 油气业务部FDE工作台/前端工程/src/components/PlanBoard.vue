<script setup>
import { computed, ref } from 'vue'
import { CalendarDays, Ellipsis, Flag } from 'lucide-vue-next'
import { TASK_STATES, isOverdue } from '../api/plans.js'

const props = defineProps({ tasks: Array, members: Map, date: String, readonly: Boolean })
const emit = defineEmits(['edit', 'status', 'delete'])
const colors = ['#73849d', '#2563eb', '#cd6730', '#19906b']
const lanes = computed(() =>
  TASK_STATES.map((status, i) => ({
    status,
    color: colors[i],
    rows: props.tasks.filter((t) => t.status === status),
  })),
)
const moving = ref('')
const target = ref('')

function begin(event, task) {
  if (props.readonly) return
  moving.value = task.rid
  event.dataTransfer.setData('text/plain', task.rid)
  event.dataTransfer.effectAllowed = 'move'
}
function reset() {
  moving.value = ''
  target.value = ''
}
function drop(status) {
  const task = props.tasks.find((t) => t.rid === moving.value)
  if (!props.readonly && task && task.status !== status) emit('status', task, status)
  reset()
}

function command(task, action) {
  if (action === 'edit') emit('edit', task)
  else if (action === 'delete') emit('delete', task)
  else emit('status', task, action)
}
</script>

<template>
  <div class="board">
    <section
      v-for="lane in lanes"
      :key="lane.status"
      :style="{ '--tone': lane.color }"
      class="lane"
      :class="{ target: moving && target === lane.status }"
      @dragover.prevent="target = lane.status"
      @drop.prevent="drop(lane.status)"
    >
      <header class="lane-head">
        <i />{{ lane.status }} <span>{{ lane.rows.length }}</span>
      </header>
      <article
        v-for="task in lane.rows"
        :key="task.rid"
        class="ticket"
        :class="{ moving: task.rid === moving }"
        :draggable="!readonly"
        @dragstart="begin($event, task)"
        @dragend="reset"
      >
        <header class="card-head">
          <span>{{ task.type }}</span>
          <span v-if="task.milestone" class="milestone"><Flag :size="12" />里程碑</span>
          <el-dropdown
            v-if="!readonly"
            trigger="click"
            class="more-actions"
            @command="(action) => command(task, action)"
          >
            <button type="button" class="more" :aria-label="task.name + '的操作'" title="更改状态或编辑任务">
              <Ellipsis :size="18" />
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="edit">编辑任务</el-dropdown-item>
                <el-dropdown-item
                  v-for="state in TASK_STATES.filter((s) => s !== task.status)"
                  :key="state"
                  :command="state"
                >
                  移至{{ state }}
                </el-dropdown-item>
                <el-dropdown-item command="delete" divided
                  ><span class="danger">删除任务</span></el-dropdown-item
                >
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </header>
        <button type="button" class="name" @click="emit('edit', task)">{{ task.name }}</button>
        <div v-if="task.reason" class="reason" :title="task.reason">{{ task.reason }}</div>
        <footer>
          <span
            class="person"
            :title="members.get(task.memberId)?.side + ' · ' + members.get(task.memberId)?.role"
          >
            {{ members.get(task.memberId)?.name || '—' }}
          </span>
          <span
            class="end"
            :class="{ danger: isOverdue(task, date) }"
            :title="task.start + ' 至 ' + task.end"
          >
            <CalendarDays :size="13" />{{
              task.end.slice(0, 4) === date.slice(0, 4) ? task.end.slice(5) : task.end
            }}
            {{ isOverdue(task, date) ? '逾期' : '止' }}
          </span>
        </footer>
      </article>
      <div v-if="!lane.rows.length" class="empty">{{ readonly ? '暂无任务' : '拖入任务以更新状态' }}</div>
    </section>
  </div>
</template>

<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.lane {
  border-radius: 10px;
  padding: 12px;
  background: #f5f7fa;
  min-height: 178px;
}
.target {
  outline: 2px dashed var(--tone);
  outline-offset: -2px;
}
.lane-head {
  font-weight: 600;
  color: var(--text);
  gap: 7px;
  display: flex;
  align-items: center;
  margin: 2px 2px 12px;
}
.lane-head i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tone);
}
.lane-head span {
  font-size: 12px;
  color: #60728c;
  font-weight: 500;
}
.ticket {
  background: #fff;
  border-radius: 8px;
  border: 1px solid var(--line);
  padding: 11px 13px 13px;
  box-shadow: 0 2px 4px #19395905;
}
.ticket[draggable='true'] {
  cursor: grab;
}
.ticket:hover {
  border-color: #b0c8ef;
}
.ticket + .ticket {
  margin-top: 10px;
}
.moving {
  opacity: 0.45;
}
.card-head,
footer {
  display: flex;
  gap: 6px;
  align-items: center;
  color: #61718a;
  font-size: 12px;
}
.card-head {
  min-height: 23px;
  flex-wrap: wrap;
}
.milestone,
.end,
.more {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.milestone {
  font-size: 11px;
  color: #2f63bb;
  background: #ecf3ff;
  padding: 2px 4px;
  border-radius: 4px;
}
.name,
.more {
  font: inherit;
  color: inherit;
  padding: 0;
  background: none;
  border: 0;
  cursor: pointer;
}
.more-actions {
  margin-left: auto;
}
.more {
  padding: 2px;
  border-radius: 4px;
}
.more:hover {
  background: #eef3fb;
}
.name {
  margin-top: 7px;
  text-align: left;
  line-height: 1.5;
  font-weight: 600;
  color: var(--text);
  overflow-wrap: anywhere;
}
.name:hover,
.more:hover {
  color: var(--primary);
}
.reason {
  margin-top: 8px;
  background: #fff3e9;
  color: #9b491f;
  padding: 7px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
footer {
  justify-content: space-between;
  margin-top: 14px;
  flex-wrap: wrap;
}
.person {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.end {
  white-space: nowrap;
}
.danger {
  color: #be4443;
}
.empty {
  text-align: center;
  font-size: 12px;
  padding: 36px 0;
  color: var(--muted);
}
@media (max-width: 1160px) {
  .board {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 585px) {
  .board {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
