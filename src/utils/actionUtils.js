/**
 * 动作识别工具类
 * 负责生成随机动作指令和验证用户动作
 */

import * as faceapi from 'face-api.js';

// 可用的动作类型
const ACTION_TYPES = {
  BLINK: 'blink',           // 眨眨眼
  OPEN_MOUTH: 'openMouth',  // 张张嘴
  LOOK_LEFT: 'lookLeft',    // 向左看
  LOOK_RIGHT: 'lookRight'   // 向右看
};

// 动作配置
const ACTIONS = {
  // [ACTION_TYPES.BLINK]: {
  //   icon: '👀',
  //   text: '请眨眨眼',
  //   label: '眨眨眼',
  //   duration: 3000,  // 完成动作的时间限制（毫秒）
  //   checkFn: checkBlinkAction
  // },
  [ACTION_TYPES.OPEN_MOUTH]: {
    icon: '👄',
    text: '请张张嘴',
    label: '张张嘴',
    duration: 3000,
    checkFn: checkOpenMouthAction
  },
  [ACTION_TYPES.LOOK_LEFT]: {
    icon: '👈',
    text: '请向左看',
    label: '向左看',
    duration: 3000,
    checkFn: checkLookLeftAction
  },
  [ACTION_TYPES.LOOK_RIGHT]: {
    icon: '👉',
    text: '请向右看',
    label: '向右看',
    duration: 3000,
    checkFn: checkLookRightAction
  }
};

// 眨眼检测参数（EAR：Eye Aspect Ratio）
const BLINK_EAR_THRESHOLD = 0.25;      // EAR低于该值判定闭眼（更宽松）
const BLINK_OPEN_EAR_THRESHOLD = 0.27; // EAR高于该值作为“睁眼”基线更新（更易更新）
const BLINK_REQUIRE_BOTH_EYES = false; // 放宽为单眼闭合即可
let lastOpenEarAvg = 0;                // 最近稳定睁眼的EAR均值

function dist(a, b) {
  const dx = a.x - b.x; const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function eyeEAR(points, idx) {
  const p1 = points[idx[0]]; // 36 或 42
  const p2 = points[idx[1]]; // 37 或 43
  const p3 = points[idx[2]]; // 38 或 44
  const p4 = points[idx[3]]; // 39 或 45
  const p5 = points[idx[4]]; // 40 或 46
  const p6 = points[idx[5]]; // 41 或 47
  const vertical1 = dist(p2, p6);
  const vertical2 = dist(p3, p5);
  const horizontal = dist(p1, p4) || 1;
  return (vertical1 + vertical2) / (2 * horizontal);
}

/**
 * 生成随机动作
 * @returns {Object} 随机动作对象
 */
export function generateRandomAction() {
  const actionTypes = Object.keys(ACTIONS);
  const randomIndex = Math.floor(Math.random() * actionTypes.length);
  const actionType = actionTypes[randomIndex];
  
  return {
    type: actionType,
    ...ACTIONS[actionType]
  };
}

/**
 * 检查眨眼动作
 * @param {Object} detection - 人脸检测结果
 * @returns {boolean} 是否完成动作
 */
async function checkBlinkAction(detection) {
  if (!detection || !detection.landmarks) {
    // 无地标时，退化使用表情作为兜底
    const expressions = detection && detection.expressions ? detection.expressions : {};
    const surprisedOk = (expressions.surprised || 0) > 0.35;
    const nonNeutralScore = 1 - (expressions.neutral || 0);
    return surprisedOk || nonNeutralScore > 0.5;
  }

  const points = detection.landmarks.positions;
  const leftEAR = eyeEAR(points, [36, 37, 38, 39, 40, 41]);
  const rightEAR = eyeEAR(points, [42, 43, 44, 45, 46, 47]);
  const earAvg = (leftEAR + rightEAR) / 2;

  // 更新“睁眼”基线（平滑）
  if (earAvg >= BLINK_OPEN_EAR_THRESHOLD) {
    lastOpenEarAvg = lastOpenEarAvg ? (lastOpenEarAvg * 0.7 + earAvg * 0.3) : earAvg;
  }

  const closedByThreshold = BLINK_REQUIRE_BOTH_EYES
    ? (leftEAR < BLINK_EAR_THRESHOLD && rightEAR < BLINK_EAR_THRESHOLD)
    : (leftEAR < BLINK_EAR_THRESHOLD || rightEAR < BLINK_EAR_THRESHOLD);
  // 放宽相对下降判定为低于基线的85%
  const closedByDrop = lastOpenEarAvg > 0 ? earAvg < lastOpenEarAvg * 0.85 : false;

  const isBlink = closedByThreshold || closedByDrop;
  if (isBlink) {
    console.log('眨眼EAR判定：left=', leftEAR.toFixed(3), 'right=', rightEAR.toFixed(3), 'avg=', earAvg.toFixed(3), 'baseline=', lastOpenEarAvg.toFixed(3));
  }
  return isBlink;
}

/**
 * 检查张嘴动作
 * @param {Object} detection - 人脸检测结果
 * @returns {boolean} 是否完成动作
 */
async function checkOpenMouthAction(detection) {
  if (!detection || !detection.landmarks) return false;
  
  // 获取面部特征点
  const landmarks = detection.landmarks;
  const points = landmarks.positions;
  
  // 计算嘴巴高度与宽度比例
  // 上嘴唇中点和下嘴唇中点的距离
  const upperLipBottom = points[62]; // 上嘴唇底部中点
  const lowerLipTop = points[66];    // 下嘴唇顶部中点
  
  // 嘴角点
  const leftMouth = points[48];      // 左嘴角
  const rightMouth = points[54];     // 右嘴角
  
  // 计算嘴巴高度（上下嘴唇之间的距离）
  const mouthHeight = Math.sqrt(
    Math.pow(upperLipBottom.x - lowerLipTop.x, 2) +
    Math.pow(upperLipBottom.y - lowerLipTop.y, 2)
  );
  
  // 计算嘴巴宽度（左右嘴角之间的距离）
  const mouthWidth = Math.sqrt(
    Math.pow(leftMouth.x - rightMouth.x, 2) +
    Math.pow(leftMouth.y - rightMouth.y, 2)
  );
  
  // 计算高宽比
  const ratio = mouthHeight / mouthWidth;
  
  // 比例大于阈值认为是张嘴
  return ratio > 0.3;
}

/**
 * 检查向左看动作
 * @param {Object} detection - 人脸检测结果
 * @returns {boolean} 是否完成动作
 */
async function checkLookLeftAction(detection) {
  if (!detection || !detection.landmarks) return false;
  
  // 获取面部特征点
  const landmarks = detection.landmarks;
  const points = landmarks.positions;
  
  // 获取面部关键点
  const nose = points[30];       // 鼻尖
  const leftEye = points[36];    // 左眼外角
  const rightEye = points[45];   // 右眼外角
  
  // 计算鼻子到左右眼的距离
  const noseToLeftEye = Math.sqrt(
    Math.pow(nose.x - leftEye.x, 2) +
    Math.pow(nose.y - leftEye.y, 2)
  );
  
  const noseToRightEye = Math.sqrt(
    Math.pow(nose.x - rightEye.x, 2) +
    Math.pow(nose.y - rightEye.y, 2)
  );
  
  // 计算比例，向左看时，鼻子到右眼的距离会明显小于到左眼的距离
  const ratio = noseToRightEye / noseToLeftEye;
  
  // 比例小于阈值认为是向左看
  return ratio < 0.8;
}

/**
 * 检查向右看动作
 * @param {Object} detection - 人脸检测结果
 * @returns {boolean} 是否完成动作
 */
async function checkLookRightAction(detection) {
  if (!detection || !detection.landmarks) return false;
  
  // 获取面部特征点
  const landmarks = detection.landmarks;
  const points = landmarks.positions;
  
  // 获取面部关键点
  const nose = points[30];       // 鼻尖
  const leftEye = points[36];    // 左眼外角
  const rightEye = points[45];   // 右眼外角
  
  // 计算鼻子到左右眼的距离
  const noseToLeftEye = Math.sqrt(
    Math.pow(nose.x - leftEye.x, 2) +
    Math.pow(nose.y - leftEye.y, 2)
  );
  
  const noseToRightEye = Math.sqrt(
    Math.pow(nose.x - rightEye.x, 2) +
    Math.pow(nose.y - rightEye.y, 2)
  );
  
  // 计算比例，向右看时，鼻子到左眼的距离会明显小于到右眼的距离
  const ratio = noseToLeftEye / noseToRightEye;
  
  // 比例小于阈值认为是向右看
  return ratio < 0.8;
}

/**
 * 验证用户动作
 * @param {Object} detection - 人脸检测结果
 * @param {string} actionType - 动作类型
 * @returns {Promise<boolean>} 是否完成动作
 */
export async function verifyAction(detection, actionType) {
  if (!detection || !actionType || !ACTIONS[actionType]) {
    return false;
  }
  
  // 调用对应动作的检查函数
  return await ACTIONS[actionType].checkFn(detection);
}