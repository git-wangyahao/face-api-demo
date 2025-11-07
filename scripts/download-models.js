/*
 * 下载 face-api.js 模型文件到 public/models
 */
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const BASE_URL = 'https://justadudewhohacks.github.io/face-api.js/models';
const MODELS_DIR = path.resolve(__dirname, '..', 'public', 'models');

const manifests = [
  'tiny_face_detector_model-weights_manifest.json',
  'face_landmark_68_model-weights_manifest.json',
  'face_recognition_model-weights_manifest.json',
  'face_expression_model-weights_manifest.json'
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

async function downloadFile(url, outPath, isBinary = false) {
  const resp = await axios.get(url, { responseType: isBinary ? 'arraybuffer' : 'json' });
  if (isBinary) {
    fs.writeFileSync(outPath, Buffer.from(resp.data));
  } else {
    fs.writeFileSync(outPath, JSON.stringify(resp.data));
  }
}

async function run() {
  ensureDir(MODELS_DIR);
  console.log('目标目录:', MODELS_DIR);

  for (const manifestName of manifests) {
    const manifestUrl = `${BASE_URL}/${manifestName}`;
    const manifestPath = path.join(MODELS_DIR, manifestName);
    console.log('下载 manifest:', manifestUrl);
    try {
      await downloadFile(manifestUrl, manifestPath, false);
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      const manifestEntry = Array.isArray(manifest) ? manifest[0] : manifest;
      const paths = manifestEntry.paths || [];
      for (const p of paths) {
        const shardUrl = `${BASE_URL}/${p}`;
        const shardPath = path.join(MODELS_DIR, p);
        console.log('下载 shard:', shardUrl);
        await downloadFile(shardUrl, shardPath, true);
      }
    } catch (e) {
      console.error(`下载 ${manifestName} 失败:`, e.message);
    }
  }

  console.log('模型下载完成');
}

run().catch(err => {
  console.error('下载过程出错:', err);
  process.exit(1);
});