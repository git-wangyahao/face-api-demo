/**
 * 摄像头工具类
 * 负责处理视频流和摄像头切换
 */

// 存储当前的媒体流
let currentStream = null;

/**
 * 设置摄像头
 * @param {HTMLVideoElement} videoElement - 视频元素
 * @param {boolean} useFrontCamera - 是否使用前置摄像头
 * @returns {Promise<MediaStream>} - 媒体流
 */
export async function setupCamera(videoElement, useFrontCamera = true) {
  try {
    // 如果已经有媒体流，先停止它
    if (currentStream) {
      stopMediaTracks(currentStream);
    }
    
    // 统一获取 getUserMedia
    const gum = normalizeGetUserMedia();
    if (!gum) {
      throw new Error('当前环境不支持摄像头访问，请在 HTTPS 或 localhost 环境下打开页面');
    }

    // 获取媒体设备（在某些环境可能不可用，需保护）
    let videoDevices = [];
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        videoDevices = devices.filter(device => device.kind === 'videoinput');
        console.log('可用视频设备:', videoDevices.length);
      } catch (e) {
        console.warn('枚举设备失败，继续尝试打开默认摄像头:', e);
      }
    }
    
    // 设置约束条件
    const constraints = {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: useFrontCamera ? 'user' : 'environment'
      },
      audio: false
    };
    
    // 获取媒体流
    const stream = await gum(constraints);
    
    // 保存当前流
    currentStream = stream;
    
    // 设置视频源
    videoElement.srcObject = stream;
    // iOS/Safari 内联播放关键设置，避免进入全屏
    try {
      videoElement.playsInline = true; // 现代属性
      videoElement.setAttribute('playsinline', '');
      videoElement.setAttribute('webkit-playsinline', '');
      videoElement.setAttribute('x5-playsinline', ''); // 一些内嵌浏览器内核
      videoElement.muted = true; // 保证自动播放
      videoElement.autoplay = true;
      videoElement.removeAttribute('controls');
    } catch (e) {
      console.warn('设置内联播放属性失败（可忽略）:', e);
    }
    
    // 等待视频加载
    return new Promise((resolve) => {
      videoElement.onloadedmetadata = () => {
        videoElement.play();
        resolve(stream);
      };
    });
  } catch (error) {
    console.error('设置摄像头失败:', error);
    throw new Error('无法访问摄像头，请确保已授予摄像头权限');
  }
}

/**
 * 停止媒体流的所有轨道
 * @param {MediaStream} stream - 媒体流
 */
function stopMediaTracks(stream) {
  if (!stream) return;
  
  stream.getTracks().forEach(track => {
    track.stop();
  });
}

/**
 * 拍摄照片
 * @param {HTMLVideoElement} videoElement - 视频元素
 * @returns {HTMLCanvasElement} - 包含照片的Canvas元素
 */
export function takePhoto(videoElement) {
  if (!videoElement || !videoElement.videoWidth) {
    throw new Error('视频元素未就绪');
  }
  
  // 创建Canvas
  const canvas = document.createElement('canvas');
  canvas.width = videoElement.videoWidth;
  canvas.height = videoElement.videoHeight;
  
  // 绘制视频帧
  const context = canvas.getContext('2d');
  context.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
  
  return canvas;
}

/**
 * 检查设备是否支持摄像头
 * @returns {Promise<boolean>} - 是否支持摄像头
 */
export async function checkCameraSupport() {
  try {
    // 检查navigator.mediaDevices是否可用
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return false;
    }
    
    // 尝试获取媒体设备列表
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter(device => device.kind === 'videoinput');
    
    return videoDevices.length > 0;
  } catch (error) {
    console.error('检查摄像头支持失败:', error);
    return false;
  }
}

/**
 * 归一化获取 getUserMedia，兼容旧浏览器前缀
 */
function normalizeGetUserMedia() {
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) {
    return md.getUserMedia.bind(md);
  }
  const legacy = navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia;
  if (legacy) {
    return (constraints) => new Promise((resolve, reject) => legacy.call(navigator, constraints, resolve, reject));
  }
  return null;
}