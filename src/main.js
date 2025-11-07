// 导入工具和组件
import { initFaceAPI, compareFaceDescriptors, extractFaceDescriptor } from './utils/faceApiUtils.js';
import { setupCamera } from './utils/cameraUtils.js';
import { showSection, setupNavigation } from './utils/uiUtils.js';
import { login, getAttendanceRecords } from './utils/apiUtils.js';
import { renderAttendanceRecords } from './components/attendanceRecords.js';
import { generateRandomAction, verifyAction } from './utils/actionUtils.js';
import * as faceapi from 'face-api.js';

// DOM 元素
const video = document.getElementById('video');
const overlay = document.getElementById('overlay');
const captureBtn = document.getElementById('capture-btn');
const switchCameraBtn = document.getElementById('switch-camera-btn');
const loginBtn = document.getElementById('login-btn');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const recognitionResult = document.getElementById('recognition-result');

// 全局状态
let currentUser = null;
let isFrontCamera = true;
let faceDetectionInterval = null;
let currentAction = null;
let actionVerified = false;
let actionStartTime = null;
let actionTimeout = null;
let autoClockInEnabled = true; // 是否启用自动打卡
let registeredFaceDescriptor = null; // 存储注册的人脸特征
let faceApiReady = false; // Face API 模型是否已加载
// 人脸匹配阈值上限（越小越严格）
const FACE_MATCH_THRESHOLD = 0.38;
// 自动打卡连续帧一致性判定参数（提速单帧通过）
const REQUIRED_CONSECUTIVE_MATCHES = 1;
// 人脸质量门槛（更严格）
const MIN_DETECTION_SCORE = 0.6;
const MIN_FACE_BOX_AREA_RATIO = 0.15; // 人脸框面积占画面的比例
// 连续未匹配早停参数
const MAX_CONSECUTIVE_NO_MATCHES = 1; // 前几次未通过就停止检测

// 地标几何一致性检查开关与参数
const ENABLE_GEOMETRY_CHECK = true;
const MAX_EYE_LINE_TILT_DEG = 22; // 允许的眼线倾斜角（度）
const INTER_EYE_TO_FACE_WIDTH_MIN = 0.22; // 两眼间距/脸宽最小
const INTER_EYE_TO_FACE_WIDTH_MAX = 0.42; // 两眼间距/脸宽最大
const EYES_TO_NOSE_TO_FACE_HEIGHT_MIN = 0.12; // 眼中心到鼻中心/脸高最小
const EYES_TO_NOSE_TO_FACE_HEIGHT_MAX = 0.32; // 眼中心到鼻中心/脸高最大
const NOSE_TO_MOUTH_TO_FACE_HEIGHT_MIN = 0.20; // 鼻中心到嘴中心/脸高最小
const NOSE_TO_MOUTH_TO_FACE_HEIGHT_MAX = 0.36; // 鼻中心到嘴中心/脸高最大

// 多样本注册支持
let registeredFaceDescriptors = []; // 多样本的人脸特征向量
let consecutiveMatchCount = 0; // 自动打卡连帧计数
let consecutiveNoMatchCount = 0; // 自动打卡连续未匹配计数
let lastMultiFaceWarnTs = 0; // 多人场景提示节流

// 计算最小距离（与多样本）
function computeMinDistance(descriptor, samples) {
  if (!descriptor || !samples || samples.length === 0) return Infinity;
  let min = Infinity;
  for (const s of samples) {
    const d = faceapi.euclideanDistance(descriptor, s);
    if (d < min) min = d;
  }
  return min;
}

// 计算平均特征向量
function computeAverageDescriptor(samples) {
  if (!samples || samples.length === 0) return null;
  const length = samples[0].length;
  const avg = new Float32Array(length);
  for (const s of samples) {
    for (let i = 0; i < length; i++) {
      avg[i] += s[i];
    }
  }
  for (let i = 0; i < length; i++) {
    avg[i] /= samples.length;
  }
  return avg;
}

// 计算点集中心
function avgPoint(points = []) {
  if (!points.length) return { x: 0, y: 0 };
  let sx = 0, sy = 0;
  for (const p of points) { sx += p.x; sy += p.y; }
  return { x: sx / points.length, y: sy / points.length };
}

// 计算两点距离
function distPoints(a, b) {
  const dx = (a?.x || 0) - (b?.x || 0);
  const dy = (a?.y || 0) - (b?.y || 0);
  return Math.hypot(dx, dy);
}

// 人脸质量是否达标
function isFaceQualityAcceptable(detection) {
  try {
    const score = detection?.detection?.score ?? 1;
    const box = detection?.detection?.box;
    const vw = video?.videoWidth || 0;
    const vh = video?.videoHeight || 0;
    const areaRatio = (box && vw && vh) ? (box.width * box.height) / (vw * vh) : 0;
    const qualityOk = score >= MIN_DETECTION_SCORE && areaRatio >= MIN_FACE_BOX_AREA_RATIO;
    if (!qualityOk) return false;
    if (!ENABLE_GEOMETRY_CHECK) return true;
    return isLandmarkGeometryConsistent(detection);
  } catch (_) {
    return false;
  }
}

// 地标几何一致性判定（拦截明显遮挡/错位/大倾斜）
function isLandmarkGeometryConsistent(detection) {
  try {
    const lm = detection?.landmarks;
    const box = detection?.detection?.box;
    if (!lm || !box) return false;
    const leftEye = lm.getLeftEye();
    const rightEye = lm.getRightEye();
    const nose = lm.getNose();
    const mouth = lm.getMouth();
    if (!leftEye?.length || !rightEye?.length || !nose?.length || !mouth?.length) return false;
    const leftEyeCenter = avgPoint(leftEye);
    const rightEyeCenter = avgPoint(rightEye);
    const eyeCenter = avgPoint([leftEyeCenter, rightEyeCenter]);
    const noseCenter = avgPoint(nose);
    const mouthCenter = avgPoint(mouth);
    const faceWidth = box.width;
    const faceHeight = box.height;

    // 比例特征
    const interEyeNorm = distPoints(leftEyeCenter, rightEyeCenter) / (faceWidth || 1);
    const eyesToNoseNorm = Math.abs(noseCenter.y - eyeCenter.y) / (faceHeight || 1);
    const noseToMouthNorm = Math.abs(mouthCenter.y - noseCenter.y) / (faceHeight || 1);

    // 倾斜角度（眼线）
    const tiltRad = Math.atan2(rightEyeCenter.y - leftEyeCenter.y, rightEyeCenter.x - leftEyeCenter.x);
    const tiltDeg = Math.abs(tiltRad * 180 / Math.PI);

    const interEyeOk = interEyeNorm >= INTER_EYE_TO_FACE_WIDTH_MIN && interEyeNorm <= INTER_EYE_TO_FACE_WIDTH_MAX;
    const eyesNoseOk = eyesToNoseNorm >= EYES_TO_NOSE_TO_FACE_HEIGHT_MIN && eyesToNoseNorm <= EYES_TO_NOSE_TO_FACE_HEIGHT_MAX;
    const noseMouthOk = noseToMouthNorm >= NOSE_TO_MOUTH_TO_FACE_HEIGHT_MIN && noseToMouthNorm <= NOSE_TO_MOUTH_TO_FACE_HEIGHT_MAX;
    const tiltOk = tiltDeg <= MAX_EYE_LINE_TILT_DEG;

    const ok = interEyeOk && eyesNoseOk && noseMouthOk && tiltOk;
    if (!ok) {
      console.log('几何一致性未通过:', {
        interEyeNorm: interEyeNorm.toFixed(3),
        eyesToNoseNorm: eyesToNoseNorm.toFixed(3),
        noseToMouthNorm: noseToMouthNorm.toFixed(3),
        tiltDeg: tiltDeg.toFixed(1)
      });
    }
    return ok;
  } catch (e) {
    console.warn('几何一致性判定异常:', e);
    return false;
  }
}

// 质量评分（0~1），用于自适应阈值
function computeQualityScore(detection) {
  const score = detection?.detection?.score ?? 0;
  const box = detection?.detection?.box;
  const vw = video?.videoWidth || 0;
  const vh = video?.videoHeight || 0;
  const areaRatio = (box && vw && vh) ? (box.width * box.height) / (vw * vh) : 0;
  // 置信度与面积占比分别归一化
  const confNorm = Math.max(0, Math.min(1, (score - MIN_DETECTION_SCORE) / (0.9 - MIN_DETECTION_SCORE)));
  const areaNorm = Math.max(0, Math.min(1, (areaRatio - MIN_FACE_BOX_AREA_RATIO) / (0.30 - MIN_FACE_BOX_AREA_RATIO)));
  return (confNorm + areaNorm) / 2;
}

// 自适应阈值：质量越低，阈值越严格（0.45~0.6）
function getAdaptiveThreshold(detection) {
  const q = computeQualityScore(detection);
  const minT = 0.40;
  const maxT = FACE_MATCH_THRESHOLD; // 0.55
  return minT + (maxT - minT) * q;
}

// 初始化应用
async function initApp() {
  try {
    // 设置导航
    setupNavigation();
    
    // 设置事件监听器
    setupEventListeners();
    
    // 初始化Face API
    await initFaceAPI();
    faceApiReady = true;
    
    // 从localStorage加载已注册的人脸特征
    loadRegisteredFace();

    // 在模型和本地数据就绪后恢复登录状态或显示登录页
    await checkLoginStatus();
    
    console.log('应用初始化成功');
  } catch (error) {
    console.error('应用初始化失败:', error);
    alert('应用初始化失败，请刷新页面重试');
  }
}

// 检查登录状态
async function checkLoginStatus() {
  const user = localStorage.getItem('currentUser');
  if (user) {
    currentUser = JSON.parse(user);
    showSection('face-recognition-section');
    await ensureFaceApiReady();
    // 恢复摄像头并开始检测（确保在模型加载后执行）
    await setupCamera(video, isFrontCamera);
    // 若未注册人脸，先提示一次
    promptRegisterIfMissing();
    startFaceDetection();
  } else {
    showSection('login-section');
  }
}

// 确保模型已加载
async function ensureFaceApiReady() {
  if (!faceApiReady || !faceapi.nets.tinyFaceDetector?.isLoaded) {
    await initFaceAPI();
    faceApiReady = true;
  }
}

// 从localStorage加载已注册的人脸特征
function loadRegisteredFace() {
  try {
    console.log('尝试从localStorage加载已注册的人脸特征...');
    const savedFace = localStorage.getItem('registeredFace');
    const savedSamples = localStorage.getItem('registeredFaceSamples');
    
    if (savedSamples) {
      console.log('找到已保存的多样本人脸特征数据');
      const arr = JSON.parse(savedSamples);
      registeredFaceDescriptors = arr.map(a => new Float32Array(a));
      const avg = computeAverageDescriptor(registeredFaceDescriptors);
      registeredFaceDescriptor = avg;
      console.log('已加载多样本，样本数:', registeredFaceDescriptors.length);
      const selfMatchDistance = faceapi.euclideanDistance(registeredFaceDescriptor, registeredFaceDescriptor);
      console.log('已加载平均人脸的自我匹配距离:', selfMatchDistance, '(应该接近0)');
    } else if (savedFace) {
      console.log('找到已保存的人脸特征数据');
      // 将JSON字符串转换回Float32Array
      const faceArray = JSON.parse(savedFace);
      registeredFaceDescriptor = new Float32Array(faceArray);
      registeredFaceDescriptors = [registeredFaceDescriptor];
      console.log('已成功加载注册的人脸特征，特征向量长度:', registeredFaceDescriptor.length);
      
      // 测试自我匹配，确认特征向量有效
      const selfMatchDistance = faceapi.euclideanDistance(registeredFaceDescriptor, registeredFaceDescriptor);
      console.log('已加载人脸的自我匹配距离:', selfMatchDistance, '(应该接近0)');
    } else {
      console.log('未找到已注册的人脸特征，请先注册人脸');
    }
  } catch (error) {
    console.error('加载注册人脸失败:', error);
  }
}

// 未注册人脸提示（在进入识别页时提示一次）
function promptRegisterIfMissing() {
  try {
    if (!registeredFaceDescriptor) {
      showResult('请先注册人脸', 'error');
    }
  } catch (e) {
    console.warn('提示未注册人脸时出现问题：', e);
  }
}

// 设置事件监听器
function setupEventListeners() {
  // 登录按钮
  loginBtn.addEventListener('click', handleLogin);
  
  // 拍照打卡按钮
  captureBtn.addEventListener('click', handleCapture);
  
  // 切换摄像头按钮
  switchCameraBtn.addEventListener('click', handleSwitchCamera);
  
  // 人脸注册按钮
  const registerFaceBtn = document.getElementById('register-face-btn');
  registerFaceBtn.addEventListener('click', handleRegisterFace);
  
  // 自动打卡开关
  const autoClockInSwitch = document.getElementById('auto-clockin-switch');
  autoClockInSwitch.addEventListener('change', function() {
    autoClockInEnabled = this.checked;
    console.log('自动打卡已' + (autoClockInEnabled ? '启用' : '禁用'));
    
    // 如果启用了自动打卡，但当前没有动作挑战，则开始一个新的动作挑战
    if (autoClockInEnabled && !currentAction) {
      startNewActionChallenge();
    } else if (!autoClockInEnabled) {
      // 如果禁用了自动打卡，清除当前动作挑战
      if (actionTimeout) {
        clearTimeout(actionTimeout);
      }
      currentAction = null;
      actionVerified = false;
      actionStartTime = null;
      updateActionUI('reset');
    }
  });

  // 退出登录按钮
  const logoutBtn = document.getElementById('logout-btn');
  if(logoutBtn) {
    logoutBtn.addEventListener('click', handleLogout);
  }
}

// 处理登录
async function handleLogin() {
  const username = usernameInput.value.trim();
  const password = passwordInput.value.trim();
  
  if (!username || !password) {
    alert('请输入用户名和密码');
    return;
  }
  
  try {
    // 调用登录API
    const user = await login(username, password);
    
    // 登录成功
    currentUser = user;
    localStorage.setItem('currentUser', JSON.stringify(user));
    
    // 获取打卡记录
    const records = await getAttendanceRecords(user.id);
    renderAttendanceRecords(records);
    
    // 显示人脸识别页面
    showSection('face-recognition-section');
    
    // 初始化摄像头
    await setupCamera(video, isFrontCamera);
    // 确保模型就绪
    await ensureFaceApiReady();
    // 若未注册人脸，先提示一次
    promptRegisterIfMissing();
    // 开始人脸检测
    startFaceDetection();
    
    console.log('摄像头已初始化，开始人脸检测');
  } catch (error) {
    console.error('登录失败:', error);
    alert('登录失败: ' + (error.message || '请检查用户名和密码'));
  }
}

// 处理退出登录
function handleLogout() {
  currentUser = null;
  localStorage.removeItem('currentUser');
  showSection('login-section');
  if (faceDetectionInterval) {
    clearInterval(faceDetectionInterval);
  }
}

// 开始人脸检测
async function startFaceDetection() {
  if (faceDetectionInterval) {
    clearInterval(faceDetectionInterval);
  }
  // 确保模型就绪
  await ensureFaceApiReady();
  
  // 如果没有当前动作，生成一个新的随机动作
  if (!currentAction && autoClockInEnabled) {
    startNewActionChallenge();
  }
  
  // 每500ms检测一次人脸
  faceDetectionInterval = setInterval(async () => {
    try {
      const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceExpressions()
        .withFaceDescriptors();
      
      // 绘制检测结果
      const displaySize = { width: video.width, height: video.height };
      const canvas = overlay;
      const context = canvas.getContext('2d');
      
      // 清除之前的绘制
      context.clearRect(0, 0, canvas.width, canvas.height);
      
      // 调整canvas大小
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      
      
      // 检查是否有人脸
      if (currentAction && !actionVerified && autoClockInEnabled) {
        if (detections.length > 1) {
          const nowTs = Date.now();
          if (nowTs - lastMultiFaceWarnTs > 2000) {
            showResult('检测到多个人脸，请确保画面中只有一个人脸', 'error');
            lastMultiFaceWarnTs = nowTs;
          }
          consecutiveMatchCount = 0;
        } else if (detections.length === 1) {
          const detection = detections[0];
          const isActionCompleted = await verifyAction(detection, currentAction.type);
          
          if (isActionCompleted) {
            // 质量门槛
            if (!isFaceQualityAcceptable(detection)) {
              consecutiveMatchCount = 0;
              consecutiveNoMatchCount++;
              if (consecutiveNoMatchCount >= MAX_CONSECUTIVE_NO_MATCHES) {
                // 前几次未通过质量门槛，早停并提示
                if (faceDetectionInterval) clearInterval(faceDetectionInterval);
                showResult('人脸比对失败：画面质量较低，请调整姿态与光线后重试', 'error');
                // 重置动作状态与计数
                consecutiveNoMatchCount = 0;
                consecutiveMatchCount = 0;
                currentAction = null;
                actionVerified = false;
                actionStartTime = null;
                updateActionUI('reset');
                // 自动重新开始检测与新动作挑战
                setTimeout(() => {
                  startFaceDetection();
                }, 1200);
                return;
              }
            } else {
              // 与注册样本进行最小距离匹配
              const samples = registeredFaceDescriptors && registeredFaceDescriptors.length > 0
                ? registeredFaceDescriptors
                : (registeredFaceDescriptor ? [registeredFaceDescriptor] : []);
              if (samples.length === 0) {
                showResult('请先注册人脸', 'error');
              } else {
                const minDistance = computeMinDistance(detection.descriptor, samples);
                const adaptiveT = getAdaptiveThreshold(detection);
                const q = computeQualityScore(detection);
                console.log('自动打卡：质量评分:', q.toFixed(3), '最小人脸距离:', minDistance, `(阈值为${adaptiveT.toFixed(3)})`);
                if (minDistance < adaptiveT) {
                  consecutiveMatchCount++;
                  consecutiveNoMatchCount = 0;
                } else {
                  consecutiveMatchCount = 0;
                  consecutiveNoMatchCount++;
                  if (consecutiveNoMatchCount >= MAX_CONSECUTIVE_NO_MATCHES) {
                    // 前几次未匹配通过，早停并提示
                    if (faceDetectionInterval) clearInterval(faceDetectionInterval);
                    showResult('人脸比对失败：未匹配通过，请调整后重试', 'error');
                    // 重置动作状态与计数
                    consecutiveNoMatchCount = 0;
                    consecutiveMatchCount = 0;
                    currentAction = null;
                    actionVerified = false;
                    actionStartTime = null;
                    updateActionUI('reset');
                    // 自动重新开始检测与新动作挑战
                    setTimeout(() => {
                      startFaceDetection();
                    }, 1200);
                    return;
                  }
                }
                if (consecutiveMatchCount >= REQUIRED_CONSECUTIVE_MATCHES) {
                  actionVerified = true;
                  updateActionUI('success');
                  consecutiveMatchCount = 0;
                  consecutiveNoMatchCount = 0;
                  if (autoClockInEnabled) {
                    setTimeout(() => {
                      handleAutoClockIn(detection);
                    }, 500);
                  }
                }
              }
            }
          } else {
            // 更新进度条
            updateActionProgress();
            consecutiveMatchCount = 0;
            consecutiveNoMatchCount = 0;
          }
        }
      }
    } catch (error) {
      console.error('人脸检测错误:', error);
    }
  }, 500);
}

// 处理拍照打卡
async function handleCapture() {
  try {
    // 暂停人脸检测
    if (faceDetectionInterval) {
      clearInterval(faceDetectionInterval);
    }
    
    // 检测人脸
    const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceDescriptors();
    
    if (detections.length === 0) {
      showResult('未检测到人脸，请调整位置后重试', 'error');
      // 重新开始人脸检测
      startFaceDetection();
      return;
    }
    
    if (detections.length > 1) {
      showResult('检测到多个人脸，请确保画面中只有一个人脸', 'error');
      // 重新开始人脸检测
      startFaceDetection();
      return;
    }
    
    // 获取当前人脸特征
    const detection = detections[0];
    if (!isFaceQualityAcceptable(detection)) {
      showResult('人脸质量较低，请调整光线和距离后重试', 'error');
      startFaceDetection();
      return;
    }
    const currentFaceDescriptor = detection.descriptor;
    console.log('当前人脸特征提取成功，特征向量长度:', currentFaceDescriptor.length);
    
    // 检查是否已注册人脸
    if (!registeredFaceDescriptor) {
      console.log('未找到已注册的人脸特征，请先注册人脸');
      showResult('请先注册人脸', 'error');
      // 重新开始人脸检测
      startFaceDetection();
      return;
    }
    
    // 与注册的人脸进行比对（使用最小距离与多样本）
    const samples = registeredFaceDescriptors && registeredFaceDescriptors.length > 0
      ? registeredFaceDescriptors
      : (registeredFaceDescriptor ? [registeredFaceDescriptor] : []);
    const minDistance = computeMinDistance(currentFaceDescriptor, samples);
    const adaptiveT = getAdaptiveThreshold(detection);
    const q = computeQualityScore(detection);
    console.log('人脸质量评分:', q.toFixed(3), '最小匹配距离:', minDistance, `(阈值为${adaptiveT.toFixed(3)})`);
    const isMatch = minDistance < adaptiveT;
    console.log('人脸匹配结果:', isMatch ? '匹配成功' : '匹配失败');
    
    setTimeout(() => {
      if (isMatch) {
        // 打卡成功
        const now = new Date();
        const timeString = now.toLocaleTimeString();
        showResult(`自动打卡成功！时间: ${timeString}`, 'success');
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const base64Img = canvas.toDataURL('image/png');
          console.log('自动打卡截图base64:', base64Img);
        } catch (e) {
          console.error('截图失败:', e);
        }
        // 更新打卡记录
        const newRecord = {
          date: now.toLocaleDateString(),
          time: timeString,
          status: '自动打卡'
        };
        // 添加到打卡记录表格
        const recordsBody = document.getElementById('records-body');
        const row = document.createElement('tr');
        row.innerHTML = `
          <td>${newRecord.date}</td>
          <td>${newRecord.time}</td>
          <td>${newRecord.status}</td>
        `;
        recordsBody.prepend(row);
      } else {
        // 人脸不匹配
        showResult('人脸不匹配，请使用注册的人脸进行打卡', 'error');
      }
      
      // 重新开始人脸检测
      startFaceDetection();
    }, 1500);
  } catch (error) {
    console.error('拍照打卡失败:', error);
    showResult('打卡失败，请重试', 'error');
    // 重新开始人脸检测
    startFaceDetection();
  }
}

// 处理切换摄像头
async function handleSwitchCamera() {
  try {
    // 暂停人脸检测
    if (faceDetectionInterval) {
      clearInterval(faceDetectionInterval);
    }
    
    // 切换摄像头
    isFrontCamera = !isFrontCamera;
    
    // 重新设置摄像头
    await setupCamera(video, isFrontCamera);
    
    // 重新开始人脸检测
    startFaceDetection();
  } catch (error) {
    console.error('切换摄像头失败:', error);
    alert('切换摄像头失败，请重试');
  }
}

// 显示结果信息
function showResult(message, type) {
  const resultContainer = document.getElementById('recognition-result');
  const resultMessage = resultContainer.querySelector('.result-message');
  
  resultContainer.className = `result-container ${type}`;
  resultMessage.textContent = message;
  
  resultContainer.classList.remove('hidden');
  
  // 3秒后隐藏结果
  setTimeout(() => {
    resultContainer.classList.add('hidden');
  }, 3000);
}

// 开始新的动作挑战
function startNewActionChallenge() {
  // 清除之前的动作状态
  if (actionTimeout) {
    clearTimeout(actionTimeout);
  }
  
  // 生成新的随机动作
  currentAction = generateRandomAction();
  actionVerified = false;
  actionStartTime = Date.now();
  
  // 更新UI
  updateActionUI('start');
  
  // 设置动作超时
  actionTimeout = setTimeout(() => {
    // 如果动作未在规定时间内完成，重新开始新的动作挑战
    if (!actionVerified) {
      updateActionUI('timeout');
      
      // 延迟1.5秒后开始新的动作挑战，给用户时间看到超时提示
      setTimeout(() => {
        startNewActionChallenge();
      }, 1500);
    }
  }, currentAction.duration);
}

// 更新动作UI
function updateActionUI(status) {
  const actionLabel = document.getElementById('action-label');
  const actionIcon = document.getElementById('action-icon');
  const actionText = document.getElementById('action-text');
  const progressBar = document.getElementById('action-progress-bar');
  
  switch (status) {
    case 'start':
      // 更新标签和图标
      actionLabel.textContent = currentAction.label;
      actionIcon.textContent = currentAction.icon;
      actionText.textContent = currentAction.text;
      progressBar.style.width = '0%';
      break;
      
    case 'success':
      actionLabel.textContent = '验证成功';
      actionText.textContent = '动作验证成功，即将自动打卡';
      progressBar.style.width = '100%';
      progressBar.style.backgroundColor = '#34a853'; // 绿色
      break;
      
    case 'timeout':
      actionLabel.textContent = '验证超时';
      actionText.textContent = '未能完成动作验证，请重新尝试';
      progressBar.style.width = '100%';
      progressBar.style.backgroundColor = '#ea4335'; // 红色
      break;
      
    case 'reset':
      actionLabel.textContent = '准备中...';
      actionIcon.textContent = '👀';
      actionText.textContent = '请按照提示完成动作验证';
      progressBar.style.width = '0%';
      progressBar.style.backgroundColor = '#4285f4'; // 蓝色
      break;
  }
}

// 更新动作进度条
function updateActionProgress() {
  if (!currentAction || !actionStartTime) return;
  
  const progressBar = document.getElementById('action-progress-bar');
  const elapsedTime = Date.now() - actionStartTime;
  const progress = Math.min(100, (elapsedTime / currentAction.duration) * 100);
  
  progressBar.style.width = `${progress}%`;
}

// 处理自动打卡
async function handleAutoClockIn(detection) {
  try {
    // 暂停人脸检测
    if (faceDetectionInterval) {
      clearInterval(faceDetectionInterval);
    }
    
    // 检查是否已注册人脸
    if (!registeredFaceDescriptor) {
      console.log('自动打卡：未找到已注册的人脸特征，请先注册人脸');
      showResult('请先注册人脸', 'error');
      
      // 重置动作状态
      currentAction = null;
      actionVerified = false;
      actionStartTime = null;
      updateActionUI('reset');
      
      // 重新开始人脸检测
      startFaceDetection();
      return;
    }
    
    // 检查detection是否包含descriptor
    if (!detection || !detection.descriptor) {
      console.log('自动打卡：人脸特征提取失败，请重试');
      showResult('人脸特征提取失败，请重试', 'error');
      
      // 重置动作状态
      currentAction = null;
      actionVerified = false;
      actionStartTime = null;
      updateActionUI('reset');
      
      // 重新开始人脸检测
      startFaceDetection();
      return;
    }
    
    console.log('自动打卡：开始与注册人脸进行比对');
    
    // 与注册的人脸进行比对（使用多样本最小距离）
    const samples = registeredFaceDescriptors && registeredFaceDescriptors.length > 0
      ? registeredFaceDescriptors
      : (registeredFaceDescriptor ? [registeredFaceDescriptor] : []);
    const minDistance = computeMinDistance(detection.descriptor, samples);
    const adaptiveT = getAdaptiveThreshold(detection);
    const q = computeQualityScore(detection);
    console.log('自动打卡：质量评分:', q.toFixed(3), '最小人脸距离:', minDistance, `(阈值为${adaptiveT.toFixed(3)})`);
    const isMatch = minDistance < adaptiveT;
    console.log('自动打卡：人脸匹配结果:', isMatch ? '匹配成功' : '匹配失败');
    
    if (isMatch) {
      // 打卡成功
      const now = new Date();
      const timeString = now.toLocaleTimeString();
      showResult(`自动打卡成功！时间: ${timeString}`, 'success');
      // 更新打卡记录
      const newRecord = {
        date: now.toLocaleDateString(),
        time: timeString,
        status: '自动打卡'
      };
      // 添加到打卡记录表格
      const recordsBody = document.getElementById('records-body');
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${newRecord.date}</td>
        <td>${newRecord.time}</td>
        <td>${newRecord.status}</td>
      `;
      recordsBody.prepend(row);
    } else {
      // 人脸不匹配
      showResult('人脸不匹配，请使用注册的人脸进行打卡', 'error');
    }
    
    // 重置动作状态
    setTimeout(() => {
      // 重置动作状态
      currentAction = null;
      actionVerified = false;
      actionStartTime = null;
      updateActionUI('reset');
      
      // 重新开始人脸检测和动作挑战
      startFaceDetection();
    }, 2000);
  } catch (error) {
    console.error('自动打卡失败:', error);
    showResult('自动打卡失败，请重试', 'error');
    
    // 重新开始人脸检测
    startFaceDetection();
  }
}

// 处理人脸注册
async function handleRegisterFace() {
  try {
    // 暂停人脸检测
    if (faceDetectionInterval) {
      clearInterval(faceDetectionInterval);
    }
    // 确保模型已加载
    await ensureFaceApiReady();
    
    // 多样本注册
    const SAMPLE_COUNT = 5;
    const samples = [];
    showResult('正在注册人脸，保持不动...', 'info');
    
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptors();
      
      if (detections.length !== 1) {
        showResult('注册失败：请确保画面中只有一个人脸', 'error');
        startFaceDetection();
        return;
      }
      const det = detections[0];
      if (!isFaceQualityAcceptable(det)) {
        showResult('注册失败：请改善光线或距离后重试', 'error');
        startFaceDetection();
        return;
      }
      samples.push(det.descriptor);
      console.log(`注册采样进度: ${i + 1}/${SAMPLE_COUNT}`);
      await new Promise(res => setTimeout(res, 350));
    }
    
    // 保存样本与平均向量
    registeredFaceDescriptors = samples;
    registeredFaceDescriptor = computeAverageDescriptor(samples);
    if (registeredFaceDescriptor) {
      const avgArray = Array.from(registeredFaceDescriptor);
      localStorage.setItem('registeredFace', JSON.stringify(avgArray));
      localStorage.setItem('registeredFaceSamples', JSON.stringify(samples.map(s => Array.from(s))));
      console.log('多样本人脸特征已保存到localStorage');
      showResult('人脸注册成功！现在可以使用人脸打卡了', 'success');
      const selfMatchDistance = faceapi.euclideanDistance(registeredFaceDescriptor, registeredFaceDescriptor);
      console.log('自我匹配距离(平均向量):', selfMatchDistance, '(应该接近0)');
    } else {
      showResult('人脸注册失败，请重试', 'error');
    }
    
    // 重新开始人脸检测
    startFaceDetection();
  } catch (error) {
    console.error('人脸注册失败:', error);
    showResult('人脸注册失败，请重试', 'error');
    // 重新开始人脸检测
    startFaceDetection();
  }
}

// 初始化应用
document.addEventListener('DOMContentLoaded', initApp);
