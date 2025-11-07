/*
 * @Author: wangyahao 798304394@qq.com
 * @Date: 2025-08-18 11:15:08
 * @LastEditors: wangyahao 798304394@qq.com
 * @LastEditTime: 2025-11-04 14:53:49
 * @FilePath: /人脸识别h5/src/utils/faceApiUtils.js
 * @Description: 请输入描述
 * 
 * Copyright (c) 2025 by wangyahao 798304394@qq.com, All Rights Reserved. 
 */
/**
 * 人脸识别API工具类
 * 负责初始化和加载face-api.js模型
 */

// 导入face-api.js
import * as faceapi from 'face-api.js';

// 模型路径 - 使用本地路径（构建后位于 dist/models）
const MODEL_URL = './models';

/**
 * 初始化Face API
 * 加载所需的模型
 */
export async function initFaceAPI() {
  try {
    // 加载模型
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
    ]);
    
    console.log('所有模型加载完成');
    return true;
  } catch (error) {
    console.error('初始化Face API失败:', error);
    throw new Error('无法加载人脸识别模型');
  }
}

// 本地模型目录说明：
// - 开发环境：放置在项目的 `public/models` 下，通过 `./models` 访问
// - 生产构建：Vite 会将 `public/models` 复制到 `dist/models`，同样通过 `./models` 访问

/**
 * 比较两个人脸特征向量的相似度
 * @param {Float32Array} descriptor1 - 第一个人脸特征向量
 * @param {Float32Array} descriptor2 - 第二个人脸特征向量
 * @param {number} threshold - 相似度阈值，默认为0.6
 * @returns {boolean} - 是否匹配
 */
export function compareFaceDescriptors(descriptor1, descriptor2, threshold = 0.2) {
  if (!descriptor1 || !descriptor2) {
    return false;
  }
  
  // 计算欧氏距离
  const distance = faceapi.euclideanDistance(descriptor1, descriptor2);
  
  // 距离小于阈值表示匹配成功
  return distance < threshold;
}

/**
 * 从图像中提取人脸特征
 * @param {HTMLImageElement|HTMLVideoElement|HTMLCanvasElement} input - 输入图像或视频元素
 * @returns {Promise<Float32Array|null>} - 人脸特征向量，如果没有检测到人脸则返回null
 */
export async function extractFaceDescriptor(input) {
  try {
    // 检测人脸
    const detections = await faceapi.detectAllFaces(input, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceDescriptors();
    
    // 如果没有检测到人脸，返回null
    if (detections.length === 0) {
      return null;
    }
    
    // 返回第一个人脸的特征向量
    return detections[0].descriptor;
  } catch (error) {
    console.error('提取人脸特征失败:', error);
    return null;
  }
}