<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { Download, Document } from '@element-plus/icons-vue';
import * as pdfjsLib from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = PdfWorker;

const props = defineProps({
  doc: { type: Object, default: null },
});

const viewerEl = ref(null);
const pages = ref([]);
const loading = ref(false);
const error = ref('');
const pageRefs = [];
let loadingTask = null;

const OFFICE_EXT = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
const WATERMARK_MAIN = '长沙新华学生会内部文件';
const watermarkStamp = new Date().toLocaleString('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function extOf(doc) {
  const name = doc?.file_name || doc?.file_url || '';
  const match = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(name);
  if (match) return match[1].toLowerCase();
  return 'pdf'; // 直链无扩展名时按 PDF 处理
}

// 有外部直链时走 iframe 原生预览：不吃 CORS、不经服务端代理，最快最稳
const useDirect = computed(() => Boolean(props.doc?.file_url));
// 仅上传到 FileBrowser 的文件才走服务端代理 + pdf.js
const useProxy = computed(() => !useDirect.value && Boolean(props.doc?.file_path));
const isPdf = computed(() => extOf(props.doc) === 'pdf');
const isOffice = computed(() => OFFICE_EXT.includes(extOf(props.doc)));

const directSrc = computed(() => props.doc?.file_url || '');
const proxySrc = computed(() =>
  props.doc ? `/api/db?action=download&id=${props.doc.id}` : ''
);

const officeFrameSrc = computed(() => {
  const source = useDirect.value ? directSrc.value : window.location.origin + proxySrc.value;
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(source)}`;
});

function setPageRef(el, index) {
  if (el) pageRefs[index] = el;
}

function drawWatermark(ctx, width, height) {
  const fontSize = Math.max(13, Math.round(width / 40));

  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#1e3a8a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 6);

  const diagonal = Math.sqrt(width * width + height * height);
  const stepX = fontSize * 15;
  const stepY = fontSize * 8;

  for (let y = -diagonal / 2; y <= diagonal / 2; y += stepY) {
    for (let x = -diagonal / 2; x <= diagonal / 2; x += stepX) {
      ctx.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillText(WATERMARK_MAIN, x, y);
      ctx.font = `400 ${Math.round(fontSize * 0.78)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillText(watermarkStamp, x, y + fontSize * 1.25);
    }
  }

  ctx.restore();
}

async function renderPdf(doc) {
  loading.value = true;
  error.value = '';
  pages.value = [];
  pageRefs.length = 0;

  try {
    loadingTask?.destroy?.();
    loadingTask = pdfjsLib.getDocument({
      url: `/api/db?action=pdf&id=${doc.id}`,
      // 代理较慢时给足时间，避免 pdf.js 提前放弃
      disableAutoFetch: false,
      rangeChunkSize: 262144,
    });
    const pdf = await loadingTask.promise;

    pages.value = Array.from({ length: pdf.numPages }, (_, index) => ({ num: index + 1 }));
    await nextTick();

    const containerWidth = viewerEl.value?.clientWidth || 820;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let num = 1; num <= pdf.numPages; num += 1) {
      const page = await pdf.getPage(num);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.max(0.4, ((containerWidth - 2) / baseViewport.width) * dpr);
      const viewport = page.getViewport({ scale });

      const canvas = pageRefs[num - 1];
      if (!canvas) continue;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);

      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
      drawWatermark(ctx, canvas.width, canvas.height);
    }
  } catch (err) {
    console.error('[pdf]', err);
    error.value = '文件加载超时或失败（自建文件服务较慢时常见），可点下方「下载原件」在本地查看。';
  } finally {
    loading.value = false;
  }
}

function setup(doc) {
  if (!doc) return;
  if (!doc.file_path && !doc.file_url) {
    error.value = '该文件未上传附件';
    return;
  }
  // 仅「上传到 FileBrowser 且无外链」的 PDF 需要 pdf.js 渲染；其余交给 iframe
  if (useProxy.value && isPdf.value) renderPdf(doc);
}

watch(
  () => props.doc,
  (doc) => setup(doc),
  { immediate: true }
);

onBeforeUnmount(() => {
  loadingTask?.destroy?.();
});
</script>

<template>
  <div v-if="doc && (doc.file_path || doc.file_url)" ref="viewerEl" class="file-viewer">
    <!-- ① 有外部直链：浏览器原生 PDF / Office 预览，不走代理、不吃 CORS -->
    <template v-if="useDirect">
      <iframe
        v-if="isPdf"
        :src="directSrc"
        class="pdf-frame"
        frameborder="0"
        title="PDF 在线预览"
      ></iframe>

      <iframe
        v-else-if="isOffice"
        :src="officeFrameSrc"
        class="office-frame"
        frameborder="0"
        title="Office 在线预览"
      ></iframe>

      <div v-else class="viewer-state">
        <el-icon class="state-icon"><Document /></el-icon>
        该格式不支持在线预览
        <el-button tag="a" :href="directSrc" target="_blank" size="small">
          <el-icon><Download /></el-icon>
          下载文件
        </el-button>
      </div>

      <div v-if="isPdf" class="viewer-hint">
        若上方空白，说明文件服务暂时不可用，可点「下载原件」查看。
      </div>
    </template>

    <!-- ② 上传到 FileBrowser 的 PDF：服务端代理 + pdf.js（带水印） -->
    <template v-else-if="useProxy && isPdf">
      <div v-if="loading" class="viewer-state">正在加载文件…（自建文件服务较慢时需等几秒）</div>
      <el-alert v-if="error" :title="error" type="warning" :closable="false" class="viewer-alert" />
      <div v-for="page in pages" :key="page.num" class="page-wrap">
        <canvas :ref="(el) => setPageRef(el, page.num - 1)" class="page-canvas"></canvas>
      </div>
    </template>

    <!-- ③ 上传的 Word / Excel / PPT -->
    <template v-else-if="useProxy && isOffice">
      <iframe :src="officeFrameSrc" class="office-frame" frameborder="0" title="Office 在线预览"></iframe>
      <div class="viewer-hint">若上方空白，可直接下载查看。</div>
    </template>

    <template v-else>
      <div class="viewer-state">
        <el-icon class="state-icon"><Document /></el-icon>
        该格式不支持在线预览
        <el-button tag="a" :href="proxySrc" target="_blank" size="small">
          <el-icon><Download /></el-icon>
          下载文件
        </el-button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.file-viewer {
  margin-top: 6px;
  width: 100%;
}

.viewer-state {
  padding: 36px 0;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.state-icon {
  font-size: 28px;
  color: #c7d2fe;
}

.viewer-alert {
  margin-bottom: 12px;
}

.page-wrap + .page-wrap {
  margin-top: 14px;
}

.page-canvas {
  display: block;
  width: 100%;
  height: auto;
  background: #fff;
  border-radius: 4px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.12);
}

.pdf-frame {
  width: 100%;
  height: 82vh;
  min-height: 560px;
  border-radius: 6px;
  background: #f3f4f6;
}

.office-frame {
  width: 100%;
  height: 78vh;
  min-height: 520px;
  border-radius: 6px;
  background: #fff;
}

.viewer-hint {
  margin-top: 8px;
  font-size: 12px;
  color: #9ca3af;
}

@media (max-width: 768px) {
  .pdf-frame {
    height: 70vh;
    min-height: 420px;
  }

  .office-frame {
    height: 70vh;
    min-height: 420px;
  }
}
</style>
