<!-- 列表页工具栏：默认插槽（左）= 搜索 .lt-search → 筛选 .lt-filter；#right = 主操作 .lt-create。样式见 assets/list-page.css -->
<template>
  <div class="list-toolbar">
    <slot />
    <div v-if="$slots.right" class="list-toolbar-right"><slot name="right" /></div>
  </div>
</template>
